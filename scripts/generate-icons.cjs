// Renders public/favicon.svg into the PNG icons the PWA manifest needs.
// Run once after changing the logo: node scripts/generate-icons.cjs (needs Playwright + Chromium).
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const svg = fs.readFileSync(path.join(__dirname, '../public/favicon.svg'), 'utf8');
const out = (name) => path.join(__dirname, '../public', name);

const targets = [
  { file: 'pwa-192.png', size: 192, pad: 0 },
  { file: 'pwa-512.png', size: 512, pad: 0 },
  { file: 'apple-touch-icon.png', size: 180, pad: 0 },
  // Maskable icons need a safe zone: draw the logo at 80% on a full-bleed background.
  { file: 'pwa-maskable-512.png', size: 512, pad: 0.1 },
];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const t of targets) {
    const inner = Math.round(t.size * (1 - 2 * t.pad));
    await page.setViewportSize({ width: t.size, height: t.size });
    await page.setContent(
      `<body style="margin:0;background:#1f3a5f;display:grid;place-items:center;height:${t.size}px">
         <div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div>
       </body>`,
    );
    await page.screenshot({ path: out(t.file), omitBackground: false });
  }
  await browser.close();
})();
