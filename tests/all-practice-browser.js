// Optional full pass over the public maths pages. Synthetic keys test the client
// and question numbering, not the mathematical correctness of the answer bank.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const mock = require('./mock.js');
const root = path.resolve(__dirname, '..');
const site = process.env.SITE;
const names = fs.readdirSync(root).filter(name => /^(?:ws(?!inf)|quiz-(?!inf)|kr-).*\.html$/.test(name));
const count = names.length;
const stats = {worksheets: 0, quizzes: 0, fields: 0, questions: 0};
const failures = [];

function mockQuiz(source) {
  const pattern = /class="qz-q" data-q="\d+">([\s\S]*?)(?=<div class="qz-q"|<div class="qz-bar")/g;
  return Array.from(source.matchAll(pattern), match => match[1].includes('type="radio"') ? 'a' : '50');
}

async function checkWorksheet(page, id, source) {
  const expected = (source.match(/class="(?:blank|box|lines)"/g) || []).length;
  await page.waitForSelector('#wsSend');
  await page.evaluate(() => {
    for (const input of document.querySelectorAll('.sheet .wsf')) input.value = 'Тест';
    for (const choice of document.querySelectorAll('.sheet .wstf')) choice.firstElementChild.click();
    document.getElementById('wsSend').click();
  });
  await page.waitForFunction(() => document.getElementById('wsSt').textContent.includes('Лист сдан учителю'));
  const result = await page.evaluate(() => JSON.parse(localStorage.mockdb).edu_ws_answers[0]);
  assert.equal(result.ws, id);
  assert.ok(result.submitted_at);
  assert.equal(Object.keys(result.answers).length, expected);
  stats.worksheets++;
  stats.fields += expected;
}

async function checkQuiz(page, id, keys) {
  await page.waitForFunction(() => document.getElementById('qzGo')?.disabled === false);
  await page.evaluate(() => {
    for (const input of document.querySelectorAll('#qzForm input[type="text"]')) input.value = '50';
    for (const input of document.querySelectorAll('#qzForm input[value="a"]')) input.checked = true;
    document.getElementById('qzGo').click();
  });
  await page.waitForSelector('#qzScore');
  const result = await page.evaluate(() => JSON.parse(localStorage.mockdb).edu_quiz_results[0]);
  assert.equal(result.quiz, id);
  assert.ok(result.total);
  assert.equal(result.score, keys.length);
  assert.equal(result.total, keys.length);
  await page.evaluate(() => {
    document.getElementById('qzAgain').click();
    // An empty attempt has a separate confirmation step.
    document.getElementById('qzGo').click();
    document.getElementById('qzGo').click();
  });
  await page.waitForSelector('#qzScore');
  assert.equal(await page.locator('#qzForm .qz-q.bad .qz-res:not([hidden])').count(), keys.length);
  stats.quizzes++;
  stats.questions += keys.length;
}

async function worker(browser) {
  const context = await browser.newContext();
  await context.route('**/*', route => route.request().url().startsWith(site) ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => failures.push([page.url(), error.message]));
  while (names.length && failures.length < 6) {
    const name = names.pop();
    const id = name.slice(0, -5);
    const source = fs.readFileSync(path.join(root, name), 'utf8');
    const keys = mockQuiz(source);
    const stub = await page.addInitScript(mock('unused', {[id]: keys}, {}) + `;
      localStorage.mockSession = JSON.stringify({user: {id: 'u2', email: 'kid@test.local'}});
      localStorage.mockdb = JSON.stringify({
        edu_profiles: [{user_id: 'u2', role: 'student'}],
        edu_students: [{id: 'pupil', user_id: 'u2'}], edu_lessons: [], edu_progress: []
      });
    `);
    try {
      await page.goto(site + name, {waitUntil: 'domcontentloaded'});
      if (id.startsWith('ws')) await checkWorksheet(page, id, source);
      else await checkQuiz(page, id, keys);
    } catch (error) {
      failures.push([id, error.message]);
    } finally {
      await stub.dispose();
    }
  }
  await context.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    await Promise.all(Array.from({length: 3}, () => worker(browser)));
    assert.deepEqual(failures, []);
    assert.ok(stats.worksheets && stats.quizzes);
    assert.equal(stats.worksheets + stats.quizzes, count);
    console.log('PASS all maths practice pages', stats);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
