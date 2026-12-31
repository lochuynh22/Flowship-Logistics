import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const p = await browser.newPage({ viewport: { width: 1360, height: 910 } });
  p.setDefaultTimeout(4000);
  await p.goto('http://127.0.0.1:5275');
  await p.locator('.chart').waitFor();
  const snap = async (name) => {
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: 'docs/evidence/' + name + '.png', fullPage: true });
  };
  await snap('overview');
  await p.locator('a[href="#reports"]').click();
  await p.locator('td .mismatch').waitFor();
  await snap('reconciliation');
  await p.locator('#filter').selectOption('ledgerOnly');
  await p.locator('td button').first().click();
  await p.locator('#pair').waitFor();
  await snap('manual');
  await p.keyboard.press('Escape');
  await p.setViewportSize({ width: 390, height: 844 });
  await snap('mobile');
} finally {
  await browser.close();
}
