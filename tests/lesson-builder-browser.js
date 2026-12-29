// End-to-end generation from synthetic material. No production key or database.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const mock = require('./mock.js');
const root = path.resolve(__dirname, '..');
const base = process.env.SITE;

// Build the next unpublished topic. Reusing an existing lesson would test
// the key and navigation of its published edition instead of a new pack.
const previous = Math.max(...Object.keys(require('../assets/catalogs.js').topics)
  .filter(id=>/^g\d+$/.test(id)).map(id=>Number(id.slice(1))));
const number = previous + 1, id = 'g'+number, ws = 'ws'+number;
const inClass = 'quiz-'+id+'a', atHome = 'quiz-'+id+'b';

function sample() {
  const short = {promptHtml: '2 + 3', answer: '5', explanationHtml: 'PRIVATE-EXPLANATION'};
  const choice = {promptHtml: '3 + 4', options: ['6', '7', '8'], answer: 'b', explanationHtml: 'PRIVATE-EXPLANATION'};
  return {
    id, previousId:'g'+previous, title:'Тестовый урок '+number, book:'Тестовый учебник',
    kicker:'Занятие '+number, durationMinutes:45, goals:['Сложение'], prerequisites:['Числа'],
    theoryHtml:'<p>Тестовая теория</p>', teacherNotesHtml:'<p>PRIVATE-TEACHER</p>',
    examples:[{title:'Пример', problemHtml:'Сумма', solutionHtml:'Разбор'}],
    practice:[1,2,3].map(n=>({promptHtml:'Задача ' + n, solutionHtml:'PRIVATE-SOLUTION'})),
    homework:[{promptHtml:'x<sup>2</sup> + log<sub>3</sub> 9', solutionHtml:'PRIVATE-SOLUTION'}],
    quizzes:{class:[short], home:[choice,short]},
    slides:['Тема','Пример','Практика'].map(title=>({title,bodyHtml:'<p>Пример слайда</p>',notes:'PRIVATE-NOTES'}))
  };
}

function build(tmp) {
  fs.writeFileSync(path.join(tmp,'lesson.json'), JSON.stringify(sample()));
  const key = crypto.randomBytes(32).toString('base64');
  const keyFile = path.join(tmp, 'synthetic.key');
  fs.writeFileSync(keyFile, key, {mode:0o600});
  const result = path.join(tmp, 'result');
  execFileSync('python3', ['scripts/build_lesson_pack.py','--input-dir',tmp,'--output',result,
    '--key-file',keyFile,'--node',process.execPath], {cwd:root, stdio:'inherit'});
  const site = path.join(result,'site');
  const read = file=>fs.readFileSync(path.join(site,file),'utf8');
  for (const file of fs.readdirSync(site,{recursive:true})) {
    if (/\.(html|js|json)$/.test(file)) {
      assert(!read(file).includes(key),file);
      assert(!read(file).includes('PRIVATE-'),file);
    }
    assert(!/teacher\.pdf$|quiz-rows\.json|\.key$/.test(file),file);
  }
  assert(read('g'+previous+'.html').includes(`href="${id}.html"`));
  assert(read('geometry.html').includes(`href="${ws}.html"`));
  assert(read(inClass+'.html').includes('1 вопрос.'));
  assert(read(atHome+'.html').includes('2 вопроса.'));
  assert(read('s'+number+'.html').includes('3 / 3'));
  assert.equal(fs.readdirSync(path.join(site,'assets/slides/'+id)).length,3);
  assert.equal(read('files/'+ws+'-student.pdf').slice(0,5),'%PDF-');
  assert(fs.existsSync(path.join(site,'t/files/'+ws+'-teacher.pdf.bin')));
  const keys = {};
  for (const row of JSON.parse(fs.readFileSync(path.join(result,'private/quiz-rows.json')))) {
    (keys[row.quiz] ||= []).push(row.answer);
  }
  assert.deepEqual(keys,{[inClass]:['5'],[atHome]:['b','5']});
  return {result, site, key, keys};
}

