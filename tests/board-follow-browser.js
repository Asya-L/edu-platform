// Two independent cameras on one shared board, with synthetic pupils only.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const mock = require('./mock.js')('unused', {}, {});
const site = process.env.SITE;
const camera = page => page.evaluate(() => {
  const {x,y,z} = window.__board.view();
  const canvas = document.getElementById('bdCanvas');
  const w = canvas.clientWidth/z, h = canvas.clientHeight/z;
  return {x:x+w/2, y:y+h/2, w,h,z};
});

async function sameArea(teacher, pupil) {
  const target = await camera(pupil);
  await teacher.waitForFunction(t => {
    const {x,y,z} = window.__board.view();
    const canvas = document.getElementById('bdCanvas');
    const w = canvas.clientWidth/z, h = canvas.clientHeight/z;
    return Math.abs(x+w/2-t.x)<.01 && Math.abs(y+h/2-t.y)<.01 &&
      w >= t.w-.01 && h >= t.h-.01 && Math.min(w-t.w,h-t.h) < .01;
  },target);
}

async function scroll(page,dx,dy) {
  const old = await camera(page);
  await page.locator('#bdCanvas').hover({position:{x:140,y:145}});
  await page.mouse.wheel(dx,dy);
  await page.waitForFunction(x=>window.__board.view().x!==x,old.x-old.w/2);
}

async function open(page,id='a') {
  await page.goto(site+'board.html?b='+id);
  await page.waitForFunction(id=>window.__board?.board()?.id===id,id);
  await page.waitForSelector('#bdCanvas');
}

async function run(browser) {
  const context = await browser.newContext({viewport:{width:1366,height:850}});
  context.setDefaultTimeout(7500);
  const errors = [];
  await context.route('**/*',r=>r.request().url().startsWith(site) ? r.continue() : r.abort());
  await context.addInitScript(mock);
  const teacher = await context.newPage(), pupil = await context.newPage();
  await teacher.goto(site+'help.html');
  await teacher.evaluate(()=>{
    const now = new Date().toISOString();
    localStorage.mockdb = JSON.stringify({
      edu_profiles:[{user_id:'u1',role:'teacher'},{user_id:'u2',role:'student'}],
      edu_students:[{id:'p',user_id:'u2',name:'Ученик'}],edu_lessons:[],edu_progress:[],
      edu_boards:['a','b'].map(id=>({id,student_id:'p',title:'Занятие 12.02',
        data:{els:[],bg:'grid'},revision:0,created_at:now,updated_at:now}))
    });
  });
  for (const [page,id] of [[teacher,'u1'],[pupil,'u2']]) {
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(id=>{
      sessionStorage.mockSessionTab = JSON.stringify({user:{id,email:id+'@test.local'}});
    },id);
  }
  const find = teacher.locator('#bdFindStudent'), follow = teacher.locator('#bdFollowStudent');
  const pressed = () => follow.getAttribute('aria-pressed');
  const live = () => teacher.waitForFunction(()=>document.querySelector('#bdFindStudent').title.includes('области'));
  await open(teacher);
  assert(await find.isDisabled());
  await pupil.setViewportSize({width:980,height:735});
  await open(pupil);
  assert(await pupil.locator('#bdStudentView').isHidden());
  await live();
  await scroll(pupil,1540,2750);
  await pupil.click('#bdZin');
  await pupil.waitForTimeout(260);
  const original = await camera(pupil);
  assert.notDeepEqual(await camera(teacher), original);
  await find.click();
  await sameArea(teacher,pupil);
  assert.equal(await pressed(),'false');
  assert.deepEqual(await camera(pupil),original);
  const still = await camera(teacher);
  await scroll(pupil,-1020,880);
  await teacher.waitForTimeout(250);
  assert.deepEqual(await camera(teacher),still);
  await follow.click();
  await sameArea(teacher,pupil);
  assert.equal(await pressed(),'true');
  await scroll(pupil,625,-940);
  await pupil.click('#bdZout');
  await sameArea(teacher,pupil);
  await teacher.setViewportSize({width:1120,height:800});
  await sameArea(teacher,pupil);
  assert(await pupil.locator('#bdToast').isHidden());
  assert(await pupil.locator('#bdPeer').isVisible());
  assert.equal(await pupil.evaluate(()=>JSON.parse(localStorage['mockPulse:a:teacher']).view),undefined);
  assert.equal(await teacher.evaluate(()=>JSON.parse(localStorage.mockdb).edu_boards[0].revision),0);
  await teacher.keyboard.press('Escape');
  assert.equal(await pressed(),'false');
  await follow.click();
  await scroll(teacher,490,-700);
  assert.equal(await pressed(),'false');
  await follow.click();
  await teacher.locator('#bdCanvas').click({position:{x:125,y:110}});
  assert.equal(await pressed(),'false');
  await follow.click();
  const hide = value => {
    Object.defineProperty(document,'hidden',{configurable:true,value});
    document.dispatchEvent(new Event('visibilitychange'));
  };
  await pupil.evaluate(hide,true);
  await teacher.waitForSelector('#bdFindStudent:disabled');
  assert.equal(await pressed(),'false');
  await pupil.evaluate(hide,false);
  await live();
  await follow.click();
  await sameArea(teacher,pupil);
  await teacher.setViewportSize({width:390,height:844});
  await sameArea(teacher,pupil);
  assert(await teacher.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
  assert((await follow.boundingBox()).x+(await follow.boundingBox()).width<=390);
  await teacher.setViewportSize({width:1366,height:850});
  await teacher.click('#bdPick');
  await teacher.click('[data-open="b"]');
  await teacher.waitForFunction(()=>window.__board.board().id==='b');
  await teacher.waitForSelector('#bdPeer.absent');
  assert.equal(await pressed(),'false');
  assert(await find.isDisabled());
  // Connection labels can reflow on a narrow device. The board origin and
  // zoom must be independent of camera messages from the previous board.
  const other = await teacher.evaluate(()=>window.__board.view());
  await scroll(pupil,885,-800);
  await teacher.waitForTimeout(220);
  assert.deepEqual(await teacher.evaluate(()=>window.__board.view()),other);
  console.log('PASS board find, follow, zoom, mobile, detach, visibility and isolated boards');

  await teacher.evaluate(()=>{localStorage.mockNoRealtime='true';});
  await open(pupil,'b');
  await open(teacher,'b');
  await teacher.waitForSelector('#bdFollowStudent:enabled');
  await follow.click();
  await teacher.waitForFunction(()=>document.querySelector('#bdFollowStudent').getAttribute('aria-pressed')==='true');
  await scroll(pupil,4030,2780);
  await pupil.click('[data-tool=pt]');
  await pupil.locator('#bdCanvas').click({position:{x:135,y:140}});
  await teacher.waitForFunction(()=>window.__board.view().x>2500);
  const point=await teacher.evaluate(()=>window.__board.els()[0]);
  assert(Math.abs((await camera(teacher)).x-point.x)<20);
  await follow.click();
  assert.equal(await pressed(),'false');
  await teacher.click('#bdShow');
  await pupil.waitForFunction(x=>window.__board.view().x===x,await teacher.evaluate(()=>window.__board.view().x));
  assert.deepEqual(errors,[]);
  console.log('PASS backup follows new pupil marks and only Show moves the pupil camera');
  await context.close();
}

(async()=>{
  const browser = await chromium.launch();
  try { await run(browser); } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
