import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';

const { GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, ALLOWED_ORIGIN, PORT = '8080', OWNER_LOGIN = 'GuilhermeMoreiraAtman', SHARE_DIR = '/data', PUBLIC_BASE = 'https://134-209-78-25.sslip.io', DATA_REPO = 'GuilhermeMoreiraAtman/sprint-planning', DEPLOY_FILE = '/deploy/status.json' } = process.env;
if (!GITHUB_CLIENT_ID || !GITHUB_CLIENT_SECRET || !ALLOWED_ORIGIN) {
  console.error('GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET and ALLOWED_ORIGIN are required');
  process.exit(1);
}

const MAX_BODY_BYTES = 2048;
const GITHUB_TIMEOUT_MS = 10000;
const CODE_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const SHARE_MAX_BYTES = 3 * 1024 * 1024;
const SHARE_TTL_MS = 72 * 3600 * 1000;
const SHARE_ID = /^[A-Za-z0-9_-]{24}$/;
const SWEEP_MS = 3600 * 1000;

const send = (res, status, body) => {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
    'Access-Control-Allow-Methods': 'POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
    'Cache-Control': 'no-store',
  });
  res.end(body === undefined ? '' : JSON.stringify(body));
};

const readBody = (req, max = MAX_BODY_BYTES) =>
  new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > max) {
        reject(new Error('too_large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });

async function exchange(req, res) {
  if (req.headers.origin !== ALLOWED_ORIGIN) return send(res, 403, { error: 'origin_not_allowed' });
  let code;
  try {
    code = JSON.parse(await readBody(req))?.code;
  } catch {
    return send(res, 400, { error: 'bad_request' });
  }
  if (typeof code !== 'string' || !CODE_PATTERN.test(code)) return send(res, 400, { error: 'bad_code' });
  try {
    const r = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: GITHUB_CLIENT_ID, client_secret: GITHUB_CLIENT_SECRET, code }),
      signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
    });
    const j = await r.json();
    if (!j.access_token) return send(res, 400, { error: j.error || 'exchange_failed' });
    return send(res, 200, { access_token: j.access_token, scope: j.scope, token_type: j.token_type });
  } catch {
    return send(res, 502, { error: 'github_unreachable' });
  }
}

async function isOwner(req) {
  const auth = String(req.headers.authorization || '');
  if (!/^Bearer [A-Za-z0-9_.-]{20,255}$/.test(auth)) return false;
  try {
    const r = await fetch('https://api.github.com/user', {
      headers: { Authorization: auth, Accept: 'application/vnd.github+json', 'User-Agent': 'sprint-auth' },
      signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
    });
    return r.ok && (await r.json()).login === OWNER_LOGIN;
  } catch {
    return false;
  }
}

// Whoever can read the private sprint repo may read the deploy status; the workflow sends its short-lived token.
async function canReadSprints(req) {
  const auth = String(req.headers.authorization || '');
  if (!/^Bearer [A-Za-z0-9_.-]{20,2000}$/.test(auth)) return false;
  try {
    const r = await fetch(`https://api.github.com/repos/${DATA_REPO}`, {
      headers: { Authorization: auth, Accept: 'application/vnd.github+json', 'User-Agent': 'sprint-auth' },
      signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
    });
    return r.ok && (await r.json()).private === true;
  } catch {
    return false;
  }
}

async function deployStatus(req, res) {
  if (!(await canReadSprints(req))) return send(res, 401, { error: 'no_access' });
  try {
    return send(res, 200, JSON.parse(await readFile(DEPLOY_FILE, 'utf8')));
  } catch {
    return send(res, 503, { error: 'status_unavailable' });
  }
}

const sharePath = (id, ext) => `${SHARE_DIR}/${id}.${ext}`;

async function dropShare(id) {
  await rm(sharePath(id, 'html'), { force: true });
  await rm(sharePath(id, 'json'), { force: true });
}

