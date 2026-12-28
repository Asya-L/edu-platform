// Exercise the shared worksheet and quiz pages with synthetic accounts only.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const mock = require('./mock.js');
const {createCipheriv, randomBytes} = require('node:crypto');
const site = process.env.SITE;

async function submitDuringAutosave(page) {
  await page.goto(site + 'wsa18.html');
  await page.waitForSelector('#wsSend');
  // Hold the first save until the pupil has edited the answer and clicked Submit.
  await page.evaluate(() => {
    const sb = window.KABINET.sb;
    const rpc = sb.rpc.bind(sb);
    window.saves = [];
    sb.rpc = async (name, args) => {
      if (name === 'edu_ws_save') {
        window.saves.push(args);
        if (window.saves.length === 1) await new Promise(resolve => { window.releaseSave = resolve; });
      }
      return rpc(name, args);
    };
    document.querySelectorAll('.wsf').forEach(field => {
      field.value = 'Первый ответ';
      field.dispatchEvent(new Event('input'));
    });
  });
  await page.waitForFunction(() => window.releaseSave !== undefined);
  await page.locator('.wsf').first().fill('Последняя правка');
  await page.click('#wsSend2');
  await page.evaluate(() => window.releaseSave());
  await page.waitForFunction(() => window.saves.length >= 2);
  assert.deepEqual(await page.evaluate(() => window.saves.map(s => s.p_submit)), [false, true],
    'A queued submission must not turn into a second draft save');
  await page.waitForFunction(() => document.getElementById('wsSt').textContent.includes('Лист сдан учителю'));
  const row = await page.evaluate(() => JSON.parse(localStorage.mockdb).edu_ws_answers.find(w => w.ws === 'wsa18'));
  assert.ok(row.submitted_at);
  assert.equal(row.answers['0'], 'Последняя правка');
  assert.equal(await page.textContent('#wsSt'), await page.textContent('#wsSt2'));
  await page.reload();
  await page.waitForFunction(() => document.querySelector('.wsf')?.value === 'Последняя правка');
  assert.match(await page.textContent('#wsSt'), /Лист сдан/);
  console.log('PASS: submission during autosave retains the latest answers and submission status');
}

async function retryWorksheet(page) {
  await page.goto(site + 'wsa3.html');
  await page.waitForSelector('#wsSend');
  assert.equal(await page.locator('.sheet .wsf, .sheet .wstf').count(), 20);
  await page.evaluate(() => {
    const sb = window.KABINET.sb;
    const rpc = sb.rpc.bind(sb);
    sb.rpc = (name, args) => name === 'edu_ws_save' ? Promise.reject(new Error('offline')) : rpc(name, args);
  });
  await page.locator('input.wsf').first().fill('0,25');
  await page.locator('.wstf').first().getByText('В').click();
  await page.locator('textarea.wsf').first().fill('Разбор');
  await page.click('#wsSend');
  assert.match(await page.textContent('#wsSt'), /Заполнено 3 из 20/);
  await page.click('#wsSend2');
  await page.waitForSelector('#wsSt.err');
  assert.match(await page.textContent('#wsSt'), /Лист не сдан/);
  assert.equal(await page.isEnabled('#wsSend'), true);
  await page.reload();
  await page.waitForFunction(() => document.getElementById('wsSt')?.textContent.includes('Сохранено'));
  assert.equal(await page.locator('input.wsf').first().inputValue(), '0,25');
  assert.equal(await page.locator('.wstf button.on').textContent(), 'В');
  assert.equal(await page.locator('textarea.wsf').first().inputValue(), 'Разбор');
  const persisted = () => page.evaluate(() => JSON.parse(localStorage.mockdb).edu_ws_answers.find(w => w.ws === 'wsa3'));
  const draft = await persisted();
  assert.equal(draft.submitted_at, null);
  assert.deepEqual(draft.answers, {0: '0,25', 5: 'В', 16: 'Разбор'});
  await page.click('#wsSend');
  await page.click('#wsSend');
  await page.waitForSelector('#wsSt.ok');
  assert.ok((await persisted()).submitted_at);
  console.log('PASS: offline error, recovery, partial confirmation and the original field positions');
}

async function draftOwnership(page) {
  // Fail the first read. Neither an unowned old draft nor a different user's
  // draft may be automatically sent in place of unread server answers.
  await page.evaluate(() => {
    const now = new Date().toISOString();
    localStorage.setItem('ws.draft.wsa4.u3', JSON.stringify({a: {0: 'Другой ученик'}, t: now}));
    localStorage.setItem('ws.draft.wsa4', JSON.stringify({a: {0: 'Старый ответ'}, t: now}));
  });
  const init = await page.addInitScript(() => document.addEventListener('readystatechange', () => {
    if (document.readyState !== 'interactive') return;
    const client = window.KABINET.sb;
    const rpc = client.rpc.bind(client);
    let failed = false;
    client.rpc = (name, args) => {
      if (!failed && name === 'edu_ws_mine') {
        failed = true;
        return Promise.resolve({error: {message: 'mock read failure'}});
      }
      return rpc(name, args);
    };
  }));
  await page.goto(site + 'wsa4.html');
  await init.dispose();
  await page.getByRole('button', {name: 'Загрузить ещё раз'}).click();
  await page.waitForSelector('#wsSend');
  assert.equal(await page.locator('input.wsf').first().inputValue(), '');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.mockdb).edu_ws_answers.some(w => w.ws === 'wsa4')), false);
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', {name: 'Восстановить прежний черновик'}).click();
  await page.waitForFunction(() => document.getElementById('wsSt').textContent.includes('Сохранено'));
  const restored = await page.evaluate(() => JSON.parse(localStorage.mockdb).edu_ws_answers.find(w => w.ws === 'wsa4'));
  assert.equal(restored.answers['0'], 'Старый ответ');
  assert.equal(restored.submitted_at, null);
  assert.equal(await page.evaluate(() => localStorage.getItem('ws.draft.wsa4')), null);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('ws.draft.wsa4.u3')).a[0]), 'Другой ученик');
  console.log('PASS: retry after failed load, separate drafts per user and explicit recovery of older drafts');
}

