// Invoked by build_lesson_pack.py. No server, working database or network is needed.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {connect} = require('./connect_lesson_pack');
const root = path.resolve(__dirname, '..');

function encrypt(bytes, key) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  return Buffer.concat([iv, cipher.update(bytes), cipher.final(), cipher.getAuthTag()]);
}

async function render(page, site, privateDir, pack, key) {
  const {id, ws, slide, count} = pack;
  const folder = path.join(site, 'assets/slides', id);
  fs.mkdirSync(folder, {recursive:true});
  await page.emulateMedia({media:'screen'});
  await page.goto('https://lesson.local/' + slide + '.html');
  await page.waitForSelector('.slide.on');
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({content:'#ui{display:none!important}'});
  if (await page.locator('.slide').count() !== count) throw Error(id + ' — число слайдов не совпадает');
  for (let i = 1; i <= count; i++) {
    const overflow = await page.evaluate(async n => {
      document.querySelectorAll('.slide').forEach((el,k) => el.classList.toggle('on', k === n - 1));
      const current = document.querySelector('.slide.on');
      await Promise.all([...current.querySelectorAll('img')].map(img => img.decode()));
      const content = current.querySelector('.slide-body');
      const footer = current.querySelector('.foot');
      return content.getBoundingClientRect().bottom > footer.getBoundingClientRect().top + 2 ||
        content.scrollWidth > content.clientWidth + 2 || current.scrollWidth > current.clientWidth + 2;
    }, i);
    if (overflow) throw Error(id + ' — содержимое не помещается на слайде ' + i);
    await page.locator('.slide.on').screenshot({
      path:path.join(folder, String(i).padStart(2,'0') + '.jpg'), type:'jpeg', quality:94
    });
  }
  await page.emulateMedia({media:'print'});
  for (const role of ['student','teacher']) {
    const name = ws + '-' + role;
    await page.setContent(fs.readFileSync(path.join(privateDir, name + '.print.html'), 'utf8'));
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(img => img.decode()));
    });
    const pdf = await page.pdf({format:'A4', printBackground:true, preferCSSPageSize:true});
    if (role === 'teacher') {
      fs.writeFileSync(path.join(privateDir, name + '.pdf'), pdf);
      fs.writeFileSync(path.join(site, 't/files', name + '.pdf.bin'), encrypt(pdf,key));
    } else {
      fs.writeFileSync(path.join(site, 'files', name + '.pdf'), pdf);
    }
  }
  console.log(id + ' — слайдов ' + count + ', два печатных листа');
}

async function run(stage, keyPath) {
  if (!stage || !fs.existsSync(path.join(stage, 'private/quiz-rows.json'))) {
    throw Error('Запустите python3 scripts/build_lesson_pack.py --help');
  }
  const {chromium} = require('playwright');
  const {packs, protected: protectedPages} = JSON.parse(fs.readFileSync(0,'utf8'));
  const site = path.resolve(stage, 'site'), privateDir = path.resolve(stage, 'private');
  const key = keyPath ? Buffer.from(fs.readFileSync(keyPath,'utf8').trim(),'base64') : crypto.randomBytes(32);
  if (key.length !== 32) throw Error('Неверный формат ключа учителя');
  if (!keyPath) fs.writeFileSync(path.join(privateDir, 'preview-key.txt'), key.toString('base64'), {mode:0o600});
  const revision = crypto.randomBytes(8).toString('hex');
  connect(site, packs, !keyPath, revision);
  for (const dir of ['files','t/files','t/sources']) fs.mkdirSync(path.join(site, dir), {recursive:true});
  for (const [file, value] of Object.entries(protectedPages)) {
    if (!/^(?:sources\/)?(?:ws)?(?:a|g|ma|mg)?\d+$/.test(file)) throw Error('Неверное имя материала');
    fs.writeFileSync(path.join(site, 't', file + '.bin'), encrypt(Buffer.from(JSON.stringify(value)), key));
  }
  const browser = await chromium.launch(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {});
  try {
    const page = await browser.newPage({viewport:{width:1280,height:720}});
    page.setDefaultTimeout(10000);
    // Serve only the assets needed by a deck, never the source files or the key.
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'https://lesson.local') return route.abort();
      const name = url.pathname.substring(1);
      if (name === 'assets/auth.js') return route.fulfill({contentType:'application/javascript',
        body:'document.documentElement.classList.remove("auth-wait")'});
      if (name === 'config.js' || name === 'assets/vendor/supabase.js') return route.fulfill({body:''});
      if (packs.some(p => p.slide + '.html' === name)) return route.fulfill({path:path.join(site, name)});
      if (/^assets\/(?:[\w-]+\.(?:css|js)|fig\/[\w.-]+\.(?:png|svg|jpe?g|webp))$/.test(name) &&
          fs.existsSync(path.join(root,name))) return route.fulfill({path:path.join(root,name)});
      return route.abort();
    });
    for (const pack of packs) await render(page, site, privateDir, pack, key);
  } finally { await browser.close(); }
  require('./preview_lesson_pack').buildPreview(site, privateDir, packs, protectedPages);
  const files = fs.readdirSync(site, {recursive:true}).filter(file => fs.statSync(path.join(site,file)).isFile());
  fs.writeFileSync(path.join(privateDir, 'release-files.txt'), files.sort().join('\n') + '\n');
}

run(process.argv[2], process.argv[3]).catch(error => { console.error(error.message); process.exitCode = 1; });
