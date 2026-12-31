import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createApp } from '../server/app.js';

async function open(t, channel) {
  const app = createApp(':memory:', (store) => {
    const { ref } = store.add(
      { driver: 'Phúc', recipient: 'Thảo', address: 'Huế', phone: '0900000000', cod: 975000 },
      '2026-12-31',
      'delivered',
    );
    ['collect', 'remit', 'confirm'].forEach((type, version) =>
      store.record(ref, { version, type, amount: 975000, method: channel }),
    );
  });
  await new Promise((resolve) => app.listen(0, '127.0.0.1', resolve));
  t.after(() => app.close());
  const browser = await chromium.launch(
    process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome' },
  );
  t.after(() => browser.close());
  const p = await browser.newPage();
  p.setDefaultTimeout(3500);
  await p.goto('http://127.0.0.1:' + app.address().port + '/#cod');
  const click = (name) => p.getByRole('button', { name, exact: true }).click();
  const nav = (name) => p.getByRole('link', { name, exact: true }).click();
  const field = (name) => p.locator('dialog [name="' + name + '"]');
  return { p, click, nav, field };
}

test('FE quỹ: kiểm đếm thực tế, tải lại, báo cáo tiền mặt không dùng nhãn sao kê', async (t) => {
  const { p, click, nav, field } = await open(t, 'cash');
  await nav('Sổ quỹ tiền mặt');
  await click('Kiểm đếm');
  assert.equal(await field('amount').inputValue(), '');
  await field('amount').fill('975000');
  await click('Lưu kiểm đếm');
  await p.getByText('Đã khớp quỹ', { exact: true }).first().waitFor();
  await p.reload();
  await click('Đối soát quỹ');
  await p.getByRole('heading', { name: 'Đối soát dòng tiền' }).waitFor();
  await p.locator('td .matched').waitFor();
  assert.match(await p.locator('#app').innerText(), /Kiểm đếm/);
  assert.doesNotMatch(await p.locator('#app').innerText(), /Sao kê/);
  await click('Chi tiết');
  assert.match(await p.locator('dialog').innerText(), /FS10001/);
});
test('FE ngân hàng: tạo giao dịch độc lập, lưu phiên, xác minh màn hình hẹp', async (t) => {
  const { p, click, nav, field } = await open(t, 'transfer');
  await nav('Ngân hàng giả lập');
  await click('Tạo giao dịch');
  await field('ref').fill('FS10001');
  await field('amount').fill('975000');
  await click('Ghi giao dịch');
  await p.locator('dialog').waitFor({ state: 'hidden' });
  await click('Đối soát ngân hàng');
  await p.getByRole('heading', { name: 'Đối soát dòng tiền' }).waitFor();
  await p.locator('td .matched').waitFor();
  assert.match(await p.locator('#app').innerText(), /giả lập/);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.reload();
  await p.getByRole('heading', { name: 'Đối soát dòng tiền' }).waitFor();
  await p.locator('td .matched').waitFor();
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await nav('Ngân hàng giả lập');
  await p.locator('#results tbody tr').first().waitFor();
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

test('Điều hướng: lỗi đến muộn từ sổ quỹ không ghi đè danh sách vận đơn', async (t) => {
  const { p, nav } = await open(t, 'cash');
  const { promise: pending, resolve } = Promise.withResolvers();
  await p.route('**/api/treasury', (route) => resolve(route), { times: 1 });
  await nav('Sổ quỹ tiền mặt');
  const request = await pending;
  await nav('Vận đơn');
  const heading = p.getByRole('heading', { name: 'Quản lý vận đơn' });
  await heading.waitFor();
  const finished = p.waitForEvent('requestfinished', (req) => req.url().endsWith('/treasury'));
  await request.fulfill({ status: 503, json: { error: 'Quỹ tạm dừng' } });
  await finished;
  await p.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.ok(await heading.isVisible());
});

test('Giao dịch: thông báo lỗi máy chủ ngoài JSON và cho thử lại', async (t) => {
  const { p, click, nav, field } = await open(t, 'cash');
  await nav('Sổ quỹ tiền mặt');
  await click('Kiểm đếm');
  await field('amount').fill('150000');
  await p.route('**/api/treasury/cash/*', (route) =>
    route.fulfill({ status: 502, contentType: 'text/html', body: '<h1>Bad gateway</h1>' }),
    { times: 1 },
  );
  await click('Lưu kiểm đếm');
  await p.getByRole('alert').filter({ hasText: 'HTTP 502' }).waitFor();
  assert.equal(await field('amount').inputValue(), '150000');
  await click('Lưu kiểm đếm');
  await p.locator('dialog').waitFor({ state: 'hidden' });
});

test('Sổ quỹ không phụ thuộc vào API báo cáo, sổ COD hoặc danh sách đơn', async (t) => {
  const { p, nav } = await open(t, 'cash');
  await p.getByRole('heading', { name: 'Công nợ shipper' }).waitFor();
  const paths = [];
  await p.route('**/api/*', (route) => {
    const path = new URL(route.request().url()).pathname;
    paths.push(path);
    return route.continue();
  });
  await nav('Sổ quỹ tiền mặt');
  await p.getByRole('button', { name: 'Kiểm đếm' }).waitFor();
  assert.deepEqual(paths, ['/api/config', '/api/treasury']);
});

test('Demo trực tuyến: đổi kỳ biểu đồ vẫn giữ hướng dẫn về dữ liệu mẫu', async (t) => {
  const { p, nav } = await open(t, 'cash');
  await p.getByRole('heading', { name: 'Công nợ shipper' }).waitFor();
  const notice = p.locator('#demo-notice');
  assert.ok(await notice.isHidden());
  await p.route('**/api/config', (route) => route.fulfill({ json: { online: true, demo: true } }));
  await nav('Tổng quan');
  await notice.waitFor();
  await p.locator('#period').selectOption('14');
  assert.ok(await notice.isVisible());
});

test('Chi tiết COD chậm không mở đè biểu mẫu mới', async (t) => {
  const { p, click } = await open(t, 'cash');
  const { promise, resolve } = Promise.withResolvers();
  await p.route('**/api/cod/FS10001', (route) => resolve(route), { times: 1 });
  await click('FS10001');
  const route = await promise;
  await click('Tạo phiên đối soát');
  const finished = p.waitForEvent('requestfinished', (req) => req.url().endsWith('/FS10001'));
  await route.continue();
  await finished;
  await p.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  assert.ok(await p.getByRole('dialog', { name: 'Tạo phiên đối soát' }).isVisible());
});

test('Liên kết báo cáo sai có lối về lịch sử, lỗi tải tạm thời có thể thử lại', async (t) => {
  const { p, click, nav } = await open(t, 'cash');
  await p.goto(p.url().split('#')[0] + '#reports/abc');
  await p.getByRole('alert').filter({ hasText: 'không hợp lệ' }).waitFor();
  await p.route('**/api/reports', (route) => route.fulfill({ status: 503, json: { error: 'Bận' } }),
    { times: 1 });
  await nav('Mở lịch sử đối soát');
  await click('Thử lại');
  await p.getByRole('heading', { name: 'Lịch sử đối soát' }).waitFor();
});

test('Chuyển trang trong lúc khởi tạo dùng chung một yêu cầu cấu hình', async (t) => {
  const { p, nav } = await open(t, 'cash');
  await p.getByRole('heading', { name: 'Công nợ shipper' }).waitFor();
  const { promise, resolve } = Promise.withResolvers();
  let count = 0;
  await p.route('**/api/config', (route) => {
    count++;
    if (count === 1) resolve(route);
    else return route.continue();
  });
  await nav('Vận đơn');
  const first = await promise;
  await p.evaluate(() => new Promise((done) => {
    window.addEventListener('hashchange', () => done(), { once: true });
    location.hash = 'ledger';
  }));
  await first.continue();
  await p.getByRole('heading', { name: 'Sổ thu hộ COD', exact: true }).waitFor();
  assert.equal(count, 1);
});
