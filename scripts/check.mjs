import { chromium } from 'playwright';

async function main() {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', msg => {
    const type = msg.type();
    if (type === 'error' || type === 'warning') {
      errors.push(`[${type}] ${msg.text()}`);
    }
  });
  page.on('pageerror', err => errors.push('[pageerror] ' + err.message));
  await page.goto('http://localhost:4173/');
  await page.waitForTimeout(3000);
  const screenshot = await page.screenshot({ path: '/tmp/opencode/title_test.png' });
  if (errors.length) {
    console.log('ERRORS/WARNINGS:');
    for (const e of errors) console.log(e);
  } else {
    console.log('No console errors detected.');
  }
  await browser.close();
}
main().catch(e => { console.error(e); process.exit(1); });
