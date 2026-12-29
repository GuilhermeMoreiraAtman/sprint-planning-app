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
rep('<title>__TITLE__</title>', '<title>Sprint</title>\n<link rel="icon" href="favicon.svg" type="image/svg+xml">')
rep('@media(prefers-reduced-motion:reduce){', """html.booting body>*:not(#gate){display:none!important}
html.home body>*:not(#home):not(.savest){display:none!important}
#home{display:none}
html.home #home{display:block}
.hh{background:var(--panel);padding-block:clamp(20px,3vw,32px) 26px}
.hrow{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.hacct{margin-left:auto;display:flex;align-items:center;gap:14px;font-size:14px;color:var(--mute)}
.hacct a{font-weight:600}
.hacct button{border:1px solid var(--rule);background:var(--bg);color:var(--ink);border-radius:8px;min-height:36px;padding:0 12px;cursor:pointer;font:inherit;font-weight:600}
.hello{display:flex;align-items:center;gap:14px;margin-top:14px}
.hello img{width:56px;height:56px;border-radius:50%;background:var(--panel2)}
.hello h1{margin:0}
.hm{padding-block:28px 64px;display:grid;gap:40px}
.hs .sh{justify-content:space-between}
.hs .sh p{margin:0;color:var(--mute);font-size:14px}
.spg{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:14px}
.spc{display:flex;flex-direction:column;gap:10px;padding:16px 18px;border:1px solid var(--rule);border-radius:12px;background:var(--bg);color:inherit;text-decoration:none;transition:border-color .15s,transform .15s}
.spc:hover{border-color:var(--ink);transform:translateY(-1px)}
.spc:focus-visible{outline:3px solid var(--slate);outline-offset:2px}
.spc .spt{font-family:"Source Serif 4",Georgia,serif;font-weight:600;font-size:20px;line-height:1.2}
.spc .spm{font-size:13.5px;color:var(--mute)}
.spc .spf{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:auto}
.spc .go{font-weight:600;color:var(--slate);font-size:14px}
.pill{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600;padding:2px 10px;border-radius:99px;background:var(--panel);color:var(--ink)}
.pill.ok{background:var(--okbg);color:var(--ok)}.pill.warn{background:var(--warnbg);color:var(--warn)}
.bd+.bd{margin-top:28px}
.bdh{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin:6px 0 12px}
.bdh h3{font-size:20px}
.bdh span{color:var(--mute);font-size:14px}
.kb{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(168px,1fr);gap:10px;overflow-x:auto;padding-bottom:8px;scroll-snap-type:x proximity;align-items:start}
.kc{background:var(--panel2);border:1px solid var(--rule);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:8px;min-height:96px;scroll-snap-align:start;margin:0}
.kch{display:flex;align-items:center;gap:8px;font-size:13.5px;font-weight:600;padding:2px 4px 6px;border-bottom:1px solid var(--rule)}
.kch i{width:10px;height:10px;border-radius:3px;background:var(--c);flex:none}
.kch b{margin-left:auto;font-family:"Source Serif 4",Georgia,serif;font-size:18px}
.kk{display:block;background:var(--bg);border:1px solid var(--rule);border-left:3px solid var(--c);border-radius:8px;padding:9px 10px;color:inherit;text-decoration:none;font-size:14px;line-height:1.35}
.kk:hover{border-color:var(--ink);border-left-color:var(--c)}
.kk:focus-visible{outline:3px solid var(--slate);outline-offset:1px}
.kk .kn{font-weight:600;color:var(--slate);font-size:13px}
.kk .kt{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;margin-top:2px}
.kk .km{display:flex;gap:6px;margin-top:6px}
.kk .km span{font-size:11.5px;padding:0 7px;border-radius:99px;background:var(--panel);color:var(--mute)}
.kempty{color:var(--mute);font-size:13px;padding:6px 4px;margin:0}
.kc details summary{cursor:pointer;font-size:13px;font-weight:600;color:var(--slate);padding:4px;min-height:32px;display:flex;align-items:center}
.kc details[open] summary{margin-bottom:8px}
.kc details>div{display:flex;flex-direction:column;gap:8px}
.hnote{color:var(--mute);font-size:13.5px;margin:10px 0 0}
.hempty{padding:18px;border:1px dashed var(--rule);border-radius:12px;color:var(--mute);margin:0}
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
.qst{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr));gap:12px}
.qst div{padding:14px 16px;border:1px solid var(--rule);border-radius:12px;background:var(--bg)}
.qst b{display:block;font-family:"Source Serif 4",Georgia,serif;font-size:30px;line-height:1.15}
.qst span{font-size:13.5px;color:var(--mute)}
.qst .warn b{color:var(--warn)}.qst .bad b{color:var(--red)}
.ql{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.qi{border:1px solid var(--rule);border-left:4px solid var(--c);border-radius:10px;background:var(--bg);padding:10px 14px;display:grid;gap:6px}
.qi .qt{font-size:15px;line-height:1.4}
.qi .qt a{font-weight:600;margin-right:8px}
.qi .qf{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;font-size:13px;color:var(--mute)}
.qi .qd{display:inline-flex;align-items:center;color:var(--ink)}
.qi .qd .av{width:20px;height:20px;margin-right:5px}
.qi .qsp{margin-left:auto}
.qage.old{color:var(--warn);font-weight:600}
.prc{font-size:12px;font-weight:600;padding:1px 8px;border-radius:99px;background:var(--panel);color:var(--slate);text-decoration:none}
.prc.m{background:var(--okbg);color:var(--ok)}
.prc:hover{text-decoration:underline}
.qh{display:flex;align-items:center;gap:8px;font-size:17px;margin:18px 0 10px}
.qh b{font-family:"Source Serif 4",Georgia,serif;color:var(--mute)}
.dq{grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:6px 14px}
.dq .qf:not(:empty){margin-top:6px}
.dqm{display:inline-flex;align-items:center;gap:8px;font-size:14px;color:var(--mute);min-height:44px}
.dqe,.dqw{color:var(--warn);font-weight:500}
.dqw{margin:0 0 10px;font-size:14px}
.dqr{margin-top:12px}
.dqr summary{cursor:pointer;font-weight:600;font-size:14px;min-height:36px;display:list-item;align-content:center}
.dqr .ql{margin-top:6px}
#deployBox .sh{align-items:center;margin-bottom:12px}
#deployBox .sh p{margin-top:4px}
@media(prefers-reduced-motion:reduce){.spin{animation-duration:2s}""")
rep('<body>\n', """<body>
<div id="home"></div>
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
s = s[:a] + '<script type="text/plain" id="main">' + s[a + len('<script>'):b] + '</script>\n' + ''.join(f'<script src="{n}.js?v={V}"></script>\n' for n in ('config', 'gh', 'deploy', 'boot')) + s[b + len('</script>'):]
(root / 'index.html').write_text(s)
print('index.html', len(s))
