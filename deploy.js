(() => {
  const C = window.SPRINT_CONFIG;
  const FILE = 'sprints/deploy.json';
  const POLL_MS = 6000, WAIT_MS = 180000;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const WAITING = {
    'falta-deploy': (c) => `Mergeado, falta subir: ${c.why}`,
    'falta-merge': (c) => `Falta merge: ${c.why}`,
    'sem-pr': () => 'Nenhum PR ligado à issue',
    conferir: (c) => `Confira antes de mover: ${c.why}`,
  };

  const read = () => GH.readJson(FILE).then((r) => r.data).catch(() => null);

  const prs = (c) => c.prs.map((p) => `<a class="prc${p.state === 'MERGED' ? ' m' : ''}" href="${esc(p.url)}" target="_blank" rel="noopener">PR #${esc(p.n)}${p.state === 'MERGED' ? ' ✓' : ''}</a>`).join('');
  const row = (c, color, info, action = '') => `<li class="qi dq" style="--c:${color}"><div><div class="qt"><a href="${esc(c.url)}" target="_blank" rel="noopener">#${esc(c.n)}</a>${esc(c.title)}</div>
      <div class="qf">${info}${prs(c)}</div></div>${action}</li>`;

  function mount(el, login, data) {
    if (!el || !data) return;
    let busy = new Set(), notes = new Map();

    const draw = () => {
      const mine = (data.cards || []).filter((c) => c.devs.includes(login));
      const ready = mine.filter((c) => c.state === 'pronto'), rest = mine.filter((c) => WAITING[c.state]);
      if (!mine.length && !notes.size) { el.hidden = true; return; }
      const free = ready.filter((c) => !busy.has(c.n));
      const off = data.stale ? ' disabled' : '';
      const card = (c) => row(c, 'var(--ok)', notes.has(c.n) ? `<span class="dqe">${esc(notes.get(c.n))}</span>` : '',
        busy.has(c.n) ? '<span class="dqm"><span class="spin" aria-hidden="true"></span>Movendo...</span>'
          : `<button type="button" class="btn" data-n="${esc(c.n)}" aria-label="Mover a #${esc(c.n)} para Teste de QA"${off}>Mover</button>`);
      el.hidden = false;
      el.innerHTML = `<div class="sh"><div><h2>Já no dev.v2</h2><p>Em review, com o PR mergeado e no ar. Podem ir para Teste de QA.</p></div>
          ${free.length > 1 ? `<button type="button" class="btn pri" data-all${off}>Mover os ${free.length} para Teste de QA</button>` : ''}</div>
        ${data.stale ? '<p class="dqw">Sem leitura do dev.v2 agora. A lista abaixo é da última leitura.</p>' : ''}
        ${ready.length ? `<ul class="ql">${ready.map(card).join('')}</ul>` : '<p class="hempty">Nenhum card seu pronto para mover agora.</p>'}
        ${rest.length ? `<details class="dqr"><summary>Ainda não: ${rest.length}</summary><ul class="ql">${rest.map((c) => row(c, 'var(--mute)', `<span>${esc(notes.get(c.n) || WAITING[c.state](c))}</span>`)).join('')}</ul></details>` : ''}`;
      el.querySelectorAll('[data-n]').forEach((b) => { b.onclick = () => move([+b.dataset.n]); });
      const all = el.querySelector('[data-all]');
      if (all) all.onclick = () => move(free.map((c) => c.n));
    };

    async function move(numbers) {
      const seen = new Set([...(data.moved || []), ...(data.refused || [])].map((m) => `${m.n} ${m.at}`));
      numbers.forEach((n) => { busy.add(n); notes.delete(n); });
      draw();
      const fail = (list, text) => { list.forEach((n) => { busy.delete(n); notes.set(n, text); }); draw(); };
      window.sprintStatus('busy', 'Pedido enviado. Leva cerca de 1 minuto.');
      try {
        const r = await GH.call(`/repos/${C.dataRepo}/dispatches`, { method: 'POST', body: JSON.stringify({ event_type: 'mover-qa', client_payload: { numbers } }) });
        if (!r.ok) throw new Error(String(r.status));
      } catch {
        window.sprintStatus('err', 'Não consegui pedir a mudança.', 6000);
        return fail(numbers, 'Não consegui pedir a mudança. Mova pelo board.');
      }
      let left = numbers, done = 0;
      const until = Date.now() + WAIT_MS;
      while (left.length && Date.now() < until) {
        await new Promise((ok) => setTimeout(ok, POLL_MS));
        const now = await read();
        if (!now) continue;
        const fresh = (list, n) => (list || []).find((m) => m.n === n && !seen.has(`${m.n} ${m.at}`));
        const answered = left.filter((n) => fresh(now.moved, n) || fresh(now.refused, n));
        if (!answered.length) continue;
        data = now;
        for (const n of answered) {
          busy.delete(n);
          const no = fresh(now.refused, n);
          if (no) notes.set(n, `Não foi movido: ${no.why}`); else done += 1;
        }
        left = left.filter((n) => !answered.includes(n));
        draw();
      }
      if (left.length) fail(left, 'Sem confirmação ainda. Confira no board.');
      if (done) window.sprintStatus('ok', done === 1 ? 'Card movido para Teste de QA.' : `${done} cards movidos para Teste de QA.`, 5000);
      else window.sprintStatus('err', 'Nenhum card foi movido. Veja o motivo na lista.', 6000);
    }

    draw();
  }

  window.DEPLOY = { read, mount };
})();