async function shareMeta(id) {
  try {
    return JSON.parse(await readFile(sharePath(id, 'json'), 'utf8'));
  } catch {
    return null;
  }
}

async function createShare(req, res) {
  if (req.headers.origin !== ALLOWED_ORIGIN) return send(res, 403, { error: 'origin_not_allowed' });
  if (!(await isOwner(req))) return send(res, 401, { error: 'not_owner' });
  let html;
  try {
    html = JSON.parse(await readBody(req, SHARE_MAX_BYTES))?.html;
  } catch {
    return send(res, 400, { error: 'bad_request' });
  }
  if (typeof html !== 'string' || !html.startsWith('<!DOCTYPE html>')) return send(res, 400, { error: 'bad_html' });
  const id = randomBytes(18).toString('base64url');
  const expiresAt = Date.now() + SHARE_TTL_MS;
  await mkdir(SHARE_DIR, { recursive: true });
  await writeFile(sharePath(id, 'html'), html, { mode: 0o600 });
  await writeFile(sharePath(id, 'json'), JSON.stringify({ expiresAt }), { mode: 0o600 });
  return send(res, 201, { id, url: `${PUBLIC_BASE}/s/${id}`, expiresAt });
}

async function revokeShare(req, res, id) {
  if (req.headers.origin !== ALLOWED_ORIGIN) return send(res, 403, { error: 'origin_not_allowed' });
  if (!(await isOwner(req))) return send(res, 401, { error: 'not_owner' });
  await dropShare(id);
  return send(res, 204);
}

const GONE_PAGE = '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Link expirado</title></head><body style="font:18px/1.5 system-ui,sans-serif;max-width:40ch;margin:20vh auto;padding:0 20px;color:#121212"><h1 style="font-size:26px">Este link não está mais disponível</h1><p>A apresentação da sprint fica aberta por 72 horas. Peça um link novo a quem enviou.</p></body></html>';

const PAGE_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src https://github.com https://avatars.githubusercontent.com data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

async function serveShare(res, id) {
  const meta = SHARE_ID.test(id) ? await shareMeta(id) : null;
  if (!meta || meta.expiresAt <= Date.now()) {
    if (meta) await dropShare(id);
    res.writeHead(410, PAGE_HEADERS);
    return res.end(GONE_PAGE);
  }
  try {
    const html = await readFile(sharePath(id, 'html'), 'utf8');
    res.writeHead(200, PAGE_HEADERS);
    return res.end(html);
  } catch {
    res.writeHead(410, PAGE_HEADERS);
    return res.end(GONE_PAGE);
  }
}

async function sweep() {
  let names = [];
  try {
    names = await readdir(SHARE_DIR);
  } catch {
    return;
  }
  for (const n of names.filter((x) => x.endsWith('.json'))) {
    const id = n.slice(0, -5);
    const meta = await shareMeta(id);
    if (!meta || meta.expiresAt <= Date.now()) await dropShare(id);
  }
}

const server = http.createServer((req, res) => {
  const path = (req.url || '').split('?')[0];
  if (req.method === 'OPTIONS') return send(res, 204);
  if (req.method === 'GET' && path === '/health') return send(res, 200, { ok: true });
  if (req.method === 'POST' && path === '/exchange') return void exchange(req, res);
  if (req.method === 'POST' && path === '/share') return void createShare(req, res);
  if (req.method === 'GET' && path === '/deploy-status') return void deployStatus(req, res);
  const m = path.match(/^\/s\/([^/]+)$/);
  if (m && req.method === 'GET') return void serveShare(res, m[1]);
  if (m && req.method === 'DELETE' && SHARE_ID.test(m[1])) return void revokeShare(req, res, m[1]);
  return send(res, 404, { error: 'not_found' });
});
server.requestTimeout = 15000;
server.headersTimeout = 10000;
server.listen(Number(PORT), () => console.log(`sprint-auth listening on ${PORT}`));
setInterval(() => void sweep(), SWEEP_MS).unref();
void sweep();

const stop = () => server.close(() => process.exit(0));
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
