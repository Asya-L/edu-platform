// Render public material only. Old board images retain their original URLs.
const {chromium} = require('playwright');
const {mkdir} = require('node:fs/promises');
const {resolve} = require('node:path');
const {pathToFileURL} = require('node:url');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport:{width:1280, height:720}, reducedMotion:'reduce'});
    await page.route(/\/(auth|supabase|config)\.js/, r => r.fulfill({
      contentType:'text/javascript', body:'document.documentElement.classList.remove("auth-wait")'
    }));
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    for (let n=1; n<=5; n++) {
      const dir = resolve(__dirname, '../assets/slides/infstart'+n+'-lab');
      await mkdir(dir,{recursive:true});
      await page.goto(pathToFileURL(resolve(__dirname,'../sinfstart'+n+'.html')).href);
      await page.evaluate(() => document.body.classList.add('board'));
      const slides = page.locator('.slide');
      assert.equal(await slides.count(),13);
      for (let i=0; i<13; i++) {
        const slide = slides.nth(i);
        await slide.waitFor({state:'visible'});
        const overflow = await slide.evaluate(s =>
          [...s.querySelectorAll('.work,.model,.tasks,.manual,.python,.intro,textarea')]
            .filter(e=>e.clientHeight && (e.scrollHeight>e.clientHeight+2 || e.scrollWidth>e.clientWidth+2))
            .map(e=>e.className||e.tagName));
        assert.deepEqual(overflow,[],n+'/'+(i+1)+' overflow '+overflow);
        await slide.screenshot({path:dir+'/'+String(i+1).padStart(2,'0')+'.jpg',type:'jpeg',quality:90});
        await page.keyboard.press('ArrowRight');
      }
      console.log('Rendered '+dir);
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
