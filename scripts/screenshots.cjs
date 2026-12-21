// Regenerates docs/screenshots from the demo. Run `npm run build && npm run preview` first,
// then: node scripts/screenshots.cjs (needs Playwright + Chromium).
const { chromium } = require('playwright');
const path = require('node:path');
const out = path.join(__dirname, '../docs/screenshots');
const tmp = require('node:fs').mkdtempSync(path.join(require('node:os').tmpdir(), 'po-shots-'));
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  const page = await ctx.newPage();
  await page.goto('http://localhost:4173/?demo=1');
  await page.waitForSelector('text=Daily stand-up');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${tmp}/p1.png` });
  // scroll to show lunch + personal slot
  await page.evaluate(() => {
    const el = [...document.querySelectorAll('.timeline li')].find((li) =>
      li.textContent.includes('Lunch'),
    );
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 140);
  });
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${tmp}/p2.png` });
  // booking
  await page.locator('li.row button:has-text("Book")').first().click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${tmp}/p3.png` });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  // AI compare
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.click('.fab');
  await page.fill(
    'input.title',
    'need to check the roadmap slides with design before the stakeholder sync tomorrow',
  );
  await page.click('button:has-text("simulated AI review")');
  await page.waitForSelector('.compare');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${tmp}/p4.png` });
  await page.keyboard.press('Escape');
  // French
  await page.goto('http://localhost:4173/?demo=1#/settings');
  await page.waitForTimeout(300);
  await page.click('text=Français');
  await page.goto('http://localhost:4173/?demo=1#/today');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${tmp}/p5.png` });
  await page.goto('http://localhost:4173/?demo=1#/settings');
  await page.waitForTimeout(300);
  await page.click('text=English');

  // Composite hero
  const fs = require('fs');
  const img = (n) =>
    `data:image/png;base64,${fs.readFileSync(`${tmp}/${n}.png`).toString('base64')}`;
  const hero = await (
    await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })
  ).newPage();
  const shots = [
    ['p1', 'Your day at a glance'],
    ['p3', 'Tap a task, pick a free slot'],
    ['p2', 'Protected time, coded personal slots'],
    ['p4', 'AI suggests, you decide'],
  ];
  await hero.setContent(`<body style="margin:0;background:linear-gradient(135deg,#1f3a5f,#2f5b8f);font-family:system-ui,sans-serif;height:900px;display:flex;gap:28px;align-items:center;justify-content:center">
    ${shots
      .map(
        ([n, cap]) => `<figure style="margin:0;display:grid;gap:14px;justify-items:center">
      <img src="${img(n)}" style="width:350px;border-radius:28px;box-shadow:0 20px 50px rgba(0,0,0,.35);border:6px solid #0f1c2e"/>
      <figcaption style="color:#fff;font-weight:600;font-size:20px">${cap}</figcaption></figure>`,
      )
      .join('')}
  </body>`);
  await hero.waitForTimeout(300);
  await hero.screenshot({ path: `${out}/hero.png` });
  for (const [n, name] of [
    ['p1', 'today'],
    ['p3', 'book-slot'],
    ['p2', 'protected-and-coded'],
    ['p4', 'ai-side-by-side'],
    ['p5', 'today-fr'],
  ]) {
    fs.copyFileSync(`${tmp}/${n}.png`, `${out}/${name}.png`);
  }
  await browser.close();
})();