async function check(browser, {result, site, key, keys}) {
  const ctx = await browser.newContext();
  const errors = [];
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', e=>errors.push(e.message));
  // Local preview, without the site's auth, external requests or a live server.
  await page.route('https://**', r=>r.abort());
  await page.goto(pathToFileURL(path.join(result,'private/preview/index.html')).href);
  await page.click(`[href="${inClass}.html"]`);
  await page.fill('input[name=q1]','5');
  await page.click('#qzGo');
  await page.waitForSelector('#qzScore');
  assert.match(await page.textContent('#qzScore'), /1 из 1/);

  await ctx.addInitScript(mock(key, keys, {}));
  await ctx.route(base + '**', r=>{
    const local = new URL(r.request().url()).pathname.slice(1);
    const file = path.resolve(site,local);
    if (file.startsWith(site+path.sep) && fs.existsSync(file)) return r.fulfill({path:file});
    return r.continue();
  });
  await page.goto(base+'help.html');
  await page.evaluate(()=>{
    localStorage.mockSession = JSON.stringify({user:{id:'u2',email:'kid@test.local'}});
    localStorage.mockdb = JSON.stringify({
      edu_profiles:[{user_id:'u1',role:'teacher',email:'teacher@test.local'},{user_id:'u2',role:'student',email:'kid@test.local'}],
      edu_students:[{id:'pupil',user_id:'u2',name:'Ученик'}],edu_lessons:[],edu_progress:[],
      edu_boards:[{id:'a',student_id:'pupil',title:'Тест',data:{els:[],bg:'grid'},revision:0,created_at:new Date().toISOString()}]
    });
  });
  await page.goto(base+id+'.html');
  await page.click(`a[href="${ws}.html"]`);
  await page.waitForSelector('#wsSend');
  assert.equal(await page.locator('.sheet textarea').count(),3);
  await page.locator('.sheet textarea').first().fill('Мой ответ');
  await page.click('#wsSend');
  await page.click('#wsSend');
  await page.waitForSelector('#wsSt.ok');
  await page.evaluate(()=>{
    localStorage.mockSession = JSON.stringify({user:{id:'u1',email:'teacher@test.local'}});
    localStorage.setItem('ws.student','pupil');
  });
  await page.goto(base+id+'.html');
  await page.waitForSelector('[data-teacher-check]');
  assert.match(await page.textContent('main'), /PRIVATE-TEACHER/);
  await page.click(`a[href="t.html#${ws}"]`);
  await page.waitForSelector('#wsWho');
  assert.equal(await page.locator('.sheet textarea').first().inputValue(),'Мой ответ');
  await page.goto(base+'journal.html');
  await page.selectOption('#lTopic',id);
  assert.equal(await page.inputValue('#lHw'),'Д1. x^(2) + log_(3) 9');
  assert.equal(await page.inputValue('#lQuiz'),atHome);
  await page.goto(base+'board.html?b=a');
  await page.waitForFunction(()=>window.__board?.board()?.id === 'a');
  await page.click('#bdSlBtn');
  await page.selectOption('#bdSlG','Геометрия · Атанасян');
  await page.selectOption('#bdSlD',id);
  const thumbs = page.locator('#bdSl [data-k] img');
  assert.equal(await thumbs.count(),3);
  await thumbs.last().evaluate(async img=>{img.loading='eager';await img.decode();});
  assert.equal(await thumbs.last().evaluate(img=>img.naturalWidth),1280);
  await thumbs.last().click();
  await page.waitForFunction(id=>window.__board.els().some(el=>el.src==='sl:'+id+'/03'),id);
  assert.deepEqual(errors,[]);
  console.log('PASS: new lesson, offline preview, student submission, teacher edition, journal and board');
}

(async()=>{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(),'lesson-test-'));
  try {
    const bundle = build(tmp);
    const browser = await chromium.launch();
    try { await check(browser,bundle); } finally { await browser.close(); }
  } finally { fs.rmSync(tmp,{recursive:true,force:true}); }
})().catch(error=>{console.error(error);process.exitCode=1;});
