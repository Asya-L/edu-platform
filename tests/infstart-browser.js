const assert = require('node:assert/strict');
const {randomBytes, createCipheriv} = require('node:crypto');
const {chromium} = require('playwright');
const SITE = process.env.SITE;
const quizIds = Array.from({length:5}, (_, i) => ['a', 'b'].map(letter => 'quiz-infstart' + (i + 1) + letter)).flat();

(async () => {
  const browser = await chromium.launch();
  try {
    const key = randomBytes(32);
    function seal(notes) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      return Buffer.concat([iv, cipher.update(JSON.stringify(notes)), cipher.final(), cipher.getAuthTag()]);
    }
    const notesFixture = '<p>Закрытый тестовый разбор</p>';
    const notes = Object.fromEntries(['plan', 'practice', 'test', 'homework'].map(field => [field, notesFixture]));
    const bin = seal(notes);
    const overview = seal({title:'Информатика', html:'<main class="wrap"><h1>Информатика</h1></main>'});
    const quizFixtures = Object.fromEntries(quizIds.map(id => [id, ['1','2','3','4','5','6']]));
    quizFixtures['quiz-infstart1b'] = ['код1','2','код11','4','5','6'];
    const context = await browser.newContext({viewport:{width:1250,height:840}});
    await context.route(/googleapis|gstatic/, route => route.abort());
    await context.route(/\/t\/infstart[1-5]-notes\.bin\?/, route => route.fulfill({body:bin}));
    await context.route('**/t/ege-inf.bin?*', route => route.fulfill({body:overview}));
    await context.addInitScript(require('./mock.js')(key.toString('base64'), quizFixtures, {}));
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(SITE + 'help.html');
    await page.evaluate(testKey => {
      localStorage.setItem('mockSession', JSON.stringify({user:{id:'u1',email:'teacher@test.local'}}));
      localStorage.setItem('mockContentKeys', JSON.stringify({informatics_content_key:testKey}));
      localStorage.setItem('mockdb', JSON.stringify({
        edu_profiles:[{user_id:'u1',role:'teacher'},{user_id:'u2',role:'student'}],
        edu_students:[{id:'course-student',user_id:'u2',name:'Тестовый ученик'}],
        edu_lessons:[],edu_progress:[],
        edu_boards:[{id:'course-board',student_id:'course-student',title:'Доска к лекции',data:{els:[],bg:'grid'},revision:0}]
      }));
    }, key.toString('base64'));

    await page.goto(SITE + 'ege-inf.html#informatics-start');
    await page.waitForURL('**/t.html#ege-inf/informatics-start');
    await page.waitForSelector('#informatics-start .card');
    assert.equal(await page.locator('#informatics-start .card').count(), 5);
    for (let i = 1; i <= 5; i++) {
      const slug = 'infstart' + i;
      await page.goto(SITE + slug + '.html');
      await page.waitForURL('**/t.html#' + slug);
      await page.waitForSelector('#teacher-practice summary');
      assert.equal(await page.locator('details[id^="teacher-"]').count(), 4);
      assert.match(await page.locator('#teacher-practice').textContent(), /Закрытый тестовый разбор/);
      assert.equal(await page.locator('nav .on').textContent(), 'Информатика');
      assert.equal(await page.locator('.py-demo a[href^="s'+slug+'.html#"]').count(), 6);
    }

    await page.goto(SITE + 'journal.html');
    for (let i = 5; i >= 1; i--) {
      const slug = 'infstart' + i;
      await page.selectOption('#lTopic', slug);
      assert.equal(await page.inputValue('#lQuiz'), 'quiz-' + slug + 'b');
      assert.equal((await page.inputValue('#lHw')).match(/^Д[1-7]\./gm).length, 7);
    }
    await page.click('#lSend');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('mockdb')).edu_lessons.some(x => x.topic === 'infstart1' && x.hw_sent_at));
    await page.evaluate(() => localStorage.setItem('bdSlLast',JSON.stringify({_: 'infstart1-steps'})));
    await page.goto(SITE + 'board.html?b=course-board');
    await page.waitForFunction(() => window.__board?.board()?.id === 'course-board');
    await page.locator('#bdSlBtn').click();
    await page.locator('#bdSlG').selectOption({label:'Информатика'});
    assert.equal(await page.inputValue('#bdSlD'), 'infstart1-lab');
    const panel = page.locator('#bdPyPanel');
    const code = panel.locator('textarea');
    async function runPython(expected) {
      await panel.locator('.run').click();
      await panel.locator('.run:enabled').waitFor();
      assert.equal(await panel.locator('output').textContent(),expected);
    }
    await page.locator('#bdSl [data-k="2"]').click();
    await page.getByRole('button',{name:'Python · Урок 1 · Слайд 2'}).click();
    assert.equal(await code.inputValue(),'print(bin(6))');
    await runPython('0b110');
    await code.fill('print(bin(5))');
    await runPython('0b101');
    assert.equal(await page.evaluate(()=>window.__board.els().length),1);
    await page.click('#bdPyPost');
    await page.waitForFunction(()=>window.__board.els().some(e=>e.py && e.result==='0b101'));
    await page.click('#bdUndo');
    assert.equal(await page.evaluate(()=>window.__board.els().length),1);
    await page.click('#bdRedo');
    await page.getByRole('button',{name:'Открыть код Python с доски'}).click();
    assert.equal(await code.inputValue(),'print(bin(5))');
    await code.fill('print(4+3)');
    await runPython('7');
    await page.click('#bdPyPost');
    await page.waitForFunction(()=>window.__board.els().some(e=>e.py && e.result==='7'));
    await page.click('#bdSlBtn');
    await page.selectOption('#bdSlD','infstart2-lab');
    await page.locator('#bdSl [data-k="5"]').click();
    await page.getByRole('button',{name:'Python · Урок 2 · Слайд 5'}).click();
    await runPython('1021');
    await page.click('#bdPyNew');
    await code.fill('for n in range(3):\n    print(n)');
    await runPython('0\n1\n2');
    await page.click('#bdPyClose');
    await page.click('#bdPython');
    assert.equal(await code.inputValue(),'for n in range(3):\n    print(n)');
    await page.click('#bdPyClose');
    await page.click('#bdSlBtn');
    for (const [lesson,slide,expected] of [[3,7,'8 68\n11 92\n13 54'],[4,5,'37\n37'],[5,6,'2\n4\n6']]) {
      await page.selectOption('#bdSlD','infstart'+lesson+'-lab');
      await page.locator('#bdSl [data-k="'+slide+'"]').click();
      await page.getByRole('button',{name:'Python · Урок '+lesson+' · Слайд '+slide, exact:true}).click();
      await runPython(expected);
      await page.click('#bdPyClose');
      await page.click('#bdSlBtn');
    }
    await page.locator('#bdSlD').selectOption('infstart5-lab');
    assert(await page.locator('#bdSl a[href="sinfstart5.html"]').isVisible());
    assert.equal(await page.locator('#bdSl [data-k]').count(), 13);
    await page.locator('#bdSl [data-k="12"]').click();
    await page.waitForFunction(() => window.__board.els().some(e => e.src === 'sl:infstart5-lab/12'));
    for (const id of ['infstart5-lab','infstart5-steps']) {
      assert((await page.request.get(SITE+'assets/slides/'+id+'/12.jpg')).ok());
    }

    await page.evaluate(() => localStorage.setItem('mockSession', JSON.stringify({user:{id:'u2',email:'student@test.local'}})));
    await page.goto(SITE + 't.html#infstart1');
    await page.waitForURL('**/index.html');
    await page.setViewportSize({width:390,height:844});
    await page.goto(SITE + 'ege-inf.html');
    assert.equal(await page.locator('#informatics-start .card').count(), 5);
    for (let i = 1; i <= 5; i++) {
      const slug = 'infstart' + i;
      await page.goto(SITE + slug + '.html');
      assert.equal(await page.locator('#' + slug + '-exam a[href^="https://inf-ege.sdamgia.ru/problem?id="]').count(), 1);
      assert.equal(await page.locator('#' + slug + '-examples .ex').count(), 5);
      assert.equal(await page.locator('#' + slug + '-examples .try-it').count(), 5);
      assert.equal(await page.locator('#' + slug + '-practice .task').count(), 8);
      assert.equal(await page.locator('#' + slug + '-homework .task').count(), 7);
      assert.equal(await page.locator('#teacher-practice').count(), 0);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2));
      const theory = await page.evaluate(() => ({
        links:[...document.querySelectorAll('main a.kicker')].map(a=>a.getAttribute('href')),
        titles:[...document.querySelectorAll('main a.kicker + h3')].map(h=>h.textContent),
        code:[...document.querySelectorAll('main details:has(a[href^="sinfstart"]) pre code')].map(c=>c.textContent),
        practice:[...document.querySelectorAll('main [id$="-practice"] .task')].map(t=>t.textContent.trim())
      }));
      await page.goto(SITE + 's' + slug + '.html');
      assert.equal(await page.textContent('#cnt'), '1 / 13');
      assert.equal(await page.locator('.slide.lab textarea').count(),8);
      assert.equal(await page.locator('.practice .task').count(),8);
      assert.deepEqual(theory.links,Array.from({length:13},(_,j)=>'s'+slug+'.html#'+(j+1)));
      assert.deepEqual(theory.titles,await page.locator('.slide:not(.exam) :is(h1,h2)').allTextContents());
      assert.deepEqual(theory.code,await page.locator('.lab textarea').evaluateAll(nodes=>nodes.map(t=>t.value)));
      assert.deepEqual(theory.practice,await page.locator('.practice .task').evaluateAll(nodes=>nodes.map(t=>t.textContent.trim())));
      await page.click('#next');
      const current = page.locator('.slide.on');
      if(i===1){
        await current.locator('[data-bit="2"]').click();
        await current.locator('[data-bit="1"]').click();
        assert.equal(await current.locator('textarea').inputValue(), 'print(bin(5))');
        await current.locator('.run').click();
        await current.locator('.run:enabled').waitFor();
        assert.equal(await current.locator('output').textContent(),'0b101');
        await current.locator('textarea').fill('print(2+2)');
        await page.keyboard.press('Enter');
        await page.keyboard.press('Control+Enter');
        await current.locator('.run:enabled').waitFor();
        assert.equal(await page.textContent('#cnt'), '2 / 13');
        assert.equal(await current.locator('output').textContent(),'4');
        await current.locator('.restore').click();
        assert.equal(await current.locator('textarea').inputValue(),'print(bin(5))');
      }
      if (i===5) {
        await page.click('#cnt');
        await page.locator('dialog > button').nth(4).click();
        await current.getByRole('button',{name:'n = 9'}).click();
        assert.match(await current.locator('textarea').inputValue(),/^n = 9\n/);
        for (let step=0;step<3;step++) await current.locator('[data-step="1"]').click();
        assert.match(await current.locator('.model .note').textContent(),/38/);
        await current.locator('.run').click();
        await current.locator('.run:enabled').waitFor();
        assert.equal(await current.locator('output').textContent(),'38');
      }
      await page.click('#cnt');
      await page.locator('dialog > button').nth(8).click();
      await current.locator('.run').click();
      await current.locator('.run:enabled').waitFor();
      assert.equal(await current.locator('output').textContent(),['33 135','6\n18','21 86',(4n**16n+2n**36n-16n).toString(2)+'\n29','6 469030538\nF 469034148'][i-1]);
      await page.click('#next');
      await current.locator('.scratch').click();
      assert.equal(await current.locator('textarea').inputValue(),'');
      await current.locator('.scratch').click();
      await page.keyboard.press('End');
      assert.equal(await page.textContent('#cnt'), '13 / 13');
      await page.goto(SITE + 'ws' + slug + '.html');
      assert.equal(await page.locator('.sheet .lines').count(), 8);
    }

    await page.goto(SITE + 'homework.html');
    await page.locator('a[href^="quiz-infstart1b.html?hw="]').click();
    await page.waitForSelector('#fano-assigned:not([hidden])');
    for (const [i, value] of ['1','2','11','4','5','6'].entries()) {
      await page.locator('[data-q="' + (i + 1) + '"] input').fill(value);
    }
    await page.click('#qzGo');
    await page.waitForFunction(() => /6 из 6.*первая попытка засчитана/.test(document.getElementById('fano-score').textContent));
    assert.deepEqual(errors, []);
    console.log('PASS five informatics lectures, teacher-only notes, practice and slides, journal assignment and first quiz attempt');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
