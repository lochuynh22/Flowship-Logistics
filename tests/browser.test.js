import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createApp } from '../server/app.js';
import { localDay } from '../public/rules.js';

test('FE: vận đơn → COD → nhập sao kê → duyệt ghép → xuất và mở lại trên điện thoại', async (t) => {
  const server = createApp(':memory:');
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const browser = await chromium.launch(
    process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome' },
  );
  t.after(() => browser.close());
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(4000);
  const click = (name) => page.getByRole('button', { name, exact: true }).click();
  const field = (name) => page.locator('dialog [name="' + name + '"]');
  const url = 'http://127.0.0.1:' + server.address().port;
  await page.goto(url);
  await click('Tạo vận đơn');
  await page.getByRole('dialog', { name: 'Tạo vận đơn' }).waitFor();
  for (const [k, v] of Object.entries({
    recipient: 'Phạm Minh',
    address: 'Đà Nẵng',
    phone: '0912345678',
    driver: 'An',
    cod: '500000',
  }))
    await field(k).fill(v);
  await click('Lưu vận đơn');
  const search = page.getByRole('searchbox');
  await search.fill('  DA NANG ');
  await page.getByText('Phạm Minh', { exact: true }).waitFor();
  await search.fill('Huế');
  assert.equal(await page.locator('#results tbody tr').count(), 0);
  await search.fill('pham minh');
  await page.getByText('FS10001', { exact: true }).first().click();
  await click('Bắt đầu giao');
  await page.getByRole('dialog', { name: 'FS10001' }).locator('h2:focus').waitFor();
  await click('Xác nhận đã giao');
  await page.locator('dialog').waitFor({ state: 'hidden' });
  await page.getByRole('link', { name: 'Đối soát', exact: true }).click();
  await click('Tạo phiên');
  await field('name').fill('COD tháng này');
  const file = (text) => ({ name: 'bank.csv', mimeType: 'text/csv', buffer: Buffer.from(text) });
  await field('source').selectOption('csv');
  await field('ledger').setInputFiles(file('old ledger'));
  await field('source').selectOption('orders');
  assert.ok(await field('ledger').isDisabled());
  const request = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/reports'));
  const invalid = file('date,reference,amount\n2026-12-01,X,10');
  invalid.buffer[invalid.buffer.indexOf('X')] = 0xff;
  await field('bank').setInputFiles(invalid);
  await click('Chạy đối soát');
  await page.getByRole('alert').filter({ hasText: 'CSV UTF-8' }).waitFor();
  await field('bank').setInputFiles(file('sai'));
  await click('Chạy đối soát');
  assert.ok(!Object.hasOwn((await request).postDataJSON(), 'ledger'));
  await page
    .locator('dialog [role=alert]')
    .getByText(/Sao kê/)
    .waitFor();
  await field('bank').setInputFiles(file('date,reference,amount\n' + localDay() + ',BANK123,500000'));
  await click('Chạy đối soát');
  await page.getByText('FS10001', { exact: true }).first().click();
  await click('Xác nhận ghép');
  await page.locator('td .manual').filter({ hasText: 'Khớp thủ công' }).waitFor();
  const download = page.waitForEvent('download');
  await click('Xuất CSV');
  assert.match((await download).suggestedFilename(), /\.csv$/);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.getByText('BANK123', { exact: false }).first().waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
});

test('FE: hai CSV, tìm và lọc lệch tiền, xem đủ cột trên màn hình 390px', async (t) => {
  const server = createApp(':memory:');
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const browser = await chromium.launch(
    process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome' },
  );
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(4000);
  await page.goto('http://127.0.0.1:' + server.address().port + '/#reports');
  await page.getByRole('button', { name: 'Tạo phiên' }).click();
  await page.locator('[name=source]').selectOption('csv');
  for (const name of ['ledger', 'bank'])
    await page.locator('[name=' + name + ']').setInputFiles('public/' + name + '.csv');
  await page.getByRole('button', { name: 'Chạy đối soát' }).click();
  await page.locator('#filter').selectOption('mismatch');
  await page.locator('#search').fill('fs10002');
  assert.equal(await page.locator('tbody tr').count(), 1);
  assert.match(await page.locator('tbody').innerText(), /5\.000/);
  assert.ok(await page.locator('.scroll').evaluate((el) => el.scrollWidth <= el.clientWidth));
});
