// Browser tests for the UI, run in Firefox with Playwright.
// These cover what the Node logic tests cannot: form visibility, saving the
// frequency, and the layout of the routine rows.
//
// CI installs Playwright and Firefox with --no-save, so the app itself
// still has no dependencies.
//
// Usage: node scripts/browser-tests.js

const fs = require('fs');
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

// WCAG 2.x contrast ratio. Colours are [r, g, b] with channels from 0 to 255.
function relativeLuminance(rgb) {
  const lin = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
}

function contrastRatio(fg, bg) {
  const a = relativeLuminance(fg);
  const b = relativeLuminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

// Reads the text colour of a selector and the background it sits on.
// A transparent background is skipped, so the first opaque ancestor counts.
async function readColours(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const alphaOf = (css) => {
      const m = css.match(/rgba?\(([^)]+)\)/);
      if (!m) return 0;
      const parts = m[1].split(',');
      return parts.length > 3 ? parseFloat(parts[3]) : 1;
    };
    let bg = null;
    for (let node = el; node && !bg; node = node.parentElement) {
      const css = getComputedStyle(node).backgroundColor;
      if (alphaOf(css) > 0) bg = css;
    }
    return { fg: getComputedStyle(el).color, bg };
  }, selector);
}

// Turns "rgb(r, g, b)" or "rgba(r, g, b, a)" from getComputedStyle into [r, g, b].
function toRgb(css) {
  const m = css.match(/rgba?\(([^)]+)\)/);
  if (!m) throw new Error('not a colour: ' + css);
  return m[1].split(',').slice(0, 3).map((p) => parseFloat(p));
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
        await p.click('#f-weekdays input[value="1"]');
        await p.click('#f-weekdays input[value="3"]');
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
      record('weekly frequency is saved and shown', weekly && weekly.frequency === 'Seg, Qua',
        JSON.stringify(weekly));
      record('interval frequency is saved and shown', every && every.frequency === 'A cada 3 dias',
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

    // 5. Contrast: the text pairs meet WCAG AA (4.5:1) in Light, Dark, Solarized Light and Solarized Dark.
    for (const c of [
      { label: 'Light', scheme: 'light', attr: null },
      { label: 'Dark', scheme: 'dark', attr: null },
      { label: 'Solarized Light', scheme: 'light', attr: 'solarized-light' },
      { label: 'Solarized Dark', scheme: 'dark', attr: 'solarized-dark' },
    ]) {
      const { label } = c;
      const context = await browser.newContext({ viewport: { width: 360, height: 800 }, colorScheme: c.scheme });
      const page = await context.newPage();
      await page.goto(pageUrl('index.html'));
      if (c.attr) {
        await page.evaluate((attr) => document.documentElement.setAttribute('data-theme', attr), c.attr);
      }
      await saveRoutine(page, 'Contrast check', 'daily');
      // Routines is a toggle: press it again to return to the Days view.
      if (await page.isVisible('#view-items')) {
        await page.click('#tab-items');
      }
      // A fresh profile has no routine in a pressed state, so set aria-pressed on the marks directly.
      await page.evaluate(() => {
        for (const status of ['done', 'not_done', 'skipped']) {
          const mark = document.querySelector('#today-list .mark-' + status);
          if (mark) mark.setAttribute('aria-pressed', 'true');
        }
      });

      const pairs = [
        { name: 'body text', selector: 'body' },
        { name: 'done mark', selector: '#today-list .mark-done[aria-pressed="true"]' },
        { name: 'not done mark', selector: '#today-list .mark-not_done[aria-pressed="true"]' },
        { name: 'skipped mark', selector: '#today-list .mark-skipped[aria-pressed="true"]' },
        { name: 'selected day chip', selector: '.day-chip[aria-pressed="true"]' },
        { name: 'muted text', selector: '#items-list .item-meta' },
      ];
      for (const pair of pairs) {
        const colours = await readColours(page, pair.selector);
        if (!colours || !colours.bg) {
          record(`${label}: ${pair.name} is on the page`, false, pair.selector + ' not found');
          continue;
        }
        const ratio = contrastRatio(toRgb(colours.fg), toRgb(colours.bg));
        record(`${label}: ${pair.name} ${ratio.toFixed(2)}:1 (needs 4.5:1)`, ratio >= 4.5,
          `fg ${colours.fg} on bg ${colours.bg}`);
      }
      await context.close();
    }

    // 6. Theme structure: System follows the OS, Light and Dark ignore it.
    {
      const LIGHT_BG = 'rgb(246, 247, 249)';
      const DARK_BG = 'rgb(18, 20, 23)';
      const cases = [
        { os: 'light', attr: null, expected: LIGHT_BG },
        { os: 'dark', attr: null, expected: DARK_BG },
        { os: 'light', attr: 'light', expected: LIGHT_BG },
        { os: 'dark', attr: 'light', expected: LIGHT_BG },
        { os: 'light', attr: 'dark', expected: DARK_BG },
        { os: 'dark', attr: 'dark', expected: DARK_BG },
        { os: 'light', attr: 'solarized-light', expected: 'rgb(238, 232, 213)' },
        { os: 'dark', attr: 'solarized-light', expected: 'rgb(238, 232, 213)' },
        { os: 'light', attr: 'solarized-dark', expected: 'rgb(0, 43, 54)' },
        { os: 'dark', attr: 'solarized-dark', expected: 'rgb(0, 43, 54)' },
      ];
      for (const c of cases) {
        const context = await browser.newContext({ viewport: { width: 360, height: 800 }, colorScheme: c.os });
        const page = await context.newPage();
        await page.goto(pageUrl('index.html'));
        await page.evaluate((attr) => {
          if (attr) document.documentElement.setAttribute('data-theme', attr);
          else document.documentElement.removeAttribute('data-theme');
        }, c.attr);
        const got = await page.evaluate(() => {
          const probe = document.createElement('div');
          probe.style.backgroundColor = getComputedStyle(document.documentElement).getPropertyValue('--bg');
          document.body.appendChild(probe);
          const token = getComputedStyle(probe).backgroundColor;
          probe.remove();
          return { token, body: getComputedStyle(document.body).backgroundColor };
        });
        const name = `theme: OS ${c.os}, ${c.attr ? 'data-theme=' + c.attr : 'no attribute'}`;
        record(`${name}: --bg is ${c.expected}`, got.token === c.expected, JSON.stringify(got));
        record(`${name}: body background is ${c.expected}`, got.body === c.expected, JSON.stringify(got));
        await context.close();
      }

      // The Dark tokens are written twice. Compare every property the System dark block sets.
      const css = fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8');
      const block = css.match(/:root:not\(\[data-theme\]\)\s*\{([^}]*)\}/);
      const props = block ? [...block[1].matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]) : [];
      record('theme: found the Dark tokens in the System block', props.length > 0, 'no properties parsed');
      const readTokens = async (attr) => {
        const context = await browser.newContext({ viewport: { width: 360, height: 800 }, colorScheme: 'dark' });
        const page = await context.newPage();
        await page.goto(pageUrl('index.html'));
        const values = await page.evaluate(({ attr, props }) => {
          if (attr) document.documentElement.setAttribute('data-theme', attr);
          else document.documentElement.removeAttribute('data-theme');
          const cs = getComputedStyle(document.documentElement);
          const out = {};
          for (const p of props) out[p] = cs.getPropertyValue(p).trim();
          return out;
        }, { attr, props });
        await context.close();
        return values;
      };
      const systemDark = await readTokens(null);
      const explicitDark = await readTokens('dark');
      const light = await readTokens('light');
      const same = props.length > 0 && props.every((p) => systemDark[p] && systemDark[p] === explicitDark[p]);
      record('theme: Dark tokens equal the System dark tokens', same,
        JSON.stringify({ systemDark, explicitDark }));
      record('theme: the Dark tokens differ from the Light tokens', props.some((p) => light[p] !== explicitDark[p]));
    }

    // 7. Theme module: the stored theme is applied at domcontentloaded, before first paint.
    {
      const cases = [
        { name: 'dark under an OS light scheme', os: 'light', stored: 'dark', expected: 'dark' },
        { name: 'light under an OS dark scheme', os: 'dark', stored: 'light', expected: 'light' },
        { name: 'no stored key leaves data-theme absent', os: 'dark', stored: null, expected: null },
      ];
      for (const c of cases) {
        const context = await browser.newContext({ viewport: { width: 360, height: 800 }, colorScheme: c.os });
        const page = await context.newPage();
        if (c.stored) {
          await page.addInitScript((v) => { window.localStorage.setItem('routine-os:theme', v); }, c.stored);
        }
        await page.goto(pageUrl('index.html'), { waitUntil: 'domcontentloaded' });
        const attr = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
        record('theme module: ' + c.name, attr === c.expected, 'got ' + attr);
        await context.close();
      }
    }

    // 8. Theme switch: header button, panel, footer.
    {
      const choices = [
        ['system', 'System', null],
        ['light', 'Light', 'light'],
        ['dark', 'Dark', 'dark'],
        ['solarized-light', 'Solarized Light', 'solarized-light'],
        ['solarized-dark', 'Solarized Dark', 'solarized-dark'],
      ];
      const { context, page, errors } = await newPage(browser);
      await saveRoutine(page, 'Theme seed', 'daily');
      const dataBefore = await page.evaluate(() => localStorage.getItem('routine-os:v1'));
      record('theme switch: seeded routine is stored', !!dataBefore);

      const box = await page.locator('#theme-btn').boundingBox();
      record('theme switch: button is at least 44x44', box && box.width >= 44 && box.height >= 44, JSON.stringify(box));
      const noScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
      record('theme switch: no horizontal scroll, panel closed', await noScroll());
      await page.click('#theme-btn');
      record('theme switch: button opens the panel',
        (await page.isVisible('#theme-panel')) && (await page.getAttribute('#theme-btn', 'aria-expanded')) === 'true');
      record('theme switch: no horizontal scroll, panel open', await noScroll());
      await page.keyboard.press('Escape');

      for (const [value, label, attr] of choices) {
        await page.click('#theme-btn');
        await page.click('input[name="theme"][value="' + value + '"]');
        const got = await page.evaluate(() => ({
          attr: document.documentElement.getAttribute('data-theme'),
          stored: localStorage.getItem('routine-os:theme'),
          footer: document.getElementById('theme-footer').textContent,
          hidden: document.getElementById('theme-panel').hidden,
          focus: document.activeElement && document.activeElement.id,
        }));
        record('theme switch: ' + label + ' sets data-theme and saves', got.attr === attr && got.stored === value, JSON.stringify(got));
        record('theme switch: footer reads Theme: ' + label, got.footer === 'Tema: ' + label, got.footer);
        record('theme switch: ' + label + ' closes the panel and focuses the button', got.hidden && got.focus === 'theme-btn', JSON.stringify(got));
      }

      await page.click('#theme-btn');
      await page.click('input[name="theme"][value="dark"]');
      const dataAfter = await page.evaluate(() => localStorage.getItem('routine-os:v1'));
      record('theme switch: routine-os:v1 is byte-identical after choosing a theme', dataAfter === dataBefore);

      await page.reload();
      const reloaded = await page.evaluate(() => ({
        attr: document.documentElement.getAttribute('data-theme'),
        footer: document.getElementById('theme-footer').textContent,
      }));
      record('theme switch: choice persists after reload', reloaded.attr === 'dark' && reloaded.footer === 'Tema: Dark', JSON.stringify(reloaded));

      // Keyboard.
      await page.focus('#theme-btn');
      await page.keyboard.press('Enter');
      const focusedValue = await page.evaluate(() => document.activeElement.value);
      record('theme switch: opening focuses the checked radio', focusedValue === 'dark', 'got ' + focusedValue);
      await page.keyboard.press('ArrowDown');
      const afterArrow = await page.evaluate(() => ({
        value: document.activeElement.value,
        checked: document.querySelector('input[name="theme"]:checked').value,
        open: !document.getElementById('theme-panel').hidden,
      }));
      record('theme switch: arrow key moves the selection', afterArrow.value === 'solarized-light' && afterArrow.checked === 'solarized-light', JSON.stringify(afterArrow));
      await page.keyboard.press('Escape');
      const afterEsc = await page.evaluate(() => ({
        hidden: document.getElementById('theme-panel').hidden,
        focus: document.activeElement.id,
        expanded: document.getElementById('theme-btn').getAttribute('aria-expanded'),
      }));
      record('theme switch: Escape closes and focus returns to the button',
        afterEsc.hidden && afterEsc.focus === 'theme-btn' && afterEsc.expanded === 'false', JSON.stringify(afterEsc));
      await page.click('#theme-btn');
      await page.click('#theme-btn');
      record('theme switch: second press closes the panel', await page.isHidden('#theme-panel'));

      const before = await page.isVisible('#view-items');
      await page.click('#tab-items');
      const open = await page.isVisible('#view-items');
      await page.click('#tab-items');
      record('theme switch: Routines toggle still works', !before && open && (await page.isVisible('#view-today')));
      record('theme switch: no page errors', errors.length === 0, errors.join('; '));
      await context.close();
    }

    // 8b. Language switch: header button, panel, texts, persistence.
    {
      const { context, page, errors } = await newPage(browser);
      await saveRoutine(page, 'Lang seed', 'daily');
      const dataBefore = await page.evaluate(() => localStorage.getItem('routine-os:v1'));
      const box = await page.locator('#lang-btn').boundingBox();
      // Rounded: Firefox reports 43.99998 for a 44px box at a fractional x in the header grid.
      record('language switch: button is at least 44x44', box && Math.round(box.width) >= 44 && Math.round(box.height) >= 44, JSON.stringify(box));
      record('language switch: default is pt-BR',
        (await page.evaluate(() => document.documentElement.lang)) === 'pt-BR' && (await page.textContent('#btn-new')) === 'Nova rotina');
      const noScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
      await page.click('#lang-btn');
      record('language switch: button opens the panel',
        (await page.isVisible('#lang-panel')) && (await page.getAttribute('#lang-btn', 'aria-expanded')) === 'true');
      record('language switch: no horizontal scroll with the panel open at 360px', await noScroll());
      await page.click('input[name="lang"][value="en"]');
      const got = await page.evaluate(() => ({
        lang: document.documentElement.lang,
        stored: localStorage.getItem('routine-os:lang'),
        tab: document.getElementById('tab-items').textContent,
        btnNew: document.getElementById('btn-new').textContent,
        footer: document.getElementById('theme-footer').textContent,
        hidden: document.getElementById('lang-panel').hidden,
        focus: document.activeElement && document.activeElement.id,
      }));
      record('language switch: English changes the texts', got.tab === 'Routines' && got.btnNew === 'New routine' && /^Theme: /.test(got.footer), JSON.stringify(got));
      record('language switch: html lang becomes en and the choice is saved', got.lang === 'en' && got.stored === 'en', JSON.stringify(got));
      record('language switch: panel closes and focus returns to the button', got.hidden && got.focus === 'lang-btn', JSON.stringify(got));
      record('language switch: routine-os:v1 is byte-identical', (await page.evaluate(() => localStorage.getItem('routine-os:v1'))) === dataBefore);
      await page.reload();
      const reloaded = await page.evaluate(() => ({
        lang: document.documentElement.lang,
        tab: document.getElementById('tab-items').textContent,
      }));
      record('language switch: choice persists after reload', reloaded.lang === 'en' && reloaded.tab === 'Routines', JSON.stringify(reloaded));
      await page.click('#lang-btn');
      await page.click('input[name="lang"][value="pt-BR"]');
      const back = await page.evaluate(() => ({
        lang: document.documentElement.lang,
        tab: document.getElementById('tab-items').textContent,
      }));
      record('language switch: switching back to pt-BR works', back.lang === 'pt-BR' && back.tab === 'Rotinas', JSON.stringify(back));
      record('language switch: no page errors', errors.length === 0, errors.join('; '));
      await context.close();
    }

    // 9. Page width: the --page-max token gives the same widths at 360px as before it was added.
    {
      const { context, page } = await newPage(browser);
      const maxWidth = await page.$eval('main', (el) => getComputedStyle(el).maxWidth);
      record('page width: main max-width is 640px at 360px', maxWidth === '640px', maxWidth);
      await page.click('#theme-btn');
      const panelRight = await page.$eval('#theme-panel', (el) => el.getBoundingClientRect().right);
      record('page width: theme panel right edge is 344px at 360px', panelRight === 344, String(panelRight));
      await context.close();
    }

    // 10. Tablet layout at 768px: no horizontal scroll, one header row, edges line up, 44px theme button.
    {
      const context = await browser.newContext({ viewport: { width: 768, height: 800 } });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (err) => errors.push(err.message));
      await page.goto(pageUrl('index.html'));
      await saveRoutine(page, 'Tablet check', 'daily');
      // Routines is a toggle: press it again to return to the Days view.
      if (await page.isVisible('#view-items')) {
        await page.click('#tab-items');
      }
      const noScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
      record('tablet 768: no horizontal scroll in the Days view', await noScroll());
      await page.click('#tab-items');
      record('tablet 768: no horizontal scroll in the Routines view', await noScroll());
      await openNewRoutine(page);
      record('tablet 768: no horizontal scroll in the form view', await noScroll());

      // Reloading returns to the Days view. Open the theme panel to measure it.
      await page.goto(pageUrl('index.html'));
      await page.click('#theme-btn');
      record('tablet 768: no horizontal scroll with the theme panel open', await noScroll());

      const layout = await page.evaluate(() => {
        const box = (sel) => document.querySelector(sel).getBoundingClientRect();
        const title = box('.app-header h1');
        const theme = box('#theme-btn');
        const lang = box('#lang-btn');
        const tab = box('#tab-items');
        const centre = (r) => r.top + r.height / 2;
        const header = { left: title.left, right: tab.right };
        const main = { left: box('#day-strip').left, right: box('#day-strip').right };
        const panel = { left: box('#theme-panel').left, right: box('#theme-panel').right };
        return {
          centres: [centre(title), centre(theme), centre(lang), centre(tab)],
          themeWidth: theme.width,
          themeHeight: theme.height,
          langWidth: lang.width,
          langHeight: lang.height,
          header,
          main,
          panel,
        };
      });
      const spread = (values) => Math.max(...values) - Math.min(...values);
      const centreSpread = spread(layout.centres);
      record('tablet 768: header items share one row (centres within 2px)', centreSpread <= 2,
        JSON.stringify(layout.centres));
      record('tablet 768: theme button is at least 44x44',
        layout.themeWidth >= 44 && layout.themeHeight >= 44, `${layout.themeWidth}x${layout.themeHeight}`);
      record('tablet 768: language button is at least 44x44',
        Math.round(layout.langWidth) >= 44 && Math.round(layout.langHeight) >= 44, `${layout.langWidth}x${layout.langHeight}`);
      const lefts = [layout.header.left, layout.main.left, layout.panel.left];
      const rights = [layout.header.right, layout.main.right, layout.panel.right];
      record('tablet 768: left edges of header, main and theme panel within 1px', spread(lefts) <= 1,
        JSON.stringify(layout));
      record('tablet 768: right edges of header, main and theme panel within 1px', spread(rights) <= 1,
        JSON.stringify(layout));
      record('tablet 768: no page errors', errors.length === 0, errors.join('; '));
      await context.close();
    }

    // 11. Desktop layout at 1280px: no overflow, two-column lists, capped form, edges line up, data untouched.
    {
      const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (err) => errors.push(err.message));
      await page.goto(pageUrl('index.html'));
      for (const name of ['Desk one', 'Desk two', 'Desk three']) {
        await saveRoutine(page, name, 'daily');
      }
      await page.evaluate(() => localStorage.setItem('routine-os:theme', 'dark'));
      await page.goto(pageUrl('index.html'));
      const snapshot = () => page.evaluate(() => [localStorage.getItem('routine-os:v1'), localStorage.getItem('routine-os:theme')]);
      const before = await snapshot();
      await page.setViewportSize({ width: 1280, height: 800 });

      const noScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
      record('desktop 1280: no horizontal scroll in the Days view', await noScroll());
      const lefts2 = await page.$$eval('#today-list .item', (els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
      const distinct = [...new Set(lefts2)];
      record('desktop 1280: Today list has two columns', lefts2.length === 3 && distinct.length === 2, JSON.stringify(lefts2));

      await page.click('#theme-btn');
      record('desktop 1280: no horizontal scroll with the theme panel open', await noScroll());
      const layout = await page.evaluate(() => {
        const box = (sel) => document.querySelector(sel).getBoundingClientRect();
        const theme = box('#theme-btn');
        const lang = box('#lang-btn');
        return {
          themeWidth: theme.width,
          themeHeight: theme.height,
          langWidth: lang.width,
          langHeight: lang.height,
          header: { left: box('.app-header h1').left, right: box('#tab-items').right },
          main: { left: box('#day-strip').left, right: box('#day-strip').right },
          panel: { left: box('#theme-panel').left, right: box('#theme-panel').right },
        };
      });
      const spread = (values) => Math.max(...values) - Math.min(...values);
      record('desktop 1280: theme button is at least 44x44',
        layout.themeWidth >= 44 && layout.themeHeight >= 44, `${layout.themeWidth}x${layout.themeHeight}`);
      record('desktop 1280: language button is at least 44x44',
        Math.round(layout.langWidth) >= 44 && Math.round(layout.langHeight) >= 44, `${layout.langWidth}x${layout.langHeight}`);
      record('desktop 1280: left edges of header, main and theme panel within 1px',
        spread([layout.header.left, layout.main.left, layout.panel.left]) <= 1, JSON.stringify(layout));
      record('desktop 1280: right edges of header, main and theme panel within 1px',
        spread([layout.header.right, layout.main.right, layout.panel.right]) <= 1, JSON.stringify(layout));
      await page.keyboard.press('Escape');

      await page.click('#tab-items');
      record('desktop 1280: no horizontal scroll in the Routines view', await noScroll());
      await openNewRoutine(page);
      record('desktop 1280: no horizontal scroll in the form view', await noScroll());
      const formWidth = await page.evaluate(() => document.querySelector('#form-section').getBoundingClientRect().width);
      record('desktop 1280: form section is at most 560px wide', formWidth <= 560, String(formWidth));

      await page.setViewportSize({ width: 360, height: 800 });
      const after = await snapshot();
      record('desktop 1280: stored data is byte-identical after resizing 360 -> 1280 -> 360',
        before[0] !== null && before[0] === after[0] && before[1] === after[1], 'data or theme changed');
      record('desktop 1280: no page errors', errors.length === 0, errors.join('; '));
      await context.close();
    }

    // 12. Cross-width guards: the same checks at 360, 768 and 1280px. Tap targets, no horizontal
    //     scroll in every view, stored keys unchanged across resizes, no page errors.
    for (const width of [360, 768, 1280]) {
      const tag = `cross-width guards ${width}px`;
      const context = await browser.newContext({ viewport: { width, height: 800 } });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (err) => errors.push(err.message));
      await page.goto(pageUrl('index.html'));
      await saveRoutine(page, 'Guard check', 'daily');
      await page.evaluate(() => localStorage.setItem('routine-os:theme', 'dark'));
      await page.goto(pageUrl('index.html'));
      const snapshot = () => page.evaluate(() => [localStorage.getItem('routine-os:v1'), localStorage.getItem('routine-os:theme')]);
      const before = await snapshot();

      const noScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
      // Sizes of every rendered button, .file-label and summary. Elements that are hidden are skipped.
      const tapTargets = () => page.evaluate(() => {
        const shown = [...document.querySelectorAll('button, .file-label, summary')]
          .filter((el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden');
        const sizes = shown.map((el) => {
          const r = el.getBoundingClientRect();
          const id = el.id ? '#' + el.id : el.tagName.toLowerCase();
          const text = (el.getAttribute('aria-label') || el.textContent).trim().slice(0, 30);
          return { element: id + ' "' + text + '"', width: r.width, height: r.height };
        });
        return { checked: sizes.length, small: sizes.filter((s) => Math.round(s.width) < 44 || Math.round(s.height) < 44) };
      });
      const checkTargets = async (view) => {
        const { checked, small } = await tapTargets();
        record(`${tag}: buttons, file labels and summaries are 44x44 in ${view}`,
          checked > 0 && small.length === 0, checked === 0 ? 'no elements found' : JSON.stringify(small));
      };
      const checkScroll = async (view) => {
        record(`${tag}: no horizontal scroll in ${view}`, await noScroll());
      };

      // Days view.
      await checkTargets('the Days view');
      await checkScroll('the Days view');

      // Routines view.
      await page.click('#tab-items');
      await checkTargets('the Routines view');
      await checkScroll('the Routines view');

      // Form view (New routine).
      await openNewRoutine(page);
      await checkTargets('the form');
      await checkScroll('the form');

      // Reloading returns to the Days view. Open the theme panel there.
      await page.goto(pageUrl('index.html'));
      await page.click('#theme-btn');
      await checkTargets('the Days view with the theme panel open');
      await checkScroll('the Days view with the theme panel open');

      // Resize through all three widths, then back to this one, and compare the stored keys.
      for (const w of [360, 768, 1280, width]) {
        await page.setViewportSize({ width: w, height: 800 });
      }
      const after = await snapshot();
      record(`${tag}: routine-os:v1 and routine-os:theme are byte-identical`,
        before[0] !== null && before[1] !== null && before[0] === after[0] && before[1] === after[1],
        'data or theme changed');
      record(`${tag}: no page errors`, errors.length === 0, errors.join('; '));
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
