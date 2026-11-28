// Browser tests for the UI, run in Firefox with Playwright.
// These cover what the Node logic tests cannot: form visibility, saving the
// frequency, and the layout of the routine rows.
//
// CI installs Playwright and Firefox with --no-save, so the app itself
// still has no dependencies.
//
// Usage: node scripts/browser-tests.js

const path = require('path');
const { firefox } = require('playwright');

const root = path.resolve(__dirname, '..');
const pageUrl = (file) => 'file://' + path.join(root, file);

const results = [];
function record(name, ok, detail) {
  results.push({ name, ok: !!ok, detail: detail || '' });
}

async function newPage(browser) {
  const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(pageUrl('index.html'));
  return { context, page, errors };
}

async function openNewRoutine(page) {
  // Routines is a toggle, so only click it when the routines view is not open.
  if (!(await page.isVisible('#view-items'))) {
    await page.click('#tab-items');
  }
  await page.click('#btn-new');
}

async function saveRoutine(page, name, type, configure) {
  await openNewRoutine(page);
  await page.fill('#f-name', name);
  await page.selectOption('#f-type', type);
  if (configure) await configure(page);
  await page.click('#item-form button[type="submit"]');
}

async function main() {
  const browser = await firefox.launch();
  try {
    // 1. The logic test page must pass in a real browser too.
    {
      const { context, page } = await newPage(browser);
      await page.goto(pageUrl('tests.html'));
      const summary = await page.textContent('#summary');
      record('tests.html passes in the browser', summary.startsWith('All '), summary);
      await context.close();
    }

    // 2. Form: only the fields for the chosen frequency are visible.
    {
      const { context, page, errors } = await newPage(browser);
      await openNewRoutine(page);

      const daily = {
        weekly: await page.isVisible('#f-weekly'),
        interval: await page.isVisible('#f-interval-wrap'),
        start: await page.isVisible('#f-start-wrap'),
      };
      record('daily: no extra fields visible',
        !daily.weekly && !daily.interval && !daily.start, JSON.stringify(daily));

      await page.selectOption('#f-type', 'weekly');
      const weekly = {
        weekly: await page.isVisible('#f-weekly'),
        interval: await page.isVisible('#f-interval-wrap'),
      };
      record('weekly: only the weekday chips visible',
        weekly.weekly && !weekly.interval, JSON.stringify(weekly));

      await page.selectOption('#f-type', 'interval');
      const interval = {
        weekly: await page.isVisible('#f-weekly'),
        interval: await page.isVisible('#f-interval-wrap'),
        start: await page.isVisible('#f-start-wrap'),
      };
      record('interval: only the N days and start date visible',
        !interval.weekly && interval.interval && interval.start, JSON.stringify(interval));

      record('no page errors while using the form', errors.length === 0, errors.join('; '));
      await context.close();
    }

    // 3. Saving the frequency: the list shows what was chosen.
    {
      const { context, page, errors } = await newPage(browser);
      await saveRoutine(page, 'Weekly routine', 'weekly', async (p) => {
        await p.click('#f-weekdays label:has-text("Mon") input');
        await p.click('#f-weekdays label:has-text("Wed") input');
      });
      await saveRoutine(page, 'Every three', 'interval', async (p) => {
        await p.fill('#f-every', '3');
      });
      const meta = await page.$$eval('#items-list .item', (items) =>
        items.map((li) => ({
          name: li.querySelector('.item-name').textContent,
          frequency: li.querySelector('.item-meta').textContent,
        })));
      const weekly = meta.find((m) => m.name === 'Weekly routine');
      const every = meta.find((m) => m.name === 'Every three');
      record('weekly frequency is saved and shown', weekly && weekly.frequency === 'Mon, Wed',
        JSON.stringify(weekly));
      record('interval frequency is saved and shown', every && every.frequency === 'Every 3 days',
        JSON.stringify(every));
      record('no page errors while saving', errors.length === 0, errors.join('; '));
      await context.close();
    }

    // 4. Layout: the mark buttons sit on the same row as the routine name.
    {
      const { context, page } = await newPage(browser);
      await saveRoutine(page, 'Layout check', 'daily');
      // Routines is a toggle: press it again to return to the Days view.
      if (await page.isVisible('#view-items')) {
        await page.click('#tab-items');
      }
      const row = await page.$eval('#today-list .item', (li) => {
        const name = li.querySelector('.item-name').getBoundingClientRect();
        const mark = li.querySelector('.mark').getBoundingClientRect();
        return { nameTop: name.top, markTop: mark.top, markRight: mark.right, width: li.clientWidth };
      });
      const sameRow = Math.abs(row.nameTop - row.markTop) < 24;
      record('marks are on the same row as the routine name', sameRow, JSON.stringify(row));
      record('marks fit inside the 360px layout', row.markRight <= 360 - 16 + 1, JSON.stringify(row));
      await context.close();
    }
  } finally {
    await browser.close();
  }

  const failed = results.filter((r) => !r.ok);
  for (const r of results) {
    console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : '  ' + r.detail}`);
  }
  console.log('');
  console.log(failed.length === 0
    ? `All ${results.length} browser tests passed.`
    : `${failed.length} of ${results.length} browser tests FAILED.`);
  process.exit(failed.length === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
