// Only write into the staging area. Catalogues contain public metadata only.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const root = path.resolve(__dirname, '..');
const version = text => createHash('sha256').update(text).digest('hex').slice(0, 12);
const escape = text => String(text).replace(/[&<>"']/g, ch =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[ch]);

// The data literals are JSON embedded in JS. Preserve the surrounding application code.
function updateJSON(source, name, edit) {
  const match = new RegExp('\\b' + name + '\\s*=\\s*(?=[{\\[])').exec(source);
  if (!match) throw Error('Нет блока ' + name);
  const start = match.index + match[0].length;
  let depth = 0, quoted = false;
  for (let i = start; i < source.length; i++) {
    const ch = source[i];
    if (quoted && ch === '\\') { i++; continue; }
    if (ch === '"') quoted = !quoted;
    if (quoted) continue;
    if (ch === '[' || ch === '{') depth++;
    if (ch === ']' || ch === '}') depth--;
    if (!depth) {
      const data = JSON.parse(source.slice(start, i + 1));
      edit(data);
      return source.slice(0, start) + JSON.stringify(data, null, 2) + source.slice(i + 1);
    }
  }
  throw Error('Незакрытый блок ' + name);
}

function courseRow(pack) {
  const links = [[pack.id, 'конспект'], [pack.slide, 'слайды'], [pack.ws, 'лист'], ['quiz-' + pack.id + 'a', 'тест']];
  return '<section class="new-lesson-pack" data-lesson-pack="' + pack.id + '">' +
    '<div class="lessons"><div class="lesson-row"><div class="lesson-no">' + pack.number + '</div>' +
    '<div><h3><a href="' + pack.id + '.html">' + escape(pack.title) + '</a></h3><p>' + escape(pack.kicker) + '</p></div>' +
    '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
    links.map(([page, label]) => '<a class="pill" href="' + page + '.html">' + label + '</a>').join('') +
    '</div></div></div></section>';
}

function register(data, pack) {
  const {id, title, group, course, previous, count, ws} = pack;
  const current = data.groups.find(g => g[1].some(t => t[0] === id));
  const destination = current || (previous
    ? data.groups.find(g => g[1].some(t => t[0] === previous))
    : data.groups.find(g => g[0].startsWith(group)));
  if (!destination || !destination[0].startsWith(group)) throw Error('Не найдена группа для ' + id);
  if (current) current[1].find(t => t[0] === id)[1] = pack.topic;
  else {
    const index = previous ? destination[1].findIndex(t => t[0] === previous) + 1 : 0;
    destination[1].splice(index, 0, [id, pack.topic]);
  }
  data.lessonPacks ||= {};
  data.lessonPacks[id] = {id, title, group, course, previous, count, ws, row: courseRow(pack)};
  data.quizzes['quiz-' + id + 'a'] = title + ' · тест в классе';
  data.quizzes['quiz-' + id + 'b'] = title + ' · тест домой';
  data.worksheets[ws] = pack.subject + ' · ' + title + ' · рабочий лист';
  data.homeworkHints[id] = {src: pack.source, text: pack.homework, full: pack.homework,
    ws: 'рабочий лист ' + title, quiz: 'quiz-' + id + 'b'};
}

function connect(site, packs, preview, revision) {
  const pages = new Map();
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  function page(id) {
    if (!pages.has(id)) {
      const staged = path.join(site, id + '.html');
      pages.set(id, fs.existsSync(staged) ? fs.readFileSync(staged, 'utf8') : read(id + '.html'));
    }
    return pages.get(id);
  }
  const include = (array, value) => { if (!array.includes(value)) array.push(value); };
  const auth = updateJSON(read('assets/auth.js'), 'TEACHER_PAGES', ids => {
    for (const p of packs) { include(ids, p.id); include(ids, p.ws); }
  });
  const teacher = updateJSON(page('t'), 'TF', paths => {
    for (const p of packs) include(paths, 'files/' + p.ws + '-teacher.pdf');
  });
  pages.set('t', teacher.replace(/VER = '[^']+'/, "VER = 'lp-" + revision + "'"));
  const catalog = updateJSON(read('assets/catalogs.js'), 'data', data => {
    for (const p of packs) {
      const ids = [p.id, p.slide, p.ws, 'quiz-' + p.id + 'a', 'quiz-' + p.id + 'b'];
      if (!preview && !data.lessonPacks?.[p.id]) {
        // Worksheet labels are preallocated for future chapters, including ws22.
        const exists = ids.find(id => fs.existsSync(path.join(root, id + '.html')) ||
          fs.existsSync(path.join(root, 't', id + '.bin')) || data.quizzes[id] ||
          fs.existsSync(path.join(root, 't/files', id + '-teacher.pdf.bin')));
        if (exists || data.groups.some(g => g[1].some(t => t[0] === p.id))) {
          throw Error('Адрес ' + (exists || p.id) + ' уже занят. Для старого урока доступен предварительный просмотр.');
        }
      }
      ids.forEach(page);
      register(data, p);
      const html = page(p.course);
      const row = data.lessonPacks[p.id].row;
      const marker = '<section class="new-lesson-pack" data-lesson-pack="' + p.id + '">';
      if (html.includes(marker)) {
        const start = html.indexOf(marker);
        const end = html.indexOf('</section>', start);
        if (end < 0) throw Error('Не найдена граница урока ' + p.id);
        pages.set(p.course, html.slice(0, start) + row + html.slice(end + 10));
      } else if (!html.includes('href="' + p.id + '.html"')) {
        const end = html.lastIndexOf('</main>');
        if (end < 0) throw Error('Нет оглавления ' + p.course);
        pages.set(p.course, html.slice(0, end) + row + html.slice(end));
      }
    }
    for (const pack of Object.values(data.lessonPacks)) {
      if (!pack.previous || !packs.some(p => p.id === pack.previous || p.id === pack.id)) continue;
      const html = page(pack.previous);
      const link = '<a href="' + pack.id + '.html">' + escape(pack.title) + ' →</a>';
      const start = html.lastIndexOf('<div class="pager">');
      const end = html.indexOf('</div>', start);
      if (start < 0 || end < 0) throw Error('Нет навигации у ' + pack.previous);
      const pager = html.slice(start, end);
      const old = new RegExp('<a href="' + pack.id + '\\.html">[^<]*</a>');
      const updated = old.test(pager) ? pager.replace(old, () => link) : pager + link;
      pages.set(pack.previous, html.slice(0, start) + updated + html.slice(end));
    }
  });
  fs.mkdirSync(path.join(site, 'assets'), {recursive:true});
  fs.writeFileSync(path.join(site, 'assets/catalogs.js'), catalog);
  fs.writeFileSync(path.join(site, 'assets/auth.js'), auth);
  for (const id of ['index', 'homework', 'journal', 'progress', 'board', 't']) {
    if (!page(id).includes('assets/catalogs.js?v=')) throw Error('Нет каталога у ' + id);
  }
  const catalogUrl = 'assets/catalogs.js?v=' + version(catalog);
  const authUrl = 'assets/auth.js?v=' + version(auth);
  for (const [id, source] of pages) {
    const html = source.replace(/assets\/auth\.js\?v=[^"']+/g, authUrl)
      .replace(/assets\/catalogs\.js\?v=[^"']+/g, catalogUrl);
    fs.writeFileSync(path.join(site, id + '.html'), html);
  }
}

module.exports = {connect, updateJSON};
if (require.main === module) {
  console.error('Для сборки используйте python3 scripts/build_lesson_pack.py --help');
  process.exitCode = 1;
}
