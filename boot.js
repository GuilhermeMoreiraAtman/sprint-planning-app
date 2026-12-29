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
    const eq = await GH.readJson('sprints/equipe.json').then((r) => r.data).catch(() => null);
    const qaView = (eq?.qa || []).includes(u.login) || (u.login === owner && new URLSearchParams(location.search).has('qa'));
    if (qaView) {
      const now = await GH.readJson('sprints/andamento.json').then((r) => r.data).catch(() => null);
      return renderQa(u, now, eq);
    }
    idx = GH.visibleSprints(idx);
    const mine = idx.filter((x) => x.login === u.login), rest = u.login === owner ? idx.filter((x) => x.login !== u.login) : [];
    const [now, dep, decs] = await Promise.all([
      GH.readJson('sprints/andamento.json').then((r) => r.data).catch(() => null),
      DEPLOY.read(),
      Promise.all([...mine, ...rest].map((x) => GH.readJson(`sprints/${x.path}.decision.json`).then((r) => [x.path, r.data]).catch(() => [x.path, null]))).then(Object.fromEntries),
    ]);
    renderHome(u, mine, rest, now, decs);
    DEPLOY.mount($('deployBox'), u.login, dep);
  }

  function renderQa(u, now, eq) {
    const fmtAt = (ms) => new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    const itLabel = (t) => (/^Iteration (\d+)$/.test(t || '') ? `${t} / Sprint ${t.split(' ')[1]}` : t || '');
    const dur = (ms) => { const h = Math.round(ms / 36e5); return h < 1 ? 'menos de 1 h' : h < 24 ? `${h} h` : `${Math.floor(h / 24)} d${h % 24 ? ` ${h % 24} h` : ''}`; };
    const nowMs = Date.parse(now?.generatedAt || '') || Date.now();
    const nm = (l) => eq?.names?.[l] || l;
    const avs = (ls) => ls.filter((l) => /^[A-Za-z0-9-]+$/.test(l)).map((l) => `<span class="qd"><img class="av" src="https://github.com/${l}.png?size=40" alt="" width="20" height="20" loading="lazy">${esc(nm(l))}</span>`).join('');
    const seen = new Set(), cards = [];
    for (const b of (now?.boards || []).filter((x) => (eq?.qaBoards || []).includes(x.key)))
      for (const sp of [b.closing, b.planned].filter(Boolean))
        for (const c of sp.cards || []) if (!seen.has(c.n)) { seen.add(c.n); cards.push({ ...c, sp: sp.title }); }
    const lastAt = (c, st) => { const h = (c.hist || []).filter((x) => x[1] === st).pop(); return h ? Date.parse(h[0]) : null; };
    const fails = (c) => (c.hist || []).filter((x) => x[1] === 'Failed QA').length;
    const prs = (c) => (c.prs || []).filter((p) => p.state !== 'CLOSED').map((p) => `<a class="prc${p.state === 'MERGED' ? ' m' : ''}" href="${esc(p.url)}" target="_blank" rel="noopener" title="${p.state === 'MERGED' ? 'PR mesclado' : 'PR aberto'}">PR #${esc(p.n)}${p.state === 'MERGED' ? ' ✓' : ''}</a>`).join('');
    const row = (c, color, info) => `<li class="qi" style="--c:${color}"><div class="qt"><a href="${esc(c.url)}" target="_blank" rel="noopener">#${esc(c.n)}</a>${esc(c.title)}</div>
      <div class="qf">${avs(c.devs || [])}${info}${prs(c)}<span class="qsp">${esc(itLabel(c.sp))}</span></div></li>`;
    const queue = cards.filter((c) => c.status === 'Test QA').map((c) => ({ c, at: lastAt(c, 'Test QA') ?? nowMs })).sort((a, b) => a.at - b.at);
    const failed = cards.filter((c) => c.status === 'Failed QA').map((c) => ({ c, at: lastAt(c, 'Failed QA') ?? nowMs })).sort((a, b) => a.at - b.at);
    const review = cards.filter((c) => c.status === 'In review'), prog = cards.filter((c) => c.status === 'In progress');
    const OLD = 48 * 36e5;
    const qList = queue.map(({ c, at }) => row(c, '#c9a227', `<span class="qage${nowMs - at > OLD ? ' old' : ''}">na fila há ${dur(nowMs - at)}</span>${fails(c) ? `<span class="pill warn">reteste · ${fails(c)} ${fails(c) === 1 ? 'reprovação' : 'reprovações'}</span>` : ''}`)).join('');
    const fList = failed.map(({ c, at }) => { const by = (c.hist || []).filter((x) => x[1] === 'Failed QA').pop()?.[2];
      return row(c, 'var(--red)', `<span>reprovada há ${dur(nowMs - at)}${by && by !== 'github-project-automation' ? ` por ${esc(nm(by).split(' ')[0])}` : ''}</span>`); }).join('');
    const cList = (list, color, st) => list.map((c) => row(c, color, `${fails(c) ? `<span class="pill warn">já voltou do QA ${fails(c)}×</span>` : ''}<span>${st} há ${dur(nowMs - (lastAt(c, c.status) ?? nowMs))}</span>`)).join('');
    const empty = (t) => `<p class="hempty">${t}</p>`;
    const name = nm(u.login) === u.login ? u.name || u.login : nm(u.login);
    $('home').innerHTML = `<header class="hh"><div class="wrap">
        <div class="hrow"><span class="tab">QA</span><span class="hacct">${u.login === owner ? '<a href="./">Minha página</a><a href="painel.html">Painel das sprints</a>' : ''}<span>${esc(u.login)}</span><button type="button" id="homeOut">Sair</button></span></div>
        <div class="hello"><img src="https://github.com/${encodeURIComponent(u.login)}.png?size=112" alt="" width="56" height="56"><h1>Olá, ${esc(String(name).split(' ')[0])}</h1></div>
        <p class="sub">Fila de teste do ${esc((now?.boards || []).filter((x) => (eq?.qaBoards || []).includes(x.key)).map((x) => x.name.replace(/^Planejamento\s+/, '')).join(' e ') || 'time')}: o que espera teste, o que foi reprovado e o que vem por aí.</p>
        ${now ? `<p class="hnote">Foto do board de ${fmtAt(nowMs)}; atualiza nos dias úteis às 8 h, 11 h, 14 h e 17 h.</p>` : ''}
      </div></header>
      <main class="wrap hm">
        <div class="qst"><div class="warn"><b>${queue.length}</b><span>na fila de QA</span></div><div><b>${queue.length ? dur(nowMs - queue[0].at) : '-'}</b><span>o mais antigo na fila</span></div><div class="${failed.length ? 'bad' : ''}"><b>${failed.length}</b><span>${failed.length === 1 ? 'reprovada' : 'reprovadas'}, com o dev</span></div><div><b>${review.length}</b><span>em review, chegando</span></div></div>
        <section class="hs"><div class="sh"><h2>Fila de QA</h2><p>Mais antigo primeiro. Cards marcados com reteste já foram reprovados antes.</p></div>
          ${qList ? `<ul class="ql">${qList}</ul>` : empty('Fila vazia. Nada esperando teste.')}</section>
        <section class="hs"><div class="sh"><h2>Reprovadas</h2><p>Voltaram para o dev e ainda não foram retomadas.</p></div>
          ${fList ? `<ul class="ql">${fList}</ul>` : empty('Nenhuma reprovada parada.')}</section>
        <section class="hs"><div class="sh"><h2>O que vem para o QA</h2><p>Da sprint corrente e da próxima, com o estado dos PRs.</p></div>
          <h3 class="qh">Em review <b>${review.length}</b></h3>${review.length ? `<ul class="ql">${cList(review, '#7c6fd1', 'em review')}</ul>` : empty('Nada em review agora.')}
          <h3 class="qh">Em andamento <b>${prog.length}</b></h3>${prog.length ? `<ul class="ql">${cList(prog, 'var(--slate)', 'em andamento')}</ul>` : empty('Nada em andamento agora.')}</section>
      </main>`;
    $('homeOut').onclick = () => GH.logout();
    document.title = 'Fila de QA';
    root.classList.remove('booting');
    root.classList.add('home');
  }

  function renderHome(u, mine, rest, now, decs) {
    const fmtAt = (ms) => new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    const name = mine[0]?.dev || u.name || u.login;
    const itLabel = (t) => (/^Iteration (\d+)$/.test(t || '') ? `${t} / Sprint ${t.split(' ')[1]}` : t || '');
    const stateOf = (x) => {
      const d = decs[x.path], cf = d?.meta?.confirmation;
      if (cf?.confirmedAt) return ['ok', `Salva em ${fmtAt(+cf.confirmedAt)}`];
      if (d && (Object.keys(d.decisions || {}).length || d.meta?.order || Object.keys(d.flags || {}).length)) return ['warn', 'Rascunho, falta salvar'];
      return ['', 'Ainda não começou'];
    };
    const sprintCard = (x, mineToo) => {
      const [cls, lbl] = stateOf(x);
      return `<a class="spc" href="?s=${encodeURIComponent(x.path)}">
        <span class="spt">${esc(mineToo ? x.title : x.dev)}</span>
        <span class="spm">${esc(x.board)} · ${esc(x.sprintLabel)}</span>
        <span class="spf"><span class="pill ${cls}">${esc(lbl)}</span><span class="go">Abrir <span aria-hidden="true">→</span></span></span></a>`;
    };
    const COLS = [
      { key: 'todo', label: 'A fazer', st: ['Todo', 'Backlog', 'Sem status'], c: 'var(--mute)' },
      { key: 'prog', label: 'Em andamento', st: ['In progress'], c: 'var(--slate)' },
      { key: 'rev', label: 'Em review', st: ['In review'], c: '#7c6fd1' },
      { key: 'fqa', label: 'Reprovada no QA', st: ['Failed QA'], c: 'var(--red)', hideEmpty: true },
      { key: 'qa', label: 'Em teste de QA', st: ['Test QA'], c: '#c9a227' },
      { key: 'done', label: 'Concluída', st: ['Done'], c: 'var(--ok)' },
    ];
    const kcard = (c, col) => `<a class="kk" style="--c:${col.c}" href="${esc(c.url)}" target="_blank" rel="noopener"><span class="kn">#${esc(c.n)}</span><span class="kt">${esc(c.title)}</span>${c.size || c.priority ? `<span class="km">${c.size ? `<span>${esc(c.size)}</span>` : ''}${c.priority ? `<span>${esc(c.priority)}</span>` : ''}</span>` : ''}</a>`;
    const SHOW = 4;
    const boards = (now?.boards || []).map((b) => ({ b, cards: (b.closing?.cards || []).filter((c) => c.devs.includes(u.login)) })).filter((x) => x.cards.length);
    const kanban = boards.map(({ b, cards }) => {
      const cols = COLS.map((col) => ({ col, list: cards.filter((c) => col.st.includes(c.status)) })).filter(({ col, list }) => list.length || !col.hideEmpty);
      const done = cards.filter((c) => c.status === 'Done').length;
      return `<div class="bd"><div class="bdh"><h3>${esc(b.name)}</h3><span>${esc(itLabel(b.closing.title))} · ${done} de ${cards.length} concluídas</span></div>
        <div class="kb" role="list" aria-label="${esc(b.name)}">${cols.map(({ col, list }) => `<div class="kc" role="listitem" aria-label="${esc(col.label)}: ${list.length}">
          <div class="kch" style="--c:${col.c}"><i aria-hidden="true"></i>${esc(col.label)}<b>${list.length}</b></div>
          ${!list.length ? '<p class="kempty">Nada aqui.</p>' : list.slice(0, SHOW).map((c) => kcard(c, col)).join('')}
          ${list.length > SHOW ? `<details><summary>Mais ${list.length - SHOW}</summary><div>${list.slice(SHOW).map((c) => kcard(c, col)).join('')}</div></details>` : ''}
        </div>`).join('')}</div></div>`;
    }).join('');
    $('home').innerHTML = `<header class="hh"><div class="wrap">
        <div class="hrow"><span class="tab">Sprint</span><span class="hacct">${u.login === owner ? '<a href="painel.html">Painel das sprints</a><a href="?qa=1">Visão do QA</a>' : ''}<span>${esc(u.login)}</span><button type="button" id="homeOut">Sair</button></span></div>
        <div class="hello"><img src="https://github.com/${encodeURIComponent(u.login)}.png?size=112" alt="" width="56" height="56"><h1>Olá, ${esc(name)}</h1></div>
        <p class="sub">Aqui ficam as suas sprints para planejar e o board do que está andando agora.</p>
      </div></header>
      <main class="wrap hm">
        <section class="hs"><div class="sh"><h2>Suas sprints</h2><p>Abra para revisar, trocar e salvar.</p></div>
          ${mine.length ? `<div class="spg">${mine.map((x) => sprintCard(x, true)).join('')}</div>` : '<p class="hempty">Nenhuma sprint com o seu usuário por enquanto.</p>'}</section>
        <section class="hs" id="deployBox" hidden></section>
        <section class="hs"><div class="sh"><h2>Em andamento agora</h2>${now ? `<p>Foto do board de ${fmtAt(Date.parse(now.generatedAt))}; atualiza nos dias úteis às 8 h, 11 h, 14 h e 17 h.</p>` : ''}</div>
          ${kanban || '<p class="hempty">Nenhum card seu na sprint corrente.</p>'}</section>
        ${rest.length ? `<section class="hs"><div class="sh"><h2>Sprints do time</h2><p>Só você vê.</p></div><div class="spg">${rest.map((x) => sprintCard({ ...x, dev: `${x.dev} · ${x.board.replace('Planejamento ', '')}` }, false)).join('')}</div></section>` : ''}
      </main>`;
    $('homeOut').onclick = () => GH.logout();
    document.title = 'Sprints';
    root.classList.remove('booting');
    root.classList.add('home');
  }
})();
