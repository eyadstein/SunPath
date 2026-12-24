// Runs the browser-based HTML unit tests against a local SunPath server.
// Usage: node tests/run-html-tests.cjs  (server expected at http://localhost:8000)
const { chromium } = require('playwright');
const fs = require('fs');

const APP = process.env.SUNPATH_URL || 'http://localhost:8000';
const tests = ['investor', 'electricity', 'panels', 'solar', 'sun', 'weather', 'visuals', 'calendar', 'living', 'geography', 'performance', 'extra'];

function chromiumExecutable() {
  const env = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  if (env && fs.existsSync(env)) return env;
  const brave = 'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe';
  return process.platform === 'win32' && fs.existsSync(brave) ? brave : undefined;
}

(async () => {
  const browser = await chromium.launch({
    executablePath: chromiumExecutable(),
    headless: true,
    args: ['--enable-gpu', '--ignore-gpu-blocklist'],
  });
  let failed = 0;
  for (const name of tests) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      await page.goto(`${APP}/tests/${name}.test.html`, { waitUntil: 'load', timeout: 60000 });
      await page.waitForFunction(() => /ALL PASS|FAILED/.test(document.getElementById('out')?.textContent || ''), null, { timeout: 60000 });
      const text = await page.locator('#out').textContent();
      const pass = (text.match(/^PASS /gm) || []).length;
      const fail = (text.match(/^FAIL /gm) || []).length;
      const ok = fail === 0 && text.includes('ALL PASS') && errors.length === 0;
      console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${pass} pass, ${fail} fail${errors.length ? `, page errors: ${errors.join('; ')}` : ''}`);
      if (!ok) { failed++; if (text) console.log(text); }
    } catch (error) {
      failed++;
      console.log(`FAIL ${name}: ${error.message}`);
    }
    await page.close();
  }
  await browser.close();
  console.log(failed ? `${failed} HTML test file(s) failed` : 'All HTML test files passed');
  process.exit(failed ? 1 : 0);
})();
