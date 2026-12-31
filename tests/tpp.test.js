import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eligible } from '../public/rules.js';

// Mỗi nhóm thêm một tình huống làm lộ giới hạn của bước trước.
const ledger = { status: 'ledgerOnly', left: 500000, ledger: [{ date: '2026-12-30' }] };
const bank = { status: 'bankOnly', right: 500000, bank: [{ date: '2026-12-30' }] };
const dated = (date) => ({ ...bank, bank: [{ date }] });

test('TPP-1: thiếu một trong hai dòng thì từ chối', () => {
  assert.equal(eligible(ledger, undefined), false);
  assert.equal(eligible(undefined, bank), false);
});

test('TPP-2: hai dòng chưa ghép cùng ngày, cùng 500.000 đồng được gợi ý', () => {
  assert.equal(eligible(ledger, bank), true);
});

test('TPP-3: chỉ ghép dòng riêng của sổ với dòng riêng của sao kê', () => {
  for (const status of ['matched', 'manual', 'duplicate', 'mismatch']) {
    assert.equal(eligible({ ...ledger, status }, bank), false, 'Sổ: ' + status);
    assert.equal(eligible(ledger, { ...bank, status }), false, 'Sao kê: ' + status);
  }
  assert.equal(eligible(bank, ledger), false);
});

test('TPP-4: khác một đồng hoặc ngược dấu đều bị từ chối', () => {
  for (const right of [499999, 500001, -500000]) {
    assert.equal(eligible(ledger, { ...bank, right }), false);
  }
  assert.equal(eligible({ ...ledger, left: -500000 }, { ...bank, right: -500000 }), true);
});

test('TPP-5: qua năm mới, muộn 3 ngày được phép, 4 ngày bị chặn', () => {
  assert.equal(eligible(ledger, dated('2027-01-03')), false);
  assert.equal(eligible(ledger, dated('2027-01-02')), true);
});

test('TPP-6: sao kê đến trước cũng phải nằm trong giới hạn 3 ngày', () => {
  assert.equal(eligible(ledger, dated('2026-12-26')), false);
  assert.equal(eligible(ledger, dated('2026-12-27')), true);
});
