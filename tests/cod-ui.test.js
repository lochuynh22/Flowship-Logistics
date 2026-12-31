import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createApp } from '../server/app.js';
import { openStore } from '../server/store.js';

const order = { driver: 'Minh', recipient: 'Hà', address: 'Huế', phone: '0900000000', cod: 500000 };
test('DB: lỗi thu tiền tại lúc giao phải hoàn tác cả trạng thái', () => {
  const db = openStore(':memory:');
  try {
    const { ref } = db.add(order, '2026-12-01', 'shipping');
    assert.throws(() => db.change(ref, 'delivered', { amount: 500001, method: 'cash' }), /vượt/);
    assert.equal(db.orders()[0].status, 'shipping');
    assert.equal(db.ledger().length, 0);
    db.change(ref, 'delivered', { amount: 500000, method: 'cash' });
    assert.equal(db.codDetail(ref).debt, 500000);
  } finally {
    db.close();
  }
});

test('FE: giao kèm ảnh, báo nộp, duyệt một phần, lọc công nợ và xem lại sau tải trang', async (t) => {
  const server = createApp(':memory:', (store) => {
    store.add(order, '2026-12-01', 'shipping');
    store.add({ ...order, driver: 'Hạnh' }, '2026-12-01', 'delivered');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const browser = await chromium.launch(
    process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome' },
  );
  t.after(() => browser.close());
  const p = await browser.newPage();
  p.setDefaultTimeout(3500);
  const click = (name) => p.getByRole('button', { name, exact: true }).click();
  const field = (key) => p.locator('dialog [name="' + key + '"]');
  const closed = () => p.locator('dialog').waitFor({ state: 'hidden' });
  await p.goto('http://127.0.0.1:' + server.address().port + '/#orders');
  await click('FS10001');
  await p.getByLabel('Đã thu tiền').check();
  await field('amount').fill('500000');
  await field('method').selectOption('transfer');
  await field('proof').setInputFiles({
    name: 'proof.png',
    mimeType: 'image/png',
    buffer: await p.screenshot({ clip: { x: 0, y: 0, width: 40, height: 40 } }),
  });
  await click('Xác nhận đã giao');
  await closed();
  await p.getByRole('link', { name: 'Công nợ shipper' }).click();
  await click('FS10001');
  await click('Báo nộp tiền');
  await field('amount').fill('400000');
  const save = p.getByRole('button', { name: 'Lưu báo nộp' });
  const pending = p.waitForRequest((req) => req.method() === 'POST');
  let resume;
  const hold = new Promise((resolve) => { resume = resolve; });
  await p.route('**/api/cod/FS10001', async (route) => {
    await hold;
    await route.continue();
  }, { times: 1 });
  await save.click();
  await pending;
  try {
    assert.ok(await save.isDisabled());
    assert.ok(await p.getByRole('button', { name: 'Quay lại' }).isDisabled());
  } finally {
    resume();
  }
  await closed();
  await click('FS10001');
  await click('Xác nhận thực nhận');
  await field('amount').fill('350000');
  await p.route('**/api/cod', (route) =>
    route.fulfill({ status: 503, json: { error: 'Chưa tải được số dư' } }),
    { times: 1 },
  );
  await click('Ghi nhận tiền về');
  await closed();
  await p.getByRole('status').filter({ hasText: 'Đã lưu COD' }).waitFor();
  await p.setViewportSize({ width: 390, height: 844 });
  await p.reload();
  await p.locator('#search').fill('Minh');
  const row = p.locator('#results tbody tr');
  assert.equal(await row.count(), 1);
  assert.match(await row.innerText(), /150\.000/);
  await click('FS10001');
  await click('Xem ảnh');
  await p.locator('dialog img').waitFor();
  assert.ok(await p.locator('dialog img').evaluate((img) => img.naturalWidth > 0));
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

test('FE: chọn shipper An không tính nhầm đơn của Anh', async (t) => {
  const server = createApp(':memory:', (store) => {
    for (const driver of ['An', 'Anh', 'Anh']) {
      const { ref } = store.add({ ...order, driver }, '2026-12-01', 'delivered');
      store.record(ref, {
        type: 'collect',
        amount: driver === 'An' ? 100000 : 300000,
        version: 0,
        method: 'cash',
      });
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const browser = await chromium.launch(
    process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome' },
  );
  t.after(() => browser.close());
  const p = await browser.newPage();
  p.setDefaultTimeout(4000);
  await p.goto('http://127.0.0.1:' + server.address().port + '/#cod');
  const topDriver = p.locator('.drivers tbody tr').first();
  await topDriver.waitFor();
  assert.match(await topDriver.innerText(), /Anh/);
  assert.match(await topDriver.innerText(), /600\.000/);
  await p.getByRole('button', { name: 'An', exact: true }).click();
  assert.equal(await p.locator('#results tbody tr').count(), 1);
  assert.match(await p.locator('#results tbody').innerText(), /100\.000/);
});
