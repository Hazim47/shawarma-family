// UI smoke test against a running production build (next start).
// Needs a Chrome/Chromium binary and puppeteer-core (not a project dependency):
//   npm i -D puppeteer-core -w apps/web      (or install it elsewhere and set NODE_PATH)
// Env: BASE_URL (default http://localhost:3000), CHROME_PATH (default /usr/bin/google-chrome)
// Checks: language and direction, light/dark theme, no horizontal overflow on desktop and mobile,
// persistence after reload, and page errors. It does NOT check API-backed data (the API must be
// running for that, and it is not covered here).
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';
const PAGES = ['/', '/menu', '/cart', '/offers', '/track', '/admin/login'];
const COMBOS = [
  { lang: 'ar', theme: 'light' }, { lang: 'en', theme: 'light' },
  { lang: 'ar', theme: 'dark' }, { lang: 'en', theme: 'dark' },
];
const DEVICES = [{ name: 'desktop', width: 1280, height: 800 }, { name: 'mobile', width: 390, height: 844 }];
// Failures caused by the sandbox or by a missing API are environmental, not product bugs.
const ENVIRONMENTAL = [/ERR_TUNNEL_CONNECTION_FAILED/, /ERR_CONNECTION_REFUSED/];

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
const failures = [];
let checks = 0;
try {
  for (const dev of DEVICES) {
    for (const c of COMBOS) {
      const page = await browser.newPage();
      await page.setViewport({ width: dev.width, height: dev.height });
      await page.evaluateOnNewDocument((c) => {
        if (!sessionStorage.getItem('seeded')) {
          localStorage.setItem('sf_lang', c.lang);
          localStorage.setItem('sf_theme', c.theme);
          sessionStorage.setItem('seeded', '1');
        }
      }, c);
      let errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error' && !ENVIRONMENTAL.some((re) => re.test(m.text()))) errors.push(m.text());
      });
      for (const path of PAGES) {
        errors = [];
        await page.goto(BASE + path, { waitUntil: 'networkidle0', timeout: 30000 }).catch((e) => failures.push(`${path} navigation: ${e.message}`));
        await new Promise((r) => setTimeout(r, 400));
        const info = await page.evaluate(() => ({
          dir: document.documentElement.dir,
          dark: document.documentElement.classList.contains('dark'),
          overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        }));
        const tag = `${dev.name} ${c.lang} ${c.theme} ${path}`;
        checks += 4;
        if (info.dir !== (c.lang === 'ar' ? 'rtl' : 'ltr')) failures.push(`${tag}: dir=${info.dir}`);
        if (info.dark !== (c.theme === 'dark')) failures.push(`${tag}: dark=${info.dark}`);
        if (info.overflowX > 0) failures.push(`${tag}: horizontal overflow ${info.overflowX}px`);
        if (errors.length) failures.push(`${tag}: ${errors.slice(0, 2).join(' | ')}`);
      }
      await page.close();
    }
  }
} finally {
  await browser.close();
}
console.log(`checks=${checks} failures=${failures.length}`);
for (const f of failures) console.log('FAIL', f);
process.exit(failures.length ? 1 : 0);
