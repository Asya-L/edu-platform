// Field positions are persisted as string keys. Keep the document order stable.
(function (K) {
  'use strict';
  if (!K || !K.state) return;

  const time = value => new Date(value).toLocaleTimeString('ru-RU', {hour:'2-digit', minute:'2-digit'});
  const date = value => new Date(value).toLocaleDateString('ru-RU', {day:'2-digit', month:'2-digit'});
  const normalize = value => String(value || '').replace(/<[^>]+>/g, '').replace(/&nbsp;|\s+/g, '')
    .replace(/[−–]/g, '-').replace(/,/g, '.').replace(/^→/, '').toLowerCase();

  function buildFields(sheet, readonly, changed) {
    return Array.from(sheet.querySelectorAll('.blank, td.box, .lines'), (node, index) => {
      const key = String(index);
      if (node.matches('td.box')) {
        const answer = node.querySelector('.teacher.ans');
        const el = document.createElement('span');
        el.className = 'wstf';
        function select(value) {
          for (const button of el.children) {
            const on = button.textContent === value;
            button.classList.toggle('on', on);
            button.setAttribute('aria-pressed', String(on));
          }
        }
        for (const label of ['В', 'Н']) {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = label;
          button.disabled = readonly;
          button.addEventListener('click', () => {
            select(button.classList.contains('on') ? '' : label);
            changed();
          });
          el.append(button);
        }
        select('');
        node.replaceChildren(el);
        if (answer) node.append(answer);
        return {
          key, el, set: select, get: () => el.querySelector('.on')?.textContent || '',
          correct: answer ? (answer.textContent.includes('В') ? 'В' : 'Н') : ''
        };
      }
      const blank = node.classList.contains('blank');
      const el = document.createElement(blank ? 'input' : 'textarea');
      el.className = 'wsf';
      el.readOnly = readonly;
      if (blank) {
        el.type = 'text';
        el.autocomplete = 'off';
        el.setAttribute('aria-label', 'Ответ ' + (index + 1));
      } else {
        el.rows = Math.max(2, node.children.length);
        el.setAttribute('aria-label', 'Решение');
      }
      if (!readonly) el.addEventListener('input', changed);
      node.replaceWith(el);
      return {key, el, set: value => { el.value = value; }, get: () => el.value.trim()};
    });
  }

  function collect(fields) {
    const answers = {};
    for (const field of fields) {
      const value = field.get();
      if (value) answers[field.key] = value.slice(0, 2000);
    }
    return answers;
  }

  function fill(fields, answers) {
    for (const field of fields) field.set(answers?.[field.key] || '');
  }

  function storage(key, value) {
    try {
      if (value === undefined) return JSON.parse(localStorage.getItem(key));
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch { return false; }
  }

  async function student(ws, bar, sheet, userId) {
    const legacyKey = 'ws.draft.' + ws;
    const draftKey = legacyKey + '.' + userId;
    let result;
    try { result = await K.sb.rpc('edu_ws_mine', {p_ws: ws}); } catch { result = null; }
    if (!result || result.error) {
      // An unreadable server record is not an empty worksheet.
      bar.hidden = false;
      bar.innerHTML = '<span class="st err" role="status">Не удалось загрузить сохранённые ответы.</span>' +
        '<button type="button">Загрузить ещё раз</button>';
      bar.querySelector('button').onclick = event => {
        event.currentTarget.disabled = true;
        student(ws, bar, sheet, userId);
      };
      return;
    }
    const server = result.data;
    const local = storage(draftKey);
    // An old, unscoped draft must never be submitted automatically under a different account.
    const legacy = storage(legacyKey);
    const restore = local?.a && (!server || new Date(local.t) > new Date(server.updated_at));
    const fields = buildFields(sheet, false, changed);
    fill(fields, restore ? local.a : server?.answers);

    bar.hidden = false;
    bar.innerHTML = '<span class="st" id="wsSt" role="status"></span>' +
      '<button type="button" class="go" id="wsSend">Сдать лист учителю</button>';
    const bottom = document.createElement('div');
    bottom.className = 'wsbar no-print';
    bottom.innerHTML = '<span class="st" id="wsSt2"></span>' +
      '<button type="button" class="go" id="wsSend2">Сдать лист учителю</button>';
    sheet.after(bottom);
    const messages = [bar.firstElementChild, bottom.firstElementChild];
    const buttons = [bar.lastElementChild, bottom.lastElementChild];
    function status(text, cls = '') {
      for (const message of messages) {
        message.textContent = text;
        message.className = 'st ' + cls;
      }
    }

    let submitted = server?.submitted_at;
    let timer = null, saving = false, pending = false, submitPending = false;
    let revision = 0, confirmPartial = false, recover;
    if (submitted) status('Лист сдан в ' + time(submitted) + ' (' + date(submitted) + '). Можно поправить и сдать ещё раз.', 'ok');
    else {
      messages[0].textContent = 'Заполняй прямо здесь — ответы сохраняются сами.';
      messages[1].textContent = 'Закончил? Отправь лист учителю.';
    }

    function changed() {
      recover?.remove();
      revision++;
      confirmPartial = false;
      storage(draftKey, {a: collect(fields), t: new Date().toISOString()});
      status('Сохраняю…');
      clearTimeout(timer);
      timer = setTimeout(() => save(false), 1200);
    }

    // One writer per sheet. Autosaves can coalesce, but a submit cannot be downgraded.
    async function save(submit) {
      clearTimeout(timer);
      timer = null;
      pending = true;
      if (submit) {
        recover?.remove();
        submitPending = true;
        buttons.forEach(button => { button.disabled = true; });
        status('Сдаю лист…');
      }
      if (saving) return;
      saving = true;
      try {
        while (pending) {
          const send = submitPending;
          pending = submitPending = false;
          const version = revision;
          const answers = collect(fields);
          const stored = storage(draftKey, {a: answers, t: new Date().toISOString()});
          let response;
          try {
            response = await K.sb.rpc('edu_ws_save', {p_ws: ws, p_answers: answers, p_submit: send});
          } catch { response = null; }
          const error = response?.error;
          const data = response?.data;
          if (error || !data || (send && !data.submitted_at)) {
            const reason = /no student/.test(error?.message) ? 'Учитель ещё не добавил тебя в журнал.'
              : /could not find the function|PGRST202|does not exist/i.test(error?.message + ' ' + error?.code)
                ? 'Сдача листа на сайте ещё не включена.' : 'Проверь интернет и попробуй ещё раз.';
            status((send ? 'Лист не сдан. ' : 'Не получилось сохранить. ') + reason +
              (stored ? ' Ответы сохранены в этом браузере.' : ' Не закрывай страницу.'), 'err');
            continue;
          }
          submitted = data.submitted_at || submitted;
          // A slow response must never delete a newer local edit.
          if (revision !== version || pending) continue;
          storage(draftKey, null);
          if (send) status('Лист сдан учителю в ' + time(submitted) + '. Можно поправить и сдать ещё раз.', 'ok');
          else status('Сохранено в ' + time(data.updated_at) +
            (submitted ? ' · лист уже сдан, учитель увидит изменения' : ' · учитель видит ответы, когда откроет лист'),
            submitted ? 'ok' : '');
        }
      } finally {
        saving = false;
        buttons.forEach(button => { button.disabled = false; });
      }
    }

    function submit() {
      const count = Object.keys(collect(fields)).length;
      if (!count) return status('Лист пустой — сначала заполни хотя бы что-нибудь.', 'err');
      if (count < fields.length && !confirmPartial) {
        confirmPartial = true;
        status('Заполнено ' + count + ' из ' + fields.length + '. Нажми «Сдать» ещё раз, чтобы отправить так.');
        return;
      }
      confirmPartial = false;
      save(true);
    }
    buttons.forEach(button => button.addEventListener('click', submit));
    if (!restore && legacy?.a && (!server || new Date(legacy.t) > new Date(server.updated_at))) {
      recover = document.createElement('button');
      recover.type = 'button';
      recover.textContent = 'Восстановить прежний черновик';
      recover.onclick = () => {
        if (!window.confirm('В этом браузере есть черновик без имени ученика. Если это твой черновик, заменить им ответы в листе?')) return;
        if (storage(draftKey, legacy)) storage(legacyKey, null);
        fill(fields, legacy.a);
        changed();
      };
      bar.append(recover);
    }
    window.addEventListener('pagehide', () => { if (timer !== null) save(false); });
    if (restore) save(false);
  }

  function showMarks(fields, answers) {
    let correct = 0, total = 0;
    for (const field of fields) {
      const value = answers[field.key];
      const mark = document.createElement('span');
      if (field.correct) {
        total++;
        if (!value) continue;
        const ok = value === field.correct;
        if (ok) correct++;
        mark.className = 'wsmark ' + (ok ? 'y' : 'n');
        mark.textContent = ok ? 'верно' : 'неверно';
      } else {
        const key = field.el.closest('li, .calc > div')?.querySelector('.teacher.ans');
        if (!value || !field.el.matches('input') || !key || normalize(key.textContent) !== normalize(value)) continue;
        mark.className = 'wsmark y';
        mark.textContent = 'совпало';
      }
      field.el.after(mark);
    }
    return total ? ' · «верно/неверно»: ' + correct + ' из ' + total : '';
  }

  async function teacher(ws, bar, sheet) {
    const [students, results] = await Promise.all([
      K.sb.from('edu_students').select('id,name'),
      K.sb.from('edu_ws_answers').select('*').eq('ws', ws)
    ]);
    if (!bar.isConnected) return;
    bar.hidden = false;
    if (results.error) {
      bar.textContent = 'Не удалось загрузить ответы. Обновите страницу.';
      return;
    }
    const names = new Map((students.data || []).map(s => [s.id, s.name]));
    const rows = (results.data || []).sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
    if (!rows.length) {
      bar.innerHTML = '<span class="st">Ответов учеников на этот лист пока нет. Ученик заполняет лист на сайте — ответы появятся здесь.</span>';
      return;
    }
    bar.innerHTML = '<label class="st" for="wsWho" style="flex:0 0 auto;min-width:0">Ответы ученика:</label>' +
      '<select id="wsWho"><option value="">— лист с ответами —</option></select><span class="st" id="wsInfo"></span>';
    const select = bar.querySelector('select');
    const info = bar.querySelector('#wsInfo');
    for (const row of rows) {
      const label = row.submitted_at ? 'сдан ' + date(row.submitted_at) : 'черновик ' + date(row.updated_at);
      select.add(new Option((names.get(row.student_id) || 'Ученик') + ' · ' + label, row.student_id));
    }
    let fields;
    async function show() {
      sheet.querySelectorAll('.wsmark').forEach(mark => mark.remove());
      const row = rows.find(r => r.student_id === select.value);
      if (!row) {
        if (fields) fill(fields, {});
        info.textContent = '';
        return;
      }
      if (!fields) fields = buildFields(sheet, true);
      const answers = row.answers || {};
      fill(fields, answers);
      info.textContent = 'Заполнено ' + Object.keys(answers).length + ' из ' + fields.length +
        showMarks(fields, answers) + (row.submitted_at ? ' · сдан ' + date(row.submitted_at) + ' в ' + time(row.submitted_at)
          : ' · ещё не сдан, последнее сохранение ' + time(row.updated_at));
      document.body.classList.remove('hide-ans');
      document.querySelectorAll('[data-mode]').forEach(el => el.classList.toggle('on', el.dataset.mode === 'teacher'));
      if (row.submitted_at && (!row.seen_at || new Date(row.seen_at) < new Date(row.submitted_at))) {
        const now = new Date().toISOString();
        const result = await K.sb.from('edu_ws_answers').update({seen_at: now}).eq('student_id', row.student_id).eq('ws', ws);
        if (!result.error) row.seen_at = now;
      }
    }
    select.addEventListener('change', show);
    let wanted;
    try {
      wanted = localStorage.getItem('ws.student');
      localStorage.removeItem('ws.student');
    } catch {}
    if (wanted && rows.some(r => r.student_id === wanted)) {
      select.value = wanted;
      await show();
    }
  }

  // The teacher viewer can mount several different worksheets without a page reload.
  K.mountWorksheet = async function (ws, bar) {
    const state = await K.state;
    const sheet = bar.parentNode?.querySelector('.sheet');
    if (!state?.session || !K.sb || !sheet || !bar.isConnected) return;
    if (state.role !== 'teacher') return student(ws, bar, sheet, state.session.user.id);
    if (!state.asStudent) return teacher(ws, bar, sheet);
    buildFields(sheet, false, () => {});
    bar.hidden = false;
    bar.innerHTML = '<span class="st">Режим «глазами ученика»: ответы учителя не сохраняются.</span>';
  };
  const page = document.documentElement.dataset.page;
  const bar = document.getElementById('wsBar');
  if (bar && page.startsWith('ws')) K.mountWorksheet(page, bar);
})(window.KABINET);
