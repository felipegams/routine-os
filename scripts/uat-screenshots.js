// UAT screenshots for the responsive layouts (issue #8, task T5).
// Opens the app in Firefox through Playwright, seeds three routines through the
// UI in a fresh profile, and writes full-page PNGs at 360, 768 and 1280px wide.
// For each shot it prints scrollWidth and clientWidth.
//
// Not run in CI. The app itself still has no dependencies.
//
// Usage: node scripts/uat-screenshots.js [outDir]
// Default outDir: os.tmpdir() joined with routine-os-uat

const fs = require('fs');
const os = require('os');
const path = require('path');
const { firefox } = require('playwright');

const root = path.resolve(__dirname, '..');
const pageUrl = (file) => 'file://' + path.join(root, file);

const outDir = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'routine-os-uat'));
const widths = [360, 768, 1280];
const height = 800;

// Same steps as the browser tests: open the form from Routines, fill it, save.
async function saveRoutine(page, name, type, configure) {
  if (!(await page.isVisible('#view-items'))) {
    await page.click('#tab-items');
  }
  await page.click('#btn-new');
  await page.fill('#f-name', name);
  await page.selectOption('#f-type', type);
  if (configure) await configure(page);
  await page.click('#item-form button[type="submit"]');
  // Routines is a toggle: press it again to return to the Days view.
  if (await page.isVisible('#view-items')) {
    await page.click('#tab-items');
  }
}

async function snap(page, file) {
  await page.screenshot({ path: path.join(outDir, file), fullPage: true });
  const size = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  console.log(`${file} scrollWidth=${size.scrollWidth} clientWidth=${size.clientWidth}`);
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await firefox.launch();
  try {
    // A new context has empty localStorage, so every run starts from a fresh profile.
    const context = await browser.newContext({ viewport: { width: widths[0], height } });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await page.goto(pageUrl('index.html'));

    // Fix the theme to Light so the shots do not depend on the OS colour scheme.
    await page.click('#theme-btn');
    await page.click('input[name="theme"][value="light"]');

    await saveRoutine(page, 'Daily stretch', 'daily');
    await saveRoutine(page, 'Weekday review', 'weekly', async (p) => {
      await p.click('#f-weekdays label:has-text("Mon") input');
      await p.click('#f-weekdays label:has-text("Wed") input');
    });
    await saveRoutine(page, 'Every three days', 'interval', async (p) => {
      await p.fill('#f-every', '3');
    });

    for (const width of widths) {
      await page.setViewportSize({ width, height });
      // Reload so each width starts on the Days view. Stored routines and theme remain.
      await page.goto(pageUrl('index.html'));

      await snap(page, `days-${width}.png`);

      await page.click('#theme-btn');
      await snap(page, `days-theme-panel-${width}.png`);
      await page.keyboard.press('Escape');

      await page.click('#tab-items');
      await snap(page, `routines-${width}.png`);

      await page.click('#btn-new');
      await snap(page, `form-${width}.png`);
    }

    await context.close();
    for (const msg of pageErrors) {
      console.log('page error (not a failure): ' + msg);
    }
  } finally {
    await browser.close();
  }
}

main().then(
  () => {
    console.log('Screenshots written to ' + outDir);
    process.exit(0);
  },
  (err) => {
    console.error('UAT screenshots failed: ' + (err && err.message ? err.message : err));
    process.exit(1);
  }
);
