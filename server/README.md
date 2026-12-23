# sprint-auth

Troca o `code` do OAuth do GitHub pelo token e guarda os links públicos da apresentação da planning.

- `POST /share` (só o dono, `OWNER_LOGIN`, pelo token do GitHub): grava a cópia da apresentação e devolve `/s/<id>`, válido por 72 h.
- `GET /s/<id>`: serve a cópia sem login, com `noindex` e CSP fechada; vencido ou revogado responde 410.
- `DELETE /s/<id>` (só o dono): revoga antes do prazo. Uma varredura de hora em hora apaga os vencidos.

Roda no host do dibs (`root@134.209.78.25`), atrás do Caddy que já existe, em `https://134-209-78-25.sslip.io`.

## Instalação

```bash
# no host: mkdir -p /srv/sprint-auth/shares && chown 1000:1000 /srv/sprint-auth/shares && chmod 700 /srv/sprint-auth/shares
scp server.mjs root@134.209.78.25:/srv/sprint-auth/server.mjs
# no host: /srv/sprint-auth/.env com GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET e ALLOWED_ORIGIN (ver .env.example)
docker run -d --name sprint-auth --restart unless-stopped --network dibs_default \
  --env-file /srv/sprint-auth/.env -v /srv/sprint-auth/server.mjs:/app/server.mjs:ro -v /srv/sprint-auth/shares:/data \
  --read-only --user node --memory 96m node:22-alpine node /app/server.mjs
```

Bloco no Caddyfile do dibs:

```
134-209-78-25.sslip.io {
	reverse_proxy sprint-auth:8080
}
```
