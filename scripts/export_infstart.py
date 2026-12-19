"""Bundle the five public slide decks with MicroPython for offline classroom use."""
import base64
import html
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'assets'
VENDOR = ASSETS / 'vendor' / 'micropython'
LAB = ASSETS / 'inf-lab'


def as_json(data):
    return json.dumps(data, ensure_ascii=False).replace('</', '<\\/')


def bundle():
    pages = []
    titles = []
    for i in range(1, 6):
        text = (ROOT / f'sinfstart{i}.html').read_text(encoding='utf-8')
        titles.append(re.search('data-title="([^"]+)"', text)[1])
        pages.append(text[text.index('<body '):text.index('<script src="assets/inf-lab/')])
    js = '\n'.join((LAB / script).read_text(encoding='utf-8')
                   for script in ('python.js', 'models.js', 'slides.js'))
    runtime = ' '.join(base64.b64encode((VENDOR / name).read_bytes()).decode('ascii')
                       for name in ('micropython.mjs', 'micropython.wasm'))
    styles = (LAB / 'slides.css').read_text(encoding='utf-8')
    license_text = (VENDOR / 'LICENSE').read_text(encoding='utf-8')
    labels = ['Биты', 'Системы счисления', 'Условия', 'Степени', 'Циклы']
    options = ''.join(f'<option value="{i}" title="{html.escape(title)}">Урок {i} · {labels[i-1]}</option>'
                      for i, title in enumerate(titles, 1))
    select = f'<select aria-label="Выбрать урок">{options}</select>'
    pages = [re.sub(r'<a href="infstart\d.html">← К уроку</a>', select, page) for page in pages]
    return f'''<!doctype html>
<html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Информатика с Python · 5 уроков</title>
<style>body{{margin:0;background:#191933}}iframe{{position:fixed;inset:0;width:100%;height:100%;border:0}}</style>
</head><body>
<!-- MicroPython WebAssembly PyScript 1.29.0-6
{license_text.replace('--','—')}
-->
<script>
const pages={as_json(pages)}, frames=[];
const head='<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>'+
  {as_json(styles)}+'#ui select{{width:min(30vw,285px)}} @media(max-width:760px){{#ui select{{max-width:27vw}}}}</style></head>';
const tail='<script type="text/plain" id="python-files">{runtime}<\\/script><script>'+
  {as_json(js)}+'<\\/script></body></html>';
function show(i){{
  if(!frames[i]){{
    const frame=document.createElement('iframe');
    frames[i]=frame;
    frame.title='Урок '+i;
    frame.allowFullscreen=true;
    frame.onload=()=>{{
      const selector=frame.contentDocument.querySelector('#ui select');
      selector.value=i;
      const shortLabels=frame.contentWindow.matchMedia('(max-width:760px)');
      const names=[...selector.options].map(opt=>opt.textContent);
      function fitNames(){{
        [...selector.options].forEach((opt,k)=>{{opt.textContent=shortLabels.matches?'Урок '+(k+1):names[k];}});
      }}
      shortLabels.addEventListener('change',fitNames);
      fitNames();
      selector.onchange=()=>{{const next=+selector.value;selector.value=i;show(next);}};
      frame.contentWindow.focus();
    }};
    frame.srcdoc=head+pages[i-1]+tail;
    document.body.append(frame);
  }}
  frames.forEach((f,j)=>{{f.hidden=i!==j;}});
  frames[i].contentWindow.focus();
}}
show(1);
</script></body></html>'''


if __name__ == '__main__':
    dest = ROOT / 'output' / 'Информатика с Python.html'
    dest.parent.mkdir(exist_ok=True)
    dest.write_text(bundle(), encoding='utf-8')
    print(dest)
