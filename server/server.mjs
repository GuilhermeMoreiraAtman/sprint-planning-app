import http from 'node:http';

const { GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, ALLOWED_ORIGIN, PORT = '8080' } = process.env;
if (!GITHUB_CLIENT_ID || !GITHUB_CLIENT_SECRET || !ALLOWED_ORIGIN) {
  console.error('GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET and ALLOWED_ORIGIN are required');
  process.exit(1);
}

const MAX_BODY_BYTES = 2048;
const GITHUB_TIMEOUT_MS = 10000;
const CODE_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

const send = (res, status, body) => {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
    'Cache-Control': 'no-store',
  });
  res.end(body === undefined ? '' : JSON.stringify(body));
};

const readBody = (req) =>
  new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY_BYTES) {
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

const server = http.createServer((req, res) => {
  const path = (req.url || '').split('?')[0];
  if (req.method === 'OPTIONS') return send(res, 204);
  if (req.method === 'GET' && path === '/health') return send(res, 200, { ok: true });
  if (req.method === 'POST' && path === '/exchange') return void exchange(req, res);
  return send(res, 404, { error: 'not_found' });
});
server.requestTimeout = 15000;
server.headersTimeout = 10000;
server.listen(Number(PORT), () => console.log(`sprint-auth listening on ${PORT}`));

const stop = () => server.close(() => process.exit(0));
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
