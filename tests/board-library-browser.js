// Exercise a shared presentation in two isolated user sessions. Only synthetic
// data and local test keys are used, including for protected teacher sheets.
const assert = require('node:assert/strict');
const {randomBytes,createCipheriv} = require('node:crypto');
const {chromium} = require('playwright');
const site = process.env.SITE;
const key = randomBytes(32);
const mock = require('./mock.js')(randomBytes(32).toString('base64'), {}, {});
const iv = randomBytes(12);
const cipher = createCipheriv('aes-256-gcm',key,iv);
const sheet = {title:'Проверка',html:'<ol class="sheet"><li>Вычисли 7 + 4 <span class="blank"></span><span class="ans">ответ-для-учителя</span></li></ol>'};
const binary = Buffer.concat([iv,cipher.update(JSON.stringify(sheet)),cipher.final(),cipher.getAuthTag()]);

async function run(browser) {
  const context = await browser.newContext({viewport:{width:1366,height:850}});
  context.setDefaultTimeout(11000);
  await context.route('**/*',r=>r.request().url().startsWith(site) && r.request().method()==='GET' ? r.continue() : r.abort());
  await context.route(/\/t\/wsa(?:19|21)\.bin(\?|$)/,r=>r.fulfill({body:binary}));
  await context.addInitScript('if(window===top){'+mock+'}');
  const teacher = await context.newPage(), pupil = await context.newPage();
  const errors = [];
  await teacher.goto(site+'help.html');
  await teacher.evaluate(k=>{
    const now = new Date().toISOString();
    localStorage.mockContentKeys=JSON.stringify({informatics_content_key:k});
    localStorage.mockdb=JSON.stringify({
      edu_profiles:[{user_id:'u1',role:'teacher'},{user_id:'u2',role:'student'}],
      edu_students:[{id:'p',user_id:'u2',name:'Ученик'}],edu_lessons:[],edu_progress:[],
      edu_quiz_keys:[{quiz:'kr-a1-1',q:1,answer:'ключ-для-учителя'}],edu_ws_answers:[],
      edu_boards:['a','b'].map(id=>({id,student_id:'p',title:'Занятие 12.02',data:{els:[],bg:'grid'},revision:0,created_at:now,updated_at:now}))
    });
  },key.toString('base64'));
  for(const [page,id] of [[teacher,'u1'],[pupil,'u2']]) {
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    await page.addInitScript(id=>{if(window!==top)return;sessionStorage.mockSessionTab=JSON.stringify({user:{id,email:id+'@test.local'}});},id);
    await page.goto(site+'board.html?b=a');
    await page.waitForFunction(()=>window.__board?.board()?.id==='a');
    await page.waitForSelector('#bdCanvas');
  }
  const shot = async (page,name) => {
    if(process.env.BOARD_CAPTURE) await page.screenshot({path:process.env.BOARD_CAPTURE+'/'+name+'.png'});
  };
  const shared = () => teacher.evaluate(()=>JSON.stringify(window.__board.els()));
  const menu = async (group,deck) => {
    await teacher.click('#bdSlBtn');
    await teacher.selectOption('#bdSlG',{label:group});
    await teacher.selectOption('#bdSlD',deck);
  };
  const t = teacher.frameLocator('#bdLive'), p = pupil.frameLocator('#bdLive');
  const on = (frame,n) => frame.locator('#cnt').filter({hasText:new RegExp('^'+n+' / 13$')}).waitFor();
  const start = async n => {
    await menu('Информатика','infstart'+n+'-lab');
    if(n===1 && process.env.BOARD_CAPTURE) {
      await teacher.locator('#bdSl img').first().evaluate(img=>img.decode());
      await shot(teacher,'menu');
    }
    await teacher.click('#bdSlLive');
    await Promise.all([on(t,1),on(p,1)]);
  };
  const exit = async () => {
    await teacher.click('#bdInk');
    for(const page of [teacher,pupil]) await page.locator('#bdLive').waitFor({state:'hidden'});
  };

  await start(1);
  await p.locator('.slide.on .answers button').nth(1).click();
  await t.locator('.slide.on.solved .right').waitFor();
  await t.locator('#next').click();
  await on(p,2);
  await t.locator('.slide.on [data-bit="1"]').click();
  await p.locator('.slide.on [data-bit="1"][aria-pressed=true]').waitFor();
  const input = frame => frame.locator('.slide.on textarea');
  assert.equal(await input(p).inputValue(),'print(bin(7))');
  await input(t).fill('print(42)');
  await t.locator('.slide.on .run').click();
  await t.locator('.slide.on output').filter({hasText:'42'}).waitFor();
  await shot(teacher,'slide');
  assert.equal(await input(p).inputValue(),'print(bin(7))');
  assert(!(await shared()).includes('print(42)'));
  await teacher.evaluate(()=>window.__board.flush());
  await pupil.reload();
  await on(p,2);
  assert.equal(await input(p).inputValue(),'print(bin(7))');
  await p.locator('#prev').click();
  await t.locator('.slide.on.solved .right').waitFor();
  await t.locator('#next').click();
  await on(p,2);
  assert.equal(await input(t).inputValue(),'print(42)');
  await t.locator('.slide.on .share').click();
  await pupil.waitForFunction(()=>window.__board.els().some(e=>e.py && e.s==='print(42)' && e.result==='42'));
  await pupil.locator('#bdLive').waitFor({state:'hidden'});
  await shot(teacher,'ink');
  await teacher.getByRole('button',{name:'Интерактив',exact:true}).click();
  await on(p,2);
  await p.locator('#next').click();
  await on(t,3);
  await exit();
  const refs = await teacher.evaluate(()=>window.__board.els().filter(e=>e.sl).map(e=>e.src));
  assert.deepEqual(refs,['sl:infstart1-lab/02','sl:infstart1-lab/03']);
  for (let n=2;n<=5;n++) {
    await start(n);
    await t.locator('#next').click();
    await on(p,2);
    if(n===5) {
      await pupil.setViewportSize({width:390,height:844});
      await shot(pupil,'mobile');
      await p.locator('#cnt').click();
      await p.locator('dialog>button').nth(9).click();
      await on(t,10);
      await t.locator('.slide.on .done').first().click();
      await p.locator('.slide.on .done[aria-pressed=true]').waitFor();
    }
    await exit();
  }
  await menu('Алгебра · Мерзляк','ma26');
  assert.equal(await teacher.locator('#bdSlLive').count(),0);
  await teacher.click('#bdSl [data-k="1"]');
  await teacher.waitForFunction(()=>window.__board.imgOk('sl:ma26/01'));
  assert(await pupil.locator('#bdTaskBtn').isHidden());
  await teacher.click('#bdTaskBtn');
  await teacher.selectOption('#bdTaskProg','Алгебра · Алимов');
  await teacher.selectOption('#bdTaskSel','q:kr-a1-1');
  const first = teacher.locator('#bdTaskList [data-ins="0"]');
  await first.waitFor();
  await first.click();
  assert((await shared()).includes('Контрольная работа'));
  assert(!(await shared()).includes('ключ-для-учителя'));
  await teacher.click('#bdTaskBtn');
  for(const id of ['wsa19','wsa21']) {
    await teacher.selectOption('#bdTaskSel','w:'+id);
    await first.waitFor();
    assert((await teacher.innerText('#bdTaskList')).includes('Вычисли'));
  }
  await first.click();
  assert(!(await shared()).includes('ответ-для-учителя'));
  assert.deepEqual(errors,[]);
  console.log('PASS five shared decks, navigation, controls, private Python, posting, markup, PNG, exam and protected worksheets');
}

(async()=>{
  const browser = await chromium.launch({headless:true});
  try { await run(browser); } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
