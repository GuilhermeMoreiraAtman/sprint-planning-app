"""Gera index.html do app a partir do template da página de sprint (o mesmo dos artefatos).

Uso: python3 tools/build-app.py <caminho do template.html>
"""
import sys
import time
from pathlib import Path

V = time.strftime('%Y%m%d%H%M')
root = Path(__file__).resolve().parent.parent
s = Path(sys.argv[1]).read_text()


def rep(a, b):
    global s
    assert s.count(a) == 1, a[:80]
    s = s.replace(a, b)


rep('<html lang="pt-BR">', '<html lang="pt-BR" class="booting">')
rep('<title>__TITLE__</title>', '<title>Sprint</title>')
rep('@media(prefers-reduced-motion:reduce){', """html.booting body>*:not(#gate){display:none!important}
#gate{display:none}
html.booting #gate{display:grid;min-height:100vh;place-items:center;padding:24px}
.gate-in{max-width:560px;width:100%}
.gate-in h1{margin:12px 0 8px}
.gate-in p{color:var(--mute)}
.gate-in ul{list-style:none;padding:0;margin:8px 0 20px;display:grid;gap:8px}
.gate-in li{display:flex;flex-direction:column;padding:12px 14px;border:1px solid var(--rule);border-radius:10px;background:var(--panel2)}
.gate-in li a{font-weight:600}
.gate-in li small{color:var(--mute)}
.gate-in h2{font-size:20px;margin-top:20px}
.acct{margin-left:auto;display:flex;gap:12px;align-items:center;font-size:14px;color:var(--mute)}
.acct button{border:0;background:none;color:var(--slate);cursor:pointer;text-decoration:underline;padding:0;min-height:40px}
@media(prefers-reduced-motion:reduce){""")
rep('<body>\n', """<body>
<div id="gate"><div class="gate-in">
  <span class="tab">Sprint</span>
  <h1>Planejamento de sprint</h1>
  <p id="gateMsg">Carregando...</p>
  <button class="btn pri" id="gateBtn" hidden>Entrar com GitHub</button>
  <div id="gateList"></div>
</div></div>
""")
rep('<button class="theme" id="themeBtn" aria-label="Trocar tema">Tema: automático</button></div>',
    '<button class="theme" id="themeBtn" aria-label="Trocar tema">Tema: automático</button><span class="acct"><a href="./">Sprints</a><span id="who"></span><button type="button" onclick="GH.logout()">Sair</button></span></div>')
rep('Suas escolhas ainda não estão sendo salvas: abra esta página logado no claude.ai. Se continuar assim, peça ao Guilherme acesso de edição.',
    'Suas escolhas ainda não estão sendo salvas. Recarregue a página; se continuar assim, avise o Guilherme.')
rep('<script id="plan" type="application/json">__PLAN__</script>', '<script id="plan" type="application/json">null</script>')
a = s.index('<script>\n{\nconst P = JSON.parse')
b = s.index('</script>', a)
s = s[:a] + '<script type="text/plain" id="main">' + s[a + len('<script>'):b] + '</script>\n' + ''.join(f'<script src="{n}.js?v={V}"></script>\n' for n in ('config', 'gh', 'boot')) + s[b + len('</script>'):]
(root / 'index.html').write_text(s)
print('index.html', len(s))
