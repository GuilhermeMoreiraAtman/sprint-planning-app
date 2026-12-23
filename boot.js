(async () => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const SLUG = /^\d{4}-\d{2}-\d{2}\/[a-z0-9-]+\/[a-z0-9-]+$/;
  const SAVE_DEBOUNCE_MS = 1200;
  const root = document.documentElement;

  const SPIN = '<span class="spin" aria-hidden="true"></span>';
  const gate = (msg, { button = false, list = '', loading = false } = {}) => {
    $('gateMsg').innerHTML = (loading ? SPIN : '') + msg;
    $('gateBtn').hidden = !button;
    $('gateList').innerHTML = list;
  };
  const startLogin = () => {
    const b = $('gateBtn');
    b.disabled = true; b.classList.add('loading'); b.innerHTML = SPIN + 'Abrindo o GitHub...';
    GH.login();
  };

  const pill = document.createElement('div');
  pill.className = 'savest'; pill.setAttribute('role', 'status'); pill.setAttribute('aria-live', 'polite'); pill.hidden = true;
  document.body.appendChild(pill);
  let pillTimer = null;
  window.sprintStatus = (kind, text, ms) => {
    clearTimeout(pillTimer);
    pill.className = 'savest' + (kind === 'ok' ? ' ok' : kind === 'err' ? ' err' : '');
    pill.innerHTML = (kind === 'busy' ? SPIN : kind === 'ok' ? '<span aria-hidden="true">✓</span>' : '') + esc(text);
    pill.hidden = false;
    if (ms) pillTimer = setTimeout(() => { pill.classList.add('fade'); pillTimer = setTimeout(() => { pill.hidden = true; }, 300); }, ms);
  };

  if (new URLSearchParams(location.search).has('code')) gate('Entrando com o GitHub...', { loading: true });

  try {
    await GH.finishLogin();
  } catch (e) {
    gate(`Não consegui concluir o login (${esc(e.message)}). Tente de novo.`, { button: true });
    $('gateBtn').onclick = startLogin;
    return;
  }
  $('gateBtn').onclick = startLogin;
  if (!GH.token()) return gate('Entre com a sua conta do GitHub para ver a sua sprint.', { button: true });

  let user;
  try {
    user = await GH.me();
  } catch {
    return gate('Sua sessão expirou. Entre de novo.', { button: true });
  }

  const owner = window.SPRINT_CONFIG.dataRepo.split('/')[0];
  const s = new URLSearchParams(location.search).get('s');
  if (!s || !SLUG.test(s)) return showList(user);
  gate('Carregando a sua sprint...', { loading: true });

  let proposal;
  try {
    proposal = (await GH.readJson(`sprints/${s}.proposal.json`)).data;
  } catch (e) {
    return gate(e.status === 404 || e.status === 403
      ? 'Você ainda não tem acesso ao repositório das sprints. Aceite o convite que chegou por e-mail do GitHub e recarregue.'
      : 'Não consegui ler a proposta. Recarregue a página.');
  }
  if (!proposal) return gate('Não encontrei essa sprint, ou você ainda não tem acesso a ela. Aceite o convite do GitHub, se chegou, e recarregue. <a href="./">Ver as sprints</a>.');
  if (user.login !== owner && proposal.board?.assignee !== user.login) return gate('Essa sprint é de outra pessoa. <a href="./">Ver as suas sprints</a>.');

  const file = `sprints/${s}.decision.json`;
  const state = { decisions: {}, meta: {}, flags: {}, retro: {} };
  let sha = null;
  try {
    const cur = await GH.readJson(file);
    sha = cur.sha;
    if (cur.data) for (const k of Object.keys(state)) state[k] = cur.data[k] || {};
  } catch {
    return gate('Não consegui ler as suas escolhas. Recarregue a página.');
  }

  let timer = null, waiters = [], writing = Promise.resolve(), confirmPending = false;
  const doc = () => ({ sprint: s, dev: proposal.dev, login: proposal.board?.assignee || null, updatedAt: new Date().toISOString(), by: user.login, decisions: state.decisions, meta: state.meta, flags: state.flags, retro: state.retro });
  async function flushNow() {
    const ws = waiters; waiters = [];
    const message = confirmPending ? `${proposal.dev}: salva a sprint` : `${proposal.dev}: atualiza`;
    confirmPending = false;
    writing = writing.then(async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        const r = await GH.writeJson(file, doc(), sha, message);
        if (!r.conflict) { sha = r.sha; return; }
        sha = (await GH.readJson(file)).sha;
      }
      throw new Error('conflict');
    });
    try {
      await writing;
      ws.forEach((w) => w.ok());
      if (!waiters.length) window.sprintStatus('ok', 'Rascunho salvo. Clique em Salvar para valer.', 3000);
    } catch (e) {
      writing = Promise.resolve();
      ws.forEach((w) => w.fail(e));
      window.sprintStatus('err', 'Não consegui salvar. Recarregue a página.');
    }
  }
  const schedule = (immediate) => new Promise((ok, fail) => {
    waiters.push({ ok, fail });
    window.sprintStatus('busy', 'Salvando...');
    clearTimeout(timer);
    timer = setTimeout(flushNow, immediate ? 0 : SAVE_DEBOUNCE_MS);
  });
  const snap = (name) => ({ docs: Object.entries(state[name]).map(([id, v]) => ({ id, data: () => v })) });
  const db = {
    collection: (name) => ({ onSnapshot(cb) { setTimeout(() => cb(snap(name)), 0); return () => {}; } }),
    doc: (path) => {
      const [c, id] = path.split('/');
      return {
        set: (data) => {
          if (!state[c]) state[c] = {};
          state[c][id] = data;
          const isConfirm = c === 'meta' && id === 'confirmation';
          if (isConfirm) confirmPending = true;
          return schedule(isConfirm);
        },
      };
    },
  };
  window.addEventListener('beforeunload', (e) => { if (waiters.length) { e.preventDefault(); e.returnValue = ''; } });

  window.claude = { use: async (name) => (name === 'db' ? db : name === 'user' ? { id: async () => user.login } : null) };
  document.title = proposal.title || 'Sprint';
  $('plan').textContent = JSON.stringify({ ...proposal, start: s.slice(0, 10) }).replace(/</g, '\\u003c');
  const main = document.createElement('script');
  main.textContent = $('main').textContent;
  document.body.appendChild(main);
  $('who').innerHTML = `<img class="av" src="https://github.com/${encodeURIComponent(user.login)}.png?size=48" alt="" width="24" height="24">${esc(user.login)}`;
  root.classList.remove('booting');

  async function showList(u) {
    gate('Carregando as suas sprints...', { loading: true });
    let idx;
    try { idx = (await GH.readJson('sprints/index.json')).data; }
    catch (e) {
      return gate(e.status === 404 || e.status === 403
        ? 'Você ainda não tem acesso ao repositório das sprints. Aceite o convite que chegou por e-mail do GitHub e recarregue.'
        : 'Não consegui ler a lista de sprints. Recarregue a página.');
    }
    if (!idx) return gate(u.login === owner
      ? 'Não consegui ler o repositório das sprints. Confira se o app Atman Sprint planning está instalado no repositório sprint-planning (Install App, Only select repositories) e recarregue.'
      : 'Você ainda não tem acesso ao repositório das sprints. Aceite o convite que chegou por e-mail do GitHub e recarregue.');
    const mine = idx.filter((x) => x.login === u.login), rest = u.login === owner ? idx.filter((x) => x.login !== u.login) : [];
    const li = (x) => `<li><a href="?s=${encodeURIComponent(x.path)}">${esc(x.title)}</a><small>${esc(x.board)} · ${esc(x.sprintLabel)}</small></li>`;
    let now = null;
    try { now = (await GH.readJson('sprints/andamento.json')).data; } catch {}
    const ST = ['Failed QA', 'In progress', 'In review', 'Todo', 'Backlog', 'Test QA', 'Done'];
    const SL = { 'Done': 'Concluída', 'Test QA': 'Em teste de QA', 'Failed QA': 'Reprovada no QA', 'In review': 'Em review', 'In progress': 'Em andamento', 'Todo': 'A fazer', 'Backlog': 'Backlog' };
    const itLabel = (t) => (/^Iteration (\d+)$/.test(t || '') ? `${t} / Sprint ${t.split(' ')[1]}` : t || '');
    const boards = (now?.boards || []).map((b) => ({ b, cards: (b.closing?.cards || []).filter((c) => c.devs.includes(u.login)).sort((x, y) => ST.indexOf(x.status) - ST.indexOf(y.status)) })).filter((x) => x.cards.length);
    const nowHtml = !boards.length ? '' : `<h2>Em andamento agora</h2>${boards.map(({ b, cards }) => {
      const cnt = ST.map((k) => [k, cards.filter((c) => c.status === k).length]).filter(([, v]) => v);
      return `<div class="nowb"><p class="nowh"><b>${esc(b.name)}</b> · ${esc(itLabel(b.closing.title))}</p>
        <p class="nowc">${cnt.map(([k, v]) => `<span class="stt st-${k.replace(/\s/g, '')}">${esc(SL[k] || k)} ${v}</span>`).join('')}</p>
        ${(() => { const card = (c) => `<li><a href="${esc(c.url)}" target="_blank" rel="noopener">#${esc(c.n)}</a><span>${esc(c.title)}<small class="stt st-${c.status.replace(/\s/g, '')}">${esc(SL[c.status] || c.status)}</small></span></li>`;
          const open = cards.filter((c) => c.status !== 'Done'), done = cards.filter((c) => c.status === 'Done');
          return `${open.length ? `<ul class="nowl">${open.map(card).join('')}</ul>` : '<p>Nada pendente nesta sprint.</p>'}${done.length ? `<details class="nowd"><summary>Concluídas (${done.length})</summary><ul class="nowl">${done.map(card).join('')}</ul></details>` : ''}`; })()}</div>`;
    }).join('')}<p class="nowu">Foto do board de ${new Date(now.generatedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}; atualiza nos dias úteis às 8 h, 11 h, 14 h e 17 h.</p>`;
    gate(`<img class="av lg" src="https://github.com/${encodeURIComponent(u.login)}.png?size=72" alt="" width="36" height="36">Olá, ${esc(u.login)}.`, {
      list: `${mine.length ? `<h2>Suas sprints</h2><ul>${mine.map(li).join('')}</ul>` : '<p>Nenhuma sprint com o seu usuário.</p>'}
        ${nowHtml}
        ${rest.length ? `<h2>Outras</h2><ul>${rest.map(li).join('')}</ul>` : ''}
        ${u.login === owner ? '<p><a href="painel.html">Painel das sprints</a></p>' : ''}
        <button type="button" class="gate-out" id="gateOut">Sair (${esc(u.login)})</button>`,
    });
    $('gateOut').onclick = () => GH.logout();
  }
})();
