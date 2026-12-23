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
.spin{display:inline-block;width:1em;height:1em;margin-right:.5em;vertical-align:-.15em;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:spin .7s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.btn.loading{cursor:progress}
.savest{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:60;display:flex;align-items:center;gap:6px;padding:8px 16px;border-radius:99px;font-size:14px;font-weight:600;background:var(--ink);color:var(--bg);box-shadow:0 6px 24px rgb(0 0 0/.25);transition:opacity .3s}
.savest.ok{background:var(--okbg);color:var(--ok);border:1px solid var(--ok)}
.savest.err{background:var(--warnbg);color:var(--warn);border:1px solid var(--warn)}
.savest.fade{opacity:0}
.savest[hidden]{display:none}
.av{width:24px;height:24px;border-radius:50%;vertical-align:middle;margin-right:8px;background:var(--panel);object-fit:cover}
.av.lg{width:36px;height:36px}
#who{display:inline-flex;align-items:center}
.nowb{margin:10px 0 18px}
.nowh{margin:0;color:var(--ink)!important;font-size:15px}
.nowc{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
.gate-in ul.nowl li{display:grid;grid-template-columns:62px minmax(0,1fr);gap:8px;padding:10px 12px}
.gate-in ul.nowl li span{display:flex;flex-direction:column;gap:4px}
.stt{display:inline-block;width:fit-content;font-size:12px;font-weight:600;padding:1px 8px;border-radius:99px;background:var(--panel);color:var(--ink)}
.st-Done{background:var(--okbg);color:var(--ok)}
.st-TestQA{background:var(--warnbg);color:var(--warn)}
.st-FailedQA{background:var(--red);color:#fff}
.st-Inreview,.st-Inprogress{background:var(--panel);color:var(--slate)}
.nowu{font-size:13px}
.nowd summary{cursor:pointer;font-weight:600;min-height:36px;color:var(--ink)}
.gate-out{margin-top:8px;border:0;background:none;color:var(--slate);cursor:pointer;text-decoration:underline;padding:0;min-height:40px;font:inherit}
@media(prefers-reduced-motion:reduce){.spin{animation-duration:2s}""")
rep('<body>\n', """<body>
<div id="gate"><div class="gate-in">
  <span class="tab">Sprint</span>
  <h1>Planejamento de sprint</h1>
  <p id="gateMsg"><span class="spin" aria-hidden="true"></span>Carregando...</p>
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
