# sprint-planning-app

Página de planejamento de sprint, servida pelo GitHub Pages. Só código: proposta e escolhas ficam no repositório privado `GuilhermeMoreiraAtman/sprint-planning` e são lidas com o login do próprio dev.

- `index.html`: página do dev (`?s=<data>/<board>/<dev>`); sem `s`, lista as sprints. Gerada por `tools/build-app.py` a partir do template.
- `painel.html`: visão geral das sprints e comando para o Claude Code preencher os boards.
- `gh.js`: login OAuth e leitura/gravação no repositório de dados. `boot.js`: carrega a proposta e liga a página ao repositório.
- `server/`: troca do código do OAuth pelo token (sem estado), atrás do Caddy do host do dibs em `https://134-209-78-25.sslip.io`.
