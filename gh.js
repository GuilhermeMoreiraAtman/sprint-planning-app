(() => {
  const C = window.SPRINT_CONFIG;
  const TOKEN_KEY = 'sprint_gh_token', STATE_KEY = 'sprint_oauth_state', BACK_KEY = 'sprint_return_to';
  const API = 'https://api.github.com';

  const utf8ToB64 = (str) => {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  };
  const b64ToUtf8 = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

  const token = () => sessionStorage.getItem(TOKEN_KEY);
  const logout = () => { sessionStorage.removeItem(TOKEN_KEY); location.href = location.pathname + location.search; };

  async function call(path, opts = {}) {
    const r = await fetch(API + path, {
      ...opts,
      headers: { Authorization: 'Bearer ' + token(), Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opts.headers || {}) },
      cache: 'no-store',
    });
    if (r.status === 401) { sessionStorage.removeItem(TOKEN_KEY); throw Object.assign(new Error('unauthorized'), { status: 401 }); }
    return r;
  }

  const filePath = (p) => `/repos/${C.dataRepo}/contents/${p.split('/').map(encodeURIComponent).join('/')}`;

  async function readJson(p) {
    const r = await call(filePath(p) + `?ref=${encodeURIComponent(C.branch)}`);
    if (r.status === 404) return { data: null, sha: null };
    if (!r.ok) throw Object.assign(new Error('read_failed'), { status: r.status });
    const j = await r.json();
    return { data: JSON.parse(b64ToUtf8(j.content)), sha: j.sha };
  }

  async function writeJson(p, data, sha, message) {
    const body = { message, content: utf8ToB64(JSON.stringify(data, null, 1) + '\n'), branch: C.branch };
    if (sha) body.sha = sha;
    const r = await call(filePath(p), { method: 'PUT', body: JSON.stringify(body) });
    if (r.status === 409 || r.status === 422) return { conflict: true };
    if (!r.ok) throw Object.assign(new Error('write_failed'), { status: r.status });
    return { sha: (await r.json()).content.sha };
  }

  async function login() {
    const st = crypto.getRandomValues(new Uint32Array(4)).join('-');
    sessionStorage.setItem(STATE_KEY, st);
    sessionStorage.setItem(BACK_KEY, location.pathname + location.search + location.hash);
    const redirect = location.origin + location.pathname.replace(/[^/]*$/, '');
    location.href = `https://github.com/login/oauth/authorize?client_id=${encodeURIComponent(C.clientId)}&scope=repo&state=${st}&redirect_uri=${encodeURIComponent(redirect)}`;
  }

  async function finishLogin() {
    const q = new URLSearchParams(location.search);
    const code = q.get('code'), st = q.get('state');
    if (!code) return false;
    const expected = sessionStorage.getItem(STATE_KEY);
    sessionStorage.removeItem(STATE_KEY);
    const saved = sessionStorage.getItem(BACK_KEY) || '';
    sessionStorage.removeItem(BACK_KEY);
    const back = saved.startsWith('/') ? saved : location.pathname + saved;
    history.replaceState(null, '', location.pathname);
    if (!expected || st !== expected) throw new Error('state_mismatch');
    const r = await fetch(C.authUrl + '/exchange', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) throw new Error(j.error || 'exchange_failed');
    sessionStorage.setItem(TOKEN_KEY, j.access_token);
    const backPath = back.replace(/[?#].*$/, '');
    if (backPath !== location.pathname && backPath.startsWith(location.pathname)) {
      location.replace(back);
      await new Promise(() => {});
    }
    history.replaceState(null, '', back);
    return true;
  }

  async function me() {
    const r = await call('/user');
    if (!r.ok) throw Object.assign(new Error('user_failed'), { status: r.status });
    return r.json();
  }

  const startOf = (x) => x.path.slice(0, 10);
  const maxStart = (list) => list.reduce((m, x) => (startOf(x) > m ? startOf(x) : m), '');
  const todayBr = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  // A sprint sai da lista no dia em que a seguinte do mesmo board começa; os arquivos continuam no repositório.
  const visibleSprints = (idx, today = todayBr()) => idx.filter((x) => startOf(x) >= maxStart(idx.filter((y) => y.board === x.board && startOf(y) <= today)));
  // O painel trabalha com uma sprint por board: a última publicada.
  const latestSprints = (idx) => idx.filter((x) => startOf(x) === maxStart(idx.filter((y) => y.board === x.board)));

  window.GH = { visibleSprints, latestSprints, token, login, logout, finishLogin, me, readJson, writeJson, call };
})();
