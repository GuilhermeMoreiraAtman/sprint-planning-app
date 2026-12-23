# sprint-auth

Troca o `code` do OAuth do GitHub pelo token. Não guarda nada.

Roda no host do dibs (`root@134.209.78.25`), atrás do Caddy que já existe, em `https://134-209-78-25.sslip.io`.

## Instalação

```bash
scp server.mjs root@134.209.78.25:/srv/sprint-auth/server.mjs
# no host: /srv/sprint-auth/.env com GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET e ALLOWED_ORIGIN (ver .env.example)
docker run -d --name sprint-auth --restart unless-stopped --network dibs_default \
  --env-file /srv/sprint-auth/.env -v /srv/sprint-auth/server.mjs:/app/server.mjs:ro \
  --read-only --user node --memory 96m node:22-alpine node /app/server.mjs
```

Bloco no Caddyfile do dibs:

```
134-209-78-25.sslip.io {
	reverse_proxy sprint-auth:8080
}
```
