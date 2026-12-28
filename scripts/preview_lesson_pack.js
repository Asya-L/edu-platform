// A local, private preview, separated from the files that go to the site.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function buildPreview(site, privateDir, packs, protectedPages) {
  const preview = path.join(privateDir, 'preview');
  fs.mkdirSync(path.join(preview, 'assets'), {recursive:true});
  for (const name of ['style.css', 'lesson-pack.css', 'slides.css', 'slides.js', 'worksheet.js',
    'worksheet.css', 'quiz.js', 'quiz.css']) {
    fs.copyFileSync(path.join(root, 'assets', name), path.join(preview, 'assets', name));
  }
  const header = '<header class="top"><div class="wrap"><a class="brand" href="index.html">' +
    '<span class="logo">∑</span>К урокам</a><span>Локальный просмотр</span></div></header>';
  const shell = (title, body) => '<!doctype html><html lang="ru"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1"><title>' + esc(title) + '</title>' +
    '<link rel="stylesheet" href="assets/style.css"><link rel="stylesheet" href="assets/lesson-pack.css">' +
    '</head><body>' + body + '</body></html>';
  const write = (id, html) => {
    for (const [,file] of html.matchAll(/src="(assets\/fig\/[\w.-]+\.(?:png|svg|jpe?g|webp))"/g)) {
      fs.mkdirSync(path.join(preview,'assets/fig'), {recursive:true});
      fs.copyFileSync(path.join(root,file),path.join(preview,file));
    }
    fs.writeFileSync(path.join(preview, id + '.html'), html);
  };
  const links = html => html.replace(/href="(?:geometry|algebra)(?:-m)?\.html"/g, 'href="index.html"')
    .replace(/<a href="([a-z]+\d+)\.html">← Предыдущий урок<\/a>/g,
      (link, id) => packs.some(p => p.id === id) ? link : '')
    .replaceAll('href="files/', 'href="../../site/files/');
  const keys = {};
  for (const row of JSON.parse(fs.readFileSync(path.join(privateDir, 'quiz-rows.json')))) {
    (keys[row.quiz] ||= []).push(row.answer);
  }
  const mock = require('../tests/mock.js')('unused', keys, {});
  fs.writeFileSync(path.join(preview, 'offline.js'), mock + `;
    localStorage.mockSession = JSON.stringify({user:{id:'u2',email:'kid@test.local'}});
    if (!localStorage.mockdb) localStorage.mockdb = JSON.stringify({
      edu_profiles:[{user_id:'u2',role:'student'}],edu_students:[{id:'pupil',user_id:'u2'}],
      edu_lessons:[],edu_progress:[]
    });
    window.KABINET = {state: Promise.resolve({session:{user:{id:'u2'}}, role:'student'}),
      sb:window.supabase.createClient(), esc:value=>String(value)};
  `);
  const cards = [];
  const ordered = [...packs].sort((a,b) => a.group.localeCompare(b.group,'ru') || a.number - b.number);
  for (const p of ordered) {
    for (const id of [p.id, p.slide, p.ws, 'quiz-' + p.id + 'a', 'quiz-' + p.id + 'b']) {
      const body = fs.readFileSync(path.join(site, id + '.html'), 'utf8')
        .replace(/<script>document\.documentElement\.dataset\.page=[\s\S]*?<meta name="description"/,
          '<script>document.documentElement.dataset.page="' + id + '"</script><script src="offline.js"></script>\n<meta name="description"')
        .replace(/<link [^>]*href="https:[^>]+>/g, '')
        .replace(/<header class="top">[\s\S]*?<\/header>/, header);
      write(id, links(body));
    }
    const title = esc(p.title);
    const notes = protectedPages[p.id].html.replace('class="teacher-block"', 'id="teacher" class="teacher-block"');
    write(p.id + '-teacher', shell(p.title, header + links(notes)));
    const resources = [[p.id + '.html','Конспект'], [p.slide + '.html','Слайды · ' + p.count],
      [p.ws + '.html','Рабочий лист'], ['quiz-' + p.id + 'a.html','Тест в классе'], ['quiz-' + p.id + 'b.html','Тест дома']];
    const buttons = resources.map(([href, label], i) => '<a class="btn' + (i ? ' ghost' : '') + '" href="' + href + '">' + label + '</a>').join('');
    cards.push('<article class="card" style="min-width:0"><div class="tag">' + esc(p.group) + ' · Урок ' + p.number + '</div><h2 style="margin-top:8px">' + title + '</h2>' +
      '<div class="btns">' + buttons + '</div><p style="margin-top:22px"><a href="../../site/files/' + p.ws + '-student.pdf">Печатный лист</a>' +
      ' · <a href="' + p.id + '-teacher.html#teacher">Разбор для учителя</a> · <a href="../' + p.ws + '-teacher.pdf">Решения в PDF</a></p></article>');
  }
  write('index', shell('Мастерская уроков', '<main class="wrap narrow" style="padding-block:46px">' +
    '<div class="kicker">Кабинет математики · локальная сборка</div><h1>Мастерская уроков</h1>' +
    '<p class="lede">В этой папке есть решения и заметки для учителя. Не отправляйте её ученикам. ' +
    'Пробные ответы сохраняются только в вашем браузере.</p><div style="display:grid;gap:22px;margin-top:30px">' +
    cards.join('') + '</div></main>'));
}

module.exports = {buildPreview};