async function quizAttempts(page) {
  await page.goto(site + 'quiz-a2b.html?hw=task1');
  await page.waitForSelector('#qzHw');
  await page.click('#qzGo');
  assert.match(await page.textContent('#qzMsg'), /Без ответа: 8/);
  await page.click('#qzGo');
  await page.waitForSelector('#qzScore');
  assert.match(await page.textContent('#qzScore'), /Засчитано как домашнее задание/);
  assert.equal(await page.locator('[data-q="1"] .qz-res .fr').count(), 1);
  assert.equal(await page.locator('[data-q="3"] .qz-res').textContent(),
    '✗ Неверно · правильный ответ: ' + await page.locator('input[name="q3"][value="a"] + span').textContent());
  await page.waitForSelector('#qzScore .qz-todo');
  await page.click('#qzAgain');
  await page.check('input[name="q1"][value="a"]');
  await page.click('#qzGo');
  await page.click('#qzGo');
  await page.waitForFunction(() => document.getElementById('qzHist').textContent.includes('Попыток: 2'));
  assert.match(await page.textContent('#qzScore'), /Это тренировочная попытка/);
  assert.match(await page.textContent('#qzScore'), /1 из 8/);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.mockdb).edu_quiz_results.map(
    r => [r.quiz, r.lesson_id, r.score])), [['quiz-a2b', 'task1', 0], ['quiz-a2b', 'task1', 1]]);
  await page.goto(site + 'kr-a1-1.html');
  await page.fill('input[name="q1"]', '123');
  await page.click('#qzGo');
  await page.click('#qzGo');
  await page.waitForSelector('#qzScore');
  assert.match(await page.textContent('#qzScore'), /1 из 10/);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.mockdb).edu_quiz_results.at(-1).quiz), 'kr-a1-1');
  console.log('PASS: quiz feedback, homework credit, repeat attempt, history and a 10-question exam');
}

async function teacherWorksheet(page, key) {
  // A synthetic encrypted pack uses the same marker as newly generated teacher sheets.
  const sheet = await page.evaluate(async () => {
    const source = await (await fetch('wsa3.html')).text();
    const doc = new DOMParser().parseFromString(source, 'text/html');
    const sheet = doc.querySelector('.sheet');
    sheet.querySelector('td.box').innerHTML = '<span class="teacher ans">В</span>';
    return sheet.outerHTML;
  });
  const html = '<main><div id="wsBar" hidden data-worksheet="wsa3"></div>' + sheet + '</main>';
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([iv, cipher.update(JSON.stringify({title: 'Тестовый лист', html})), cipher.final(), cipher.getAuthTag()]);
  await page.route('**/t/wsa3.bin?*', route => route.fulfill({body}));
  await page.evaluate(() => {
    sessionStorage.mockSessionTab = JSON.stringify({user: {id: 'u1', email: 'teacher@test.local'}});
    localStorage.setItem('ws.student', 's1');
  });
  await page.goto(site + 't.html#wsa3');
  await page.waitForSelector('#wsWho');
  assert.equal(await page.inputValue('#wsWho'), 's1');
  assert.equal(await page.locator('.sheet input.wsf').first().inputValue(), '0,25');
  assert.equal(await page.locator('.sheet textarea.wsf').first().isEditable(), false);
  assert.equal(await page.locator('.wstf button.on').isDisabled(), true);
  assert.equal(await page.textContent('.wsmark.y'), 'верно');
  assert.match(await page.textContent('#wsInfo'), /Заполнено 3 из 20.*сдан/);
  await page.waitForFunction(() => JSON.parse(localStorage.mockdb).edu_ws_answers.find(w => w.ws === 'wsa3').seen_at);
  await page.evaluate(() => { sessionStorage.asStudent = '1'; });
  await page.goto(site + 'wsa3.html');
  await page.waitForSelector('#wsBar');
  assert.match(await page.textContent('#wsBar'), /ответы учителя не сохраняются/);
  assert.equal(await page.locator('#wsSend').count(), 0);
  console.log('PASS: teacher opens a submitted worksheet read-only and can preview the pupil view');
}

(async () => {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    await context.route(/googleapis|gstatic/, route => route.abort());
    const key = randomBytes(32);
    const keys = {'quiz-a2b': ['a','0','a','0','0','a','0','0'], 'kr-a1-1': ['123', ...Array(9).fill('0')]};
    await context.addInitScript(mock(key.toString('base64'), keys, {}));
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(site + 'help.html');
    await page.evaluate(() => {
      localStorage.mockSession = JSON.stringify({user: {id: 'u2', email: 'kid@test.local'}});
      localStorage.mockdb = JSON.stringify({
        edu_profiles: [{user_id: 'u1', role: 'teacher', email: 'teacher@test.local'}, {user_id: 'u2', role: 'student', email: 'kid@test.local'}],
        edu_students: [{id: 's1', user_id: 'u2', name: 'Тестовый ученик'}],
        edu_lessons: [{id: 'task1', student_id: 's1', quiz: 'quiz-a2b', homework: 'Тетрадь', hw_sent_at: new Date().toISOString()}],
        edu_progress: []
      });
    });
    await submitDuringAutosave(page);
    await retryWorksheet(page);
    await draftOwnership(page);
    await quizAttempts(page);
    await teacherWorksheet(page, key);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
