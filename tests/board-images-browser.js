const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {chromium} = require('playwright');
const mock = require('./mock.js')('unused',{},{});
const site = process.env.SITE;

// Slow down the same in-memory storage client used by the board. No private
// files, real accounts, or requests to a storage service are needed.
function simulateStorage() {
  const client=window.supabase.createClient();
  const from=client.storage.from;
  const control=window.mediaTest={sign:[],uploads:[],removed:[]};
  client.storage.from=bucket=>{
    const real=from(bucket);
    if(bucket!=='edu-board')return real;
    return {
      async upload(path,...args) {
        control.uploads.push(path);
        if(control.holdUpload) await new Promise(resolve=>{control.finishUpload=resolve;});
        return real.upload(path,...args);
      },
      async remove(paths) {
        control.removed.push(...paths);
        return real.remove(paths);
      },
      async createSignedUrls(paths,...args) {
        control.sign.push(paths);
        if(control.omit) return {data:[],error:null};
        if(control.fail) throw Error('offline');
        if(control.holdSign) await new Promise(resolve=>{control.finishSign=resolve;});
        return real.createSignedUrls(paths,...args);
      }
    };
  };
}
async function run(browser) {
  const ctx=await browser.newContext({viewport:{width:1250,height:840}});
  ctx.setDefaultTimeout(11000);
  await ctx.route('**/*',r=>r.request().url().startsWith(site) && r.request().method()==='GET' ? r.continue() : r.abort());
  await ctx.addInitScript(mock+';('+simulateStorage.toString()+')();');
  const teacher=await ctx.newPage(), pupil=await ctx.newPage();
  const errors=[];
  await teacher.goto(site+'help.html');
  const png=await teacher.evaluate(()=>{
    const canvas=document.createElement('canvas');
    canvas.width=500;canvas.height=1000;
    const c=canvas.getContext('2d');
    c.fillStyle='#ff3300';c.fillRect(0,0,500,1000);
    const photo=canvas.toDataURL('image/png');
    const now=new Date().toISOString();
    localStorage.mockdb=JSON.stringify({
      edu_profiles:[{user_id:'u1',role:'teacher'},{user_id:'u2',role:'student'},{user_id:'u3',role:'student'}],
      edu_students:[{id:'p',user_id:'u2',name:'Ученик А'},{id:'q',user_id:'u3',name:'Ученик Б'}],
      edu_lessons:[],edu_progress:[],
      edu_boards:['a','b'].map(id=>({id,student_id:id==='a'?'p':'q',title:'Занятие '+id,
        data:{els:[],bg:'grid'},revision:0,created_at:now,updated_at:now}))
    });
    return photo.split(',')[1];
  });
  const photo={name:'page.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')};
  for(const [page,id] of [[teacher,'u1'],[pupil,'u2']]) {
    page.on('pageerror',err=>{errors.push(err.message);console.error(err.message);});
    await page.addInitScript(id=>{sessionStorage.mockSessionTab=JSON.stringify({user:{id,email:id+'@test.local'}});},id);
    await page.goto(site+'board.html?b=a');
    await page.waitForFunction(()=>window.__board?.board()?.id==='a');
    await page.waitForSelector('#bdCanvas');
  }
  async function switchTo(id) {
    await teacher.click('#bdPick');
    await teacher.selectOption('#bmStudent',id==='a'?'p':'q');
    await teacher.waitForFunction(id=>window.__board.board()?.id===id,id);
  }
  const uploads = page=>page.evaluate(()=>window.__board.els().filter(e=>e.t==='img'));
  const ready = (page,src)=>page.waitForFunction(s=>window.__board.imgOk(s),src);

  await teacher.evaluate(()=>{mediaTest.holdUpload=true;});
  await teacher.setInputFiles('#bdFile',photo);
  await teacher.waitForFunction(()=>!!mediaTest.finishUpload);
  await teacher.waitForSelector('#bdMedia');
  await switchTo('b');
  await teacher.evaluate(()=>mediaTest.finishUpload());
  await teacher.waitForFunction(()=>mediaTest.removed.length===1 && Object.keys(JSON.parse(localStorage.mockfiles)).length===0);
  assert.deepEqual(await uploads(teacher),[]);
  assert.deepEqual(await uploads(pupil),[]);
  await teacher.evaluate(()=>{delete mediaTest.finishUpload;});
  await teacher.setInputFiles('#bdFile',photo);
  await teacher.waitForFunction(()=>!!mediaTest.finishUpload);
  await teacher.click('#bdMediaCancel');
  await teacher.waitForSelector('#bdMedia',{state:'hidden'});
  await teacher.evaluate(()=>mediaTest.finishUpload());
  await teacher.waitForFunction(()=>mediaTest.removed.length===2);
  assert.deepEqual(await uploads(teacher),[]);
  await switchTo('a');
  await teacher.evaluate(()=>{mediaTest.holdUpload=false;mediaTest.omit=true;});
  await pupil.setInputFiles('#bdFile',photo);
  await teacher.waitForSelector('#bdMediaRetry');
  const [img]=await uploads(teacher);
  assert.match(img.src,/^st:a\//);
  assert.deepEqual([img.ww,img.hh],[260,520]);
  await ready(pupil,img.src);
  await teacher.evaluate(()=>{mediaTest.omit=false;mediaTest.fail=true;});
  const prompt = teacher.waitForEvent('dialog');
  const attempt = teacher.click('#bdExport');
  const dialog = await prompt;
  assert.match(dialog.message(),/пустыми рамками/);
  await dialog.dismiss();
  await attempt;
  await teacher.waitForFunction(()=>mediaTest.sign.length===2);
  await teacher.waitForSelector('#bdMediaRetry');
  await teacher.evaluate(()=>{mediaTest.fail=false;mediaTest.holdSign=true;});
  await teacher.click('#bdMediaRetry');
  await teacher.waitForFunction(()=>!!mediaTest.finishSign);

  const downloads=[];
  teacher.on('download',d=>downloads.push(d));
  await teacher.click('#bdExport');
  assert(await teacher.isDisabled('#bdExport'));
  await switchTo('b');
  await teacher.evaluate(()=>mediaTest.finishSign());
  assert(await teacher.isEnabled('#bdExport'));
  assert(await teacher.isHidden('#bdMedia'));
  assert.deepEqual(await uploads(teacher),[]);
  await teacher.evaluate(()=>{delete mediaTest.finishSign;});
  await switchTo('a');
  await teacher.waitForFunction(()=>!!mediaTest.finishSign);
  assert.equal(downloads.length,0);
  await teacher.click('#bdExport');
  assert(await teacher.isDisabled('#bdExport'));
  const saved=teacher.waitForEvent('download');
  await teacher.evaluate(()=>mediaTest.finishSign());
  await ready(teacher,img.src);
  const bytes=await fs.readFile(await (await saved).path());
  const center=await teacher.evaluate(async encoded=>{
    const image=new Image();
    image.src='data:image/png;base64,'+encoded;
    await image.decode();
    const canvas=document.createElement('canvas');
    canvas.width=image.width;canvas.height=image.height;
    const c=canvas.getContext('2d');
    c.drawImage(image,0,0);
    return [...c.getImageData(image.width/2,image.height/2,1,1).data];
  },bytes.toString('base64'));
  assert(center[0]>235 && center[1]<85 && center[2]<30,'export should contain the actual photo');
  assert.equal(downloads.length,1);
  assert.deepEqual(errors,[]);
  console.log('PASS photo isolation across pupils, portrait sizing, missing URLs, retry, cancelled and complete PNG');
}
(async()=>{
  const browser=await chromium.launch({headless:true});
  try {await run(browser);} finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
