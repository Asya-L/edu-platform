const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {chromium} = require('playwright');
const mock = require('./mock.js')('unused',{},{});
const site = process.env.SITE;

async function run(browser) {
  const ctx = await browser.newContext({viewport:{width:1366,height:850}});
  ctx.setDefaultTimeout(11000);
  await ctx.route('**/*',r=>r.request().url().startsWith(site) && r.request().method()==='GET' ? r.continue() : r.abort());
  await ctx.addInitScript(mock);
  const a = await ctx.newPage(), b = await ctx.newPage(), errors=[];
  await a.goto(site+'help.html');
  await a.evaluate(()=>{
    const now = new Date().toISOString();
    localStorage.mockdb = JSON.stringify({
      edu_profiles:[{user_id:'u1',role:'teacher'},{user_id:'u2',role:'student'}],
      edu_students:[{id:'p',user_id:'u2',name:'Ученик'}],edu_lessons:[],edu_progress:[],
      edu_boards:['a','b'].map(id=>({id,student_id:'p',title:'Занятие '+id,
        data:{els:[],bg:'grid'},revision:0,created_at:now,updated_at:now}))
    });
  });
  for (const [page,id] of [[a,'u1'],[b,'u2']]) {
    page.on('pageerror',err=>{errors.push(err.message);console.error(err.message);});
    await page.addInitScript(id=>{sessionStorage.mockSessionTab=JSON.stringify({user:{id,email:id+'@test.local'}});},id);
    await page.goto(site+'board.html?b=a');
    await page.waitForFunction(()=>window.__board?.board()?.id==='a');
    await page.waitForSelector('#bdCanvas');
  }
  const shot = async name=>{
    if(process.env.BOARD_CAPTURE) await a.screenshot({path:process.env.BOARD_CAPTURE+'/'+name+'.png'});
  };
  const shared = page=>page.evaluate(()=>window.__board.els());
  const coord = '[data-tpl=coord]';
  await a.click('#bdTplBtn');
  await a.fill('#tcY0','-2');
  await a.fill('#tcY1','2');
  await a.fill('#tcF','x; log_1(x)');
  assert(await a.isDisabled(coord));
  assert.match(await a.innerText('#tcErr'),/График 2.*логарифма/);
  await a.fill('#tcF','sin²(x); sin(x^2)');
  assert(await a.isEnabled(coord));
  await a.fill('#tnA','3.5');
  assert(await a.isDisabled('[data-tpl=numline]'));
  await a.fill('#tnA','-3');
  await a.check('#tcN');
  await shot('templates');
  await a.click(coord);
  await b.waitForFunction(()=>window.__board.els().length===1);
  const [plane] = await shared(b);
  assert.deepEqual(plane.o.f,[{s:'sin²(x)'},{s:'sin(x^2)'}]);
  assert.equal(plane.ww,576);
  const locate = (page,x,y)=>page.evaluate(({plane,x,y})=>{
    const v = window.__board.view(), r = document.querySelector('#bdCanvas').getBoundingClientRect();
    return {x:r.x+(plane.x+48*(x+6)-v.x)*v.z,y:r.y+(plane.y+48*(2-y)-v.y)*v.z};
  },{plane,x,y});

  // Verify both curves on the pupil's canvas, away from labels and crossings.
  for(const [y,color] of [[Math.sin(2)**2,[62,111,216]],[Math.sin(4),[208,86,59]]]) {
    const point = await locate(b,2,y);
    await b.waitForFunction(({point,color})=>{
      const c=document.querySelector('#bdCanvas'), r=c.getBoundingClientRect();
      const bytes=c.getContext('2d').getImageData((point.x-r.x)*c.width/r.width-3,(point.y-r.y)*c.height/r.height-3,7,7).data;
      return bytes.some((_,i)=>!(i%4) && color.every((v,k)=>Math.abs(v-bytes[i+k])<10));
    },{point,color});
  }
  const open = async page=>{
    await page.click('[data-tool=select]');
    const point=await locate(page,2,1.5);
    await page.mouse.dblclick(point.x,point.y);
    await page.waitForSelector('#bdGraphF');
  };
  await open(a);
  await a.fill('#bdGraphF','1.2.3x');
  assert(await a.isDisabled('#bdGraphOk'));
  assert.match(await a.innerText('#bdGraphErr'),/число/);
  await a.fill('#bdGraphF','cos(x)\nx/3');
  await shot('edit');
  assert.deepEqual((await shared(a))[0],plane);
  await a.press('#bdGraphF','Control+Enter');
  await b.waitForFunction(()=>window.__board.els()[0].o.f[0].s==='cos(x)');
  await a.click('#bdUndo');
  await b.waitForFunction(()=>window.__board.els()[0].o.f[0].s==='sin²(x)');
  await open(a);
  await open(b);
  await a.fill('#bdGraphF','tg(x)');
  await b.fill('#bdGraphF','x^2');
  await b.click('#bdGraphOk');
  await a.waitForFunction(()=>window.__board.els()[0].o.f[0].s==='x^2');
  await a.click('#bdGraphOk');
  assert.match(await a.innerText('#bdGraphErr'),/Другой участник/);
  assert.equal((await shared(a))[0].o.f[0].s,'x^2');
  await a.click('#bdGraphX');
  await a.click('[data-tool=pt]');
  const near=await locate(a,1,1);
  await a.mouse.click(near.x+3,near.y-2);
  await b.waitForFunction(()=>window.__board.els().some(e=>e.t==='pt'));
  const pt=(await shared(b)).find(e=>e.t==='pt');
  assert.equal(pt.x,plane.x+7*48);
  assert.equal(pt.y,plane.y+48);
  await a.click('[data-tool=math]');
  await a.locator('#bdCanvas').click({position:{x:120,y:140}});
  await a.fill('#bdMathIn','(x_1+pi)/(sqrt(x^2+1))<=root(3)(8)');
  await a.click('#bdMathOk');
  await b.waitForFunction(()=>window.__board.els().some(e=>e.t==='math'));
  const download = a.waitForEvent('download');
  await a.click('#bdExport');
  const bytes = await fs.readFile(await (await download).path());
  assert.equal(bytes.subarray(1,4).toString(),'PNG');
  assert(bytes.length>10000);
  await open(a);
  await a.click('#bdPick');
  await a.click('[data-open="b"]');
  await a.waitForFunction(()=>window.__board.board().id==='b');
  assert(await a.isHidden('#bdGraph'));
  assert.equal(await a.inputValue('#bdGraphF'),'');
  await a.setViewportSize({width:390,height:844});
  await a.click('#bdTplBtn');
  await shot('phone');
  assert(await a.locator('#bdTpl').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await a.selectOption('#tuM','deg');
  await a.click('[data-tpl=unit]');
  assert.equal((await shared(a))[0].o.m,'deg');
  await a.click('#bdTplBtn');
  await a.click('[data-tpl=numline]');
  assert.equal((await shared(a))[1].kind,'numline');
  assert.deepEqual(errors,[]);
  console.log('PASS board math, plotted values, live preview, conflict, undo, snapping, export, board switch and mobile');
}

(async()=>{
  const browser = await chromium.launch({headless:true});
  try { await run(browser); } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
