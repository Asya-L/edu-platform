// Load only on first run. Each program gets a fresh worker in an opaque origin.
(() => {
  const vendor = 'assets/vendor/micropython/';
  let runtime;
  async function files() {
    const inline = document.getElementById('python-files');
    if (inline) {
      return inline.textContent.trim().split(' ').map(data =>
        Uint8Array.from(atob(data), ch => ch.charCodeAt(0)));
    }
    return Promise.all(['mjs','wasm'].map(async ext => {
      const file = await fetch(vendor + 'micropython.' + ext);
      if (!file.ok) throw new Error('Не удалось загрузить MicroPython.');
      return file.arrayBuffer();
    }));
  }

  // This function runs inside the sandbox. Never evaluate pupil input in the page.
  function sandbox() {
    addEventListener('message', event => {
      const {files, code, main} = event.data;
      const port = event.ports[0];
      const url = (data, type) => URL.createObjectURL(new Blob(data, {type}));
      // Classic workers can load local blobs from an opaque origin.
      const source = new TextDecoder().decode(files[0]).replaceAll('import.meta.url','self.location.href')
        .replace('export default _createMicroPythonModule;export async','async');
      const worker = new Worker(url([source, '\n', main], 'text/javascript'));
      worker.onmessage = e => port.postMessage(e.data);
      worker.onerror = () => port.postMessage({error:'Не удалось запустить Python в этом браузере.'});
      worker.postMessage({code, url:url([files[1]], 'application/wasm')});
      port.onmessage = () => { worker.terminate(); port.postMessage({closed:true}); };
    }, {once:true});
  }
  async function runInWorker({data}) {
    let output = '';
    function write(line) {
      if (output.length < 4000) output += (line + '\n').slice(0, 4000 - output.length);
    }
    try {
      const mp = await loadMicroPython({url:data.url, stdout:write, stderr:write, stdin:()=>null});
      mp.runPython(data.code);
      postMessage({output:output.trimEnd() + (output.length === 4000 ? '\n…' : '')});
    } catch (e) {
      postMessage({error:String(e.message || e).trim().split('\n').slice(-2).join('\n')});
    }
  }

  async function execute(code) {
    if (!runtime) runtime = files().catch(error => { runtime = null; throw error; });
    const data = await runtime;
    return new Promise(resolve => {
      const frame = document.createElement('iframe');
      frame.hidden = true;
      frame.setAttribute('sandbox','allow-scripts');
      frame.srcdoc = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\' \'wasm-unsafe-eval\' blob:; worker-src blob:; connect-src blob:"><script>(' + sandbox + ')()<\/script>';
      const {port1,port2} = new MessageChannel();
      let done = false;
      function finish(result) {
        if (done) return;
        done = true;
        clearTimeout(timeout);
        port1.postMessage('stop');
        setTimeout(() => { frame.remove(); port1.close(); }, 80);
        resolve(result);
      }
      const timeout = setTimeout(() => finish({error:'Время вышло. Проверь, заканчивается ли цикл.'}), 4000);
      port1.onmessage = ({data}) => {
        if (data && (typeof data.error === 'string' || typeof data.output === 'string')) finish(data);
      };
      frame.onload = () => frame.contentWindow.postMessage({
        files:data, code, main:'self.onmessage = ' + runInWorker
      }, '*', [port2]);
      document.body.append(frame);
    });
  }

  window.pythonEditor = (panel) => {
    let original = panel.querySelector('pre').textContent.trimEnd();
    const explanation = panel.querySelector('p');
    panel.innerHTML = '<div class="bar"><strong><i></i> Python</strong><button class="restore" title="Восстановить код примера">↺ Вернуть код</button></div>' +
      '<div class="source"><pre aria-hidden="true"></pre><textarea aria-label="Код Python" autocomplete="off" autocapitalize="off" spellcheck="false" wrap="off" maxlength="8000" placeholder="Напиши свой код"></textarea></div>' +
      '<div class="console"><button class="run" title="Ctrl + Enter или ⌘ + Enter">▶ Запустить</button><output aria-live="polite"></output></div>';
    if (explanation) panel.append(explanation);
    const input = panel.querySelector('textarea'), painted = panel.querySelector('pre');
    const out = panel.querySelector('output'), button = panel.querySelector('.run');
    const reset = panel.querySelector('.restore');
    let revision = 0;
    function paint() {
      painted.replaceChildren();
      for (const line of input.value.split('\n')) {
        const row = document.createElement('span');
        row.className='line';
        for (const token of line.split(/("[^"\n]*"|'[^'\n]*'|#[^\n]*|\b(?:for|if|else|elif|while|in|break|range|print|bin|int|str|len|min|max|sum|True|False|\d+)\b)/g)) {
          const part = document.createElement('span');
          part.textContent = token;
          if (/^["']/.test(token)) part.className = 'string';
          else if (/^\d+$/.test(token)) part.className = 'number';
          else if (/^(for|if|else|elif|while|in|break)$/.test(token)) part.className = 'keyword';
          else if (/^(print|bin|int|range|str|len|min|max|sum)$/.test(token)) part.className = 'function';
          row.append(part);
        }
        painted.append(row,'\n');
      }
      painted.scrollLeft = input.scrollLeft;
      painted.scrollTop = input.scrollTop;
      panel.closest('.slide')?.classList.toggle('long',input.value.split('\n').length>=6);
      revision++;
      out.className = 'idle';
      out.textContent = original ? 'Что получится?' : 'Вывод';
      reset.disabled = input.value === original;
      if(!original) reset.textContent='Очистить';
    }
    input.oninput = paint;
    input.onscroll = () => { painted.scrollTop = input.scrollTop; painted.scrollLeft = input.scrollLeft; };
    input.onkeydown = e => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); button.click(); }
      else if (e.key === 'Enter') {
        e.preventDefault();
        const line = input.value.slice(0,input.selectionStart).split('\n').pop();
        const indent = line.match(/^ */)[0] + (line.trimEnd().endsWith(':') ? '    ' : '');
        input.setRangeText('\n'+indent, input.selectionStart, input.selectionEnd, 'end');
        paint();
      }
    };
    reset.onclick = () => { input.value = original; input.scrollTop = input.scrollLeft = 0; paint(); };
    reset.onclick();
    button.onclick = async () => {
      const current = revision;
      button.disabled = true;
      out.textContent = 'Выполняю…';
      try {
        const {output,error} = await execute(input.value);
        if (revision !== current) return;
        out.className = error ? 'error' : '';
        out.textContent = error || output || 'Нет вывода. Добавь print().';
        out.scrollTop = 0;
      } catch {
        if (revision !== current) return;
        out.className = 'error';
        out.textContent = 'Не удалось загрузить Python. Проверь подключение и повтори запуск.';
      } finally { button.disabled = false; }
    };
    return code => {
      if (code === original) return;
      const edited = input.value !== original;
      original = code;
      if (!edited) reset.onclick();
      else {
        paint();
        out.textContent = 'Твой код сохранён. Для нового примера нажми «Вернуть код».';
      }
    };
  };
})();
