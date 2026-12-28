const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createCipheriv,randomBytes}=require('node:crypto');
const {chromium}=require('playwright');
const ids=['a18','ma26','g21','mg24'],privateDir=process.env.LESSON_PRIVATE_INPUT;
const catalog=require('../assets/catalogs.js'),keys={};
const root=path.resolve(__dirname,'..');
for(const id of ids)for(const suffix of 'ab'){
 const source=fs.readFileSync(path.join(root,'quiz-'+id+suffix+'.html'),'utf8');
 keys['quiz-'+id+suffix]=Array.from(source.matchAll(/class="qz-q" data-q="\d+">([\s\S]*?)(?=<div class="qz-q"|<div class="qz-bar")/g),m=>m[1].includes('type="radio"')?'a':'0');
 assert.equal(keys['quiz-'+id+suffix].length,6);
}
let contentKey='test-key-unused';
if(privateDir){
 contentKey=fs.readFileSync(path.join(privateDir,'content-key.txt'),'utf8').trim();
 for(const fixture of JSON.parse(fs.readFileSync(path.join(privateDir,'quiz-fixtures.json'),'utf8')))keys[fixture.quiz]=Object.keys(fixture.answers).sort((a,b)=>a-b).map(k=>fixture.answers[k]);
}
const mock=require('./mock.js')(contentKey,keys,{}),SITE=process.env.SITE;
async function checkTeacherPdfs(browser){
 const key=randomBytes(32), iv=randomBytes(12), cipher=createCipheriv('aes-256-gcm',key,iv);
 const lesson=JSON.stringify({title:'Урок 5',html:'<main><h2 id="practice">Задачи урока</h2></main>'});
 const pack=Buffer.concat([iv,cipher.update(lesson),cipher.final(),cipher.getAuthTag()]);
 const answersKey=randomBytes(32), answersIv=randomBytes(12);
 const answersCipher=createCipheriv('aes-256-gcm',answersKey,answersIv);
 const answerFixtures=Object.fromEntries(Array.from({length:8},(_,i)=>{
  const n=i+1;
  return ['g5-advanced-'+n,'<p>Проверочный ответ С'+n+'</p><svg aria-label="Готовое сечение"><path d="M0 0L4 4"/></svg><ol><li>Первая проверка</li></ol>'];
 }));
 const answersPack=Buffer.concat([answersIv,answersCipher.update(JSON.stringify(answerFixtures)),answersCipher.final(),answersCipher.getAuthTag()]);
 const pdfs=[
  ['g5-paired-sections','g5-pairs-solutions','Парные сечения — разбор учителя.pdf'],
  ['g5-advanced-sections','g5-advanced-solutions','Сложные сечения — разбор учителя.pdf'],
  ['g5-homework-v2','g5-homework-v2-solutions','Сечения — домашняя работа, вариант 2 — решения.pdf']
 ];
 const bytes=id=>Buffer.from('%PDF-1.4\n% '+id+' download fixture\n');
 const ctx=await browser.newContext({acceptDownloads:true});
 try {
  await ctx.route(/googleapis|gstatic/,r=>r.abort());
  await ctx.route('**/t/g5.bin?*',r=>r.fulfill({body:pack}));
  await ctx.route('**/t/g5-advanced-notes.bin?*',r=>r.fulfill({body:answersPack}));
  await ctx.addInitScript(require('./mock.js')(key.toString('base64'),{},{}));
  await ctx.addInitScript(files=>{
   sessionStorage.setItem('mockSessionTab',JSON.stringify({user:{id:'u1',email:'teacher@test.local'}}));
   localStorage.setItem('mockTeacherPdfs',JSON.stringify(files));
   window.open=()=>null; // Verify the download works even when pop-ups are blocked.
  },Object.fromEntries(pdfs.map(([id])=>[id,bytes(id).toString('base64')])));
  const page=await ctx.newPage();
  await page.goto(SITE+'t.html#g5/g5-tests');
  const teacherTests=page.locator('#g5-tests a');
  await teacherTests.last().waitFor();
  assert.deepEqual(await teacherTests.evaluateAll(links=>links.map(a=>a.getAttribute('href'))),['quiz-g5a.html','quiz-g5b.html']);
  for (const quiz of ['quiz-g5a','quiz-g5b']){
   await page.goto(SITE+'t.html#g5/g5-tests');
   await page.locator('#g5-tests a[href="'+quiz+'.html"]').click();
   await page.waitForURL('**/'+quiz+'.html');
   assert.equal(await page.locator('#qzForm [data-q]').count(),8);
  }
  for(const [id,anchor,filename] of pdfs){
   await page.goto(SITE+'t.html#g5/'+anchor);
   const button=page.locator('#'+anchor);
   await button.waitFor();
   const [download]=await Promise.all([page.waitForEvent('download'),button.click()]);
   assert.equal(download.suggestedFilename(),filename);
   assert.deepEqual(fs.readFileSync(await download.path()),bytes(id));
  }
  await page.evaluate(key=>localStorage.setItem('mockContentKeys',JSON.stringify({g5_advanced_content_key:key})),answersKey.toString('base64'));
  await page.reload();
  await page.waitForSelector('#g5-advanced-solutions[href]');
  assert.equal(await page.locator('#section-advanced .g5-construction').count(),8);
  assert.equal(await page.locator('#section-advanced .g5-construction svg').count(),8);
  await page.locator('#g5-advanced-solutions').click();
  await page.waitForSelector('#g5-advanced-answer-1[open]');
  assert(await page.getByText('Проверочный ответ С1',{exact:true}).isVisible());
  await page.goto(SITE+'t.html#g5/g5-advanced-answer-8');
  await page.waitForSelector('#g5-advanced-answer-8[open]');
  assert(await page.getByText('Проверочный ответ С8',{exact:true}).isVisible());
  assert.equal(await page.locator('#section-advanced button#g5-advanced-solutions').count(),0);
  console.log('PASS LESSON-UI: eight protected drawings and solutions open inline; legacy PDF fallback works');
 } finally {await ctx.close();}
}
(async()=>{
 const browser=await chromium.launch();
 try{
  await checkTeacherPdfs(browser);
  const ctx=await browser.newContext({viewport:{width:1280,height:900}}),errors=[];await ctx.route(/googleapis|gstatic/,r=>r.abort());await ctx.addInitScript(mock);
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(SITE+'help.html');
  await p.evaluate(()=>{localStorage.setItem('mockSession',JSON.stringify({user:{id:'u2',email:'kid@test.local'}}));localStorage.setItem('mockdb',JSON.stringify({edu_profiles:[{user_id:'u1',email:'teacher@test.local',role:'teacher'},{user_id:'u2',email:'kid@test.local',role:'student'}],edu_students:[{id:'s1',user_id:'u2',name:'Тестовый ученик'}],edu_lessons:[],edu_progress:[]}));});
  for(const id of ids){
   const suffix=/^g\d+$/.test(id)?id.slice(1):id,slide='s'+suffix,ws='ws'+suffix;
   const classic=id==='a18', slideCount=classic?20:10;
   await p.goto(SITE+id+'.html');await p.waitForSelector('#homework');
   assert.equal(await p.locator(classic?'#homework ~ .task .task-no':'#homework .task-no').count(),6);
   assert.equal(await p.locator(classic?'#practice ~ .task:not(#test ~ .task) .task-no':'#practice .practice-task').count(),classic?8:6);
   assert.equal(await p.locator('[data-teacher-check]').count(),0);
   await p.setViewportSize({width:390,height:844});
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,id+' mobile overflow');await p.setViewportSize({width:1280,height:900});
   await p.goto(SITE+slide+'.html');await p.waitForSelector('.slide.on');assert.equal(await p.textContent('#cnt'),'1 / '+slideCount);await p.click('#next');assert.equal(await p.textContent('#cnt'),'2 / '+slideCount);
   const image=await ctx.request.get(SITE+'assets/slides/'+(classic?'a18book/01.jpg':id+'/01.png'));assert.equal(image.status(),200);
   const pdf=await ctx.request.get(SITE+'files/'+ws+'-student.pdf');assert.equal(pdf.status(),200);assert((await pdf.body()).subarray(0,5).equals(Buffer.from('%PDF-')));
   await p.goto(SITE+ws+'.html');await p.waitForSelector('.wsf');await p.locator('textarea.wsf').first().fill('Проверяем сохранение рассуждений');await p.locator('#wsBar button.go').click();
   await p.waitForFunction(()=>document.querySelector('#wsSt').textContent.includes('Нажми «Сдать» ещё раз'));
   await p.locator('#wsBar button.go').click();
   await p.waitForFunction(ws=>JSON.parse(localStorage.getItem('mockdb')).edu_ws_answers.some(w=>w.ws===ws&&w.submitted_at),ws);
   for(const variant of 'ab'){
    const qid='quiz-'+id+variant;await p.goto(SITE+qid+'.html');await p.waitForSelector('#qzForm [data-q]');
    for(let i=1;i<=6;i++){
     const box=p.locator('[data-q="'+i+'"]'),radios=box.locator('input[type=radio]');
     if(await radios.count())await box.locator('input[value="'+keys[qid][i-1]+'"]').check();else await box.locator('input[type=text]').fill(keys[qid][i-1]);
    }
    await p.click('#qzGo');await p.waitForSelector('#qzScore:not([hidden])');
    assert.match(await p.textContent('#qzScore'),/6 из 6/);
   }
  }
  console.log('PASS LESSON-UI-01: 4 lessons, 50 slides, 4 printable worksheets and 8 self-checks work for a pupil');
  const pupilAnswerRequests=[];
  p.on('request',req=>{if(/\/t\/g5-(section-solutions|advanced-notes)\.bin$/.test(new URL(req.url()).pathname))pupilAnswerRequests.push(req.url());});
  await p.setViewportSize({width:390,height:844});
  await p.goto(SITE+'g5.html#section-practice');
  await p.getByRole('link',{name:'Тест к уроку',exact:true}).click();
  await p.waitForURL('**/g5.html#test');
  assert.equal(await p.locator('a[href="quiz-g5a.html"]').count(),1);
  assert.equal(await p.locator('a[href="quiz-g5b.html"]').count(),0);
  const g5=p.locator('#section-practice .section-drills img');
  await g5.last().scrollIntoViewIfNeeded();
  assert.deepEqual(await g5.evaluateAll(imgs=>imgs.map(img=>img.getAttribute('src'))),
    Array.from({length:14},(_,i)=>'assets/fig/g5-section-'+(i+1)+'.svg'));
  assert.equal(await p.locator('#section-solutions').count(),0);
  const pairs=p.locator('#section-pairs .s5-pair-grid');
  assert.deepEqual(await pairs.evaluateAll(gs=>gs.map(g=>[...g.querySelectorAll('img')].map(im=>im.getAttribute('src')))),
    Array.from({length:5},(_,i)=>['a','b'].map(v=>'assets/fig/g5-pair-'+(i+1)+v+'.svg')));
  assert.equal(await p.locator('#section-pairs svg, #section-pairs .ex-sol').count(),0);
  assert.equal(await p.locator('#g5-pairs-solutions').count(),0);
  assert.equal(await p.locator('#g5-advanced-solutions').count(),0);
  assert.equal(await p.locator('#g5-homework-v2-solutions').count(),0);
  const advanced=p.locator('#section-advanced img');
  assert.deepEqual(await advanced.evaluateAll(imgs=>imgs.map(img=>img.getAttribute('src'))),
    Array.from({length:8},(_,i)=>'assets/fig/g5-advanced-'+(i+1)+'.svg'));
  assert.equal(await p.locator('#section-advanced .g5-construction, #section-advanced svg').count(),0);
  assert.equal(pupilAnswerRequests.length,0);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'g5 mobile overflow');
  await p.setViewportSize({width:1280,height:900});
  console.log('PASS LESSON-UI: pupil sees all eight advanced conditions and no teacher explanations');
  await p.goto(SITE+'t.html#a18');await p.waitForURL('**/index.html');
  console.log('PASS LESSON-UI-02: pupil cannot enter teacher materials');
  await p.evaluate(()=>{localStorage.setItem('mockSession',JSON.stringify({user:{id:'u1',email:'teacher@test.local'}}));localStorage.setItem('ws.student','s1');});
  await p.goto(SITE+'journal.html');await p.waitForSelector('#lTopic option[value="a18"]',{state:'attached'});
  for(const id of ids){await p.fill('#lHw','');await p.selectOption('#lTopic',id);const text=await p.inputValue('#lHw');assert.equal((text.match(/^Д\d+\./gm)||[]).length,6);assert.equal(await p.inputValue('#lQuiz'),'quiz-'+id+'b');assert.equal(text,catalog.homeworkHints[id].text);}
  console.log('PASS LESSON-UI-03: all four lessons can be assigned as complete homework with the matching quiz');
  if(privateDir){
   for(const id of ids){
    await p.goto(SITE+'t.html#'+id);await p.waitForSelector('[data-teacher-check="TEACHER-ONLY-'+id+'-CONTENT"]');
    const suffix=/^g\d+$/.test(id)?id.slice(1):id;
    await p.goto(SITE+'t.html#ws'+suffix);await p.waitForSelector('[data-teacher-check="TEACHER-ONLY-'+id+'-CONTENT"]');
   }
   for(const book of ['algebra','algebra-m','geometry','geometry-m']){await p.goto(SITE+'t.html#'+book);await p.waitForSelector('[data-lesson-pack]');}
   console.log('PASS LESSON-UI-04: actual encrypted teacher lessons, worksheets and course indexes open with the owner key');
  }
  assert.deepEqual(errors,[]);await ctx.close();
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
