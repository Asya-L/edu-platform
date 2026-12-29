// The board stores a slide reference and small control values. Fetch the original
// lesson locally so neither HTML nor Python drafts travel with board operations.
window.createBoardPresentation = function({stage, library, find, change, leave, post, closePops, toast, layout}) {
  const decks = new Map(), bar = document.getElementById('bdBar');
  const ink = document.getElementById('bdInk');
  let session;

  function parse(e) {
    if (e.t !== 'img') return null;
    const match = /^sl:([a-z0-9-]+)\/(\d+)$/.exec(e.src);
    if (!match || !library.interactive(match[1])) return null;
    const deck = library.resolveDeck(match[1]), n = Number(match[2]);
    return n >= 1 && n <= deck.n ? {deck, n, lesson:deck.id.slice('infstart'.length,-4)} : null;
  }

  async function load(deck) {
    const path = library.interactive(deck.id);
    if (!path) throw Error('Unknown presentation');
    const res = await fetch(path, {cache:'no-cache'});
    if (!res.ok) throw Error('Presentation unavailable');
    const doc = new DOMParser().parseFromString(await res.text(),'text/html');
    doc.querySelector('link[href*="inf-lab/slides.css"]').href = 'assets/inf-lab/slides.css?v=live1';
    const slides = [...doc.querySelectorAll('#stage .slide')];
    if (slides.length !== deck.n) throw Error('Wrong edition');
    const examples = slides.map(s => s.querySelector('.python pre')?.textContent || '');
    // This is a view inside an authenticated page. Do not start a second
    // session, presence tracker or page visit inside the frame.
    doc.head.querySelectorAll('script,style').forEach(el => el.remove());
    doc.body.dataset.embedded = 'board';
    doc.body.querySelectorAll('script').forEach(el => el.remove());
    for (const name of ['python','models','slides']) {
      const script = doc.createElement('script');
      script.src = 'assets/inf-lab/'+name+'.js?v=live1';
      doc.body.append(script);
    }
    const back = doc.querySelector('#ui a');
    back.textContent = 'К пометкам';
    back.href = '#ink';
    doc.querySelectorAll('#stage a').forEach(a => { a.target='_blank'; a.rel='noopener'; });
    return {html:'<!doctype html>'+doc.documentElement.outerHTML, examples};
  }
  function lesson(deck) {
    if (!decks.has(deck.id)) decks.set(deck.id, load(deck).catch(error => {
      decks.delete(deck.id);
      throw error;
    }));
    return decks.get(deck.id);
  }
  async function example({deck,n}) { return (await lesson(deck)).examples[n-1]; }

  function active() {
    const e = session && find(session.id);
    return e?.live && parse(e)?.deck.id === session.deck.id ? e : null;
  }
  function pause() {
    const e = active();
    if (!e) return;
    show(false);
    return leave(e, library.slideRef(session.deck.id,e.live));
  }
  ink.onclick = pause;
  function show(visible) {
    if (bar.classList.contains('presenting') === visible) return;
    bar.classList.toggle('presenting',visible);
    layout();
  }
  function reset() {
    session?.frame.remove();
    session = null;
    show(false);
  }

  function sync(e) {
    const s = session;
    if (!s?.player || !e) return;
    const state = e.steps?.[e.live] || {};
    const stamp = JSON.stringify([e.live,state]);
    if (stamp === s.stamp) return;
    s.player.apply(e.live,state);
    s.stamp = stamp;
  }

  function connect(s) {
    if (s !== session) return;
    const doc = s.frame.contentDocument;
    const player = s.frame.contentWindow.boardDeck;
    if (!player) return failed(s);
    s.player = player;
    doc.addEventListener('pointerdown', closePops);
    doc.querySelector('#ui a').onclick = ev => { ev.preventDefault(); pause(); };
    doc.addEventListener('keydown', ev => {
      if (ev.key === 'Escape' && !doc.querySelector('dialog[open]') && !doc.fullscreenElement) pause();
    });
    player.onPage = n => {
      const e = active();
      if (!e || s !== session || n === e.live) return;
      change(e, {live:n, src:e.pinned ? e.src : library.slideRef(s.deck.id,n)});
    };
    player.onState = (n,state) => {
      const e = active();
      if (e?.live === n && s === session) change(e,{steps:{...e.steps,[n]:state}});
    };
    for (const panel of doc.querySelectorAll('.python')) {
      const share = doc.createElement('button');
      share.className = 'share';
      share.textContent = 'На доску';
      share.title = 'Добавить код и вывод на общую доску';
      share.onclick = () => {
        if (s !== session || !active() || !panel.closest('.slide.on')) return;
        if (panel.querySelector('.run').disabled) return toast('Дождись результата запуска.');
        const code = panel.querySelector('textarea').value.trimEnd();
        if (!code) return toast('Сначала введи код.');
        const out = panel.querySelector('output');
        post(pause(), code, out.classList.contains('idle') ? '' : out.textContent);
      };
      panel.querySelector('.bar').append(share);
    }
    sync(active());
    if (!s.frame.hidden) s.frame.focus({preventScroll:true});
  }
  function failed(s) {
    if (session !== s) return;
    decks.delete(s.deck.id);
    s.frame.remove();
    s.failed = true;
    toast('Презентация не загрузилась. Перейдите к пометкам и откройте её ещё раз.');
  }
  async function mount(s) {
    try {
      const {html} = await lesson(s.deck);
      if (s !== session) return;
      s.frame.title = s.deck.t;
      s.frame.id = 'bdLive';
      s.frame.onload = () => connect(s);
      s.frame.srcdoc = html;
      stage.append(s.frame);
    } catch { failed(s); }
  }
  function place(els) {
    const e = els.findLast(row => Number.isInteger(row.live) && row.live > 0 && row.live <= parse(row)?.deck.n);
    if (!e) {
      if (!session) return;
      if (!find(session.id) || session.failed) return reset();
      session.frame.hidden = true;
      show(false);
      return;
    }
    const {deck} = parse(e);
    if (e.id !== session?.id || session.deck !== deck) {
      reset();
      closePops();
      session = {id:e.id,deck,frame:document.createElement('iframe')};
      mount(session);
    }
    show(true);
    session.frame.hidden = false;
    sync(e);
  }
  return {place,reset,parse,example,pause};
};
