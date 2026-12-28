// One instance per open board. Only the pupil publishes a visible rectangle.
// Both teacher commands are local camera operations, independent of "Show".
'use strict';
window.createBoardFollow = function ({canvas, camera, move, busy, toast, send, bounds}) {
  const controls = document.getElementById('bdStudentView');
  const find = document.getElementById('bdFindStudent');
  const follow = document.getElementById('bdFollowStudent');
  const label = follow.querySelector('span');
  let teacher, pupil, pupilId, tab, active = false, following = false;
  let lastSent, timer, teacherTabs = '', seq = 0;
  const frames = new Map();
  let currentTab, writing, uiState;

  function reset(options = {}) {
    clearTimeout(timer);
    timer = lastSent = writing = currentTab = null;
    frames.clear();
    teacherTabs = '';
    teacher = options.teacher;
    pupil = options.pupil;
    pupilId = options.pupilId;
    tab = options.tab;
    active = following = false;
    uiState = null;
    controls.hidden = !teacher;
    update();
  }

  // Called on render and on the existing presence heartbeat. Coalesce scrolling
  // and zooming, including the final frame, even on a high-refresh-rate tablet.
  function publish() {
    if (!pupil || !teacherTabs || document.hidden || !canvas.width || !canvas.height) return;
    const {x,y,z} = camera();
    const w = canvas.clientWidth / z, h = canvas.clientHeight / z;
    if (!w || !h) return;
    const now = performance.now();
    if (lastSent) {
      const age = now - lastSent.at;
      if (age < 2300 && x === lastSent.x && y === lastSent.y && w === lastSent.w && h === lastSent.h) return;
      if (age < 100) {
        if (!timer) timer = setTimeout(() => { timer = null; publish(); }, 100 - age);
        return;
      }
    }
    lastSent = {x,y,w,h,at:now};
    send('pupil-area', {tab, seq:++seq, x,y,w,h});
  }

  function presence(state, peers) {
    if (pupil) {
      const visible = peers.filter(p => p.r === 'teacher' && p.visible !== false).map(p => p.tab).sort().join(',');
      if (visible !== teacherTabs) { teacherTabs = visible; lastSent = null; }
      publish();
      return;
    }
    if (!teacher) return;
    active = state === 'active' && !document.hidden;
    const now = performance.now();
    for (const [id, frame] of frames) {
      if (!active || now - frame.at > 6500 || !peers.some(p => p.tab === id && p.visible !== false)) frames.delete(id);
    }
    if (!active || (writing && now - writing.at > 20000)) writing = null;
    if (!active) following = false;
    if (!frames.has(currentTab)) {
      currentTab = frames.keys().next().value;
      if (following && currentTab) focus();
    }
    update();
  }

  function receive(p, peers) {
    if (!teacher || !active || document.hidden || !p || typeof p.tab !== 'string' ||
        !peers.some(peer => peer.tab === p.tab && peer.r === 'student' && peer.visible !== false) ||
        !Number.isSafeInteger(p.seq) || ![p.x,p.y,p.w,p.h].every(Number.isFinite) ||
        Math.abs(p.x) > 1e9 || Math.abs(p.y) > 1e9 || p.w < 1 || p.h < 1 || p.w > 1e6 || p.h > 1e6) return;
    const previous = frames.get(p.tab);
    if (previous && previous.seq >= p.seq) return;
    frames.set(p.tab, {x:p.x,y:p.y,w:p.w,h:p.h,seq:p.seq,at:performance.now()});
    // A stationary second tab must not steal focus on each heartbeat.
    if (previous && ['x','y','w','h'].every(k => previous[k] === p[k])) return;
    currentTab = p.tab;
    writing = null;
    update();
    if (following) focus();
  }

  // Without realtime, only new marks on this board tell us where the pupil is
  // working. Never infer their position from old homework or the teacher's marks.
  function changes(before, after) {
    if (!teacher || !pupilId || !active || frames.size || !after.length) return;
    const ids = new Set(before.map(el => el.id));
    let mark;
    for (let i = after.length - 1; i >= 0; i--) {
      if (after[i].by === pupilId && !ids.has(after[i].id)) { mark = after[i]; break; }
    }
    if (!mark) return;
    const [left,top,right,bottom] = bounds(mark);
    if (![left,top,right,bottom].every(Number.isFinite)) return;
    writing = {x:(left+right)/2, y:(top+bottom)/2, at:performance.now()};
    update();
    if (following) focus(true);
  }

  function focus(keepInView = false) {
    if (!teacher || !active || document.hidden || busy()) return;
    const frame = frames.get(currentTab);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (frame) {
      const z = Math.max(.15, Math.min(5, w/frame.w, h/frame.h));
      move({x:frame.x + (frame.w - w/z)/2, y:frame.y + (frame.h - h/z)/2, z});
    } else if (writing) {
      const {x,y,z} = camera();
      // Avoid recentering on every letter during a fallback writing session.
      if (keepInView && Math.abs((writing.x-x)*z-w/2) < w*.35 && Math.abs((writing.y-y)*z-h/2) < h*.35) return;
      move({x:writing.x-w/(2*z), y:writing.y-h/(2*z), z});
    }
  }

  function update() {
    if (!teacher) return;
    const frame = frames.has(currentTab);
    const state = [active, frame, following].join();
    if (uiState === state) return;
    uiState = state;
    find.disabled = follow.disabled = !active;
    find.title = !active ? 'Ученик должен открыть эту доску' : frame ? 'Перейти к области, которую видит ученик' :
      'Перейти к последней записи ученика при резервной связи';
    follow.title = following ? 'Отпустить и остаться здесь (Esc)' : !active ? find.title :
      frame ? 'Повторять перемещения и масштаб ученика' : 'Следовать за новыми записями ученика';
    follow.setAttribute('aria-pressed', String(following));
    label.textContent = following ? 'Отпустить' : 'Следовать';
  }

  function stop() {
    if (following) { following = false; update(); }
  }
  function ready() {
    if (!teacher || !active) return false;
    if (!busy()) return true;
    toast('Сначала завершите редактирование');
    return false;
  }
  find.onclick = () => {
    if (!ready()) return;
    if (!frames.size && !writing) return toast('Пока нет позиции. Жду подключения или новой записи ученика.');
    stop();
    focus();
    if (!frames.size) toast('Последняя запись ученика на доске');
  };
  follow.onclick = () => {
    if (following) return stop();
    if (!ready()) return;
    following = true;
    update();
    focus();
    if (!frames.size) toast('Пока нет позиции, следую за новыми записями ученика');
  };
  return {reset, presence, receive, publish, changes, stop, resize() { if (following) focus(); }};
};
