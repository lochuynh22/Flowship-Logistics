import { InputError, reconcileEntries } from './match.js';
import { Conflict } from './cod.js';
import { localDay } from '../public/rules.js';

function validateAmount(amount, min) {
  if (!Number.isSafeInteger(amount) || amount < min || amount > 999999999999)
    throw new InputError('Số tiền không hợp lệ. Nhập số nguyên VND tối đa 12 chữ số.');
}
export function treasuryStore(db, transaction, saveSnapshot, get) {
  db.exec(`
 CREATE TABLE IF NOT EXISTS cash_counts(
 event INTEGER PRIMARY KEY REFERENCES cod_events(id),
 amount INTEGER NOT NULL CHECK(amount>=0 AND typeof(amount)='integer'),
 counted_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS mock_bank(
 code TEXT PRIMARY KEY, ref TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0 AND typeof(amount)='integer'),
 date TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('success','failed')),created TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS report_channels(
 report INTEGER PRIMARY KEY REFERENCES reports(id),channel TEXT NOT NULL CHECK(channel IN ('cash','sim')));
 `);
  const receipts =
    db.prepare(`SELECT c.id,c.ref,c.amount,c.time,c.note,o.driver,k.amount counted,k.counted_at countedAt
 FROM cod_events c JOIN orders o ON o.ref=c.ref LEFT JOIN cash_counts k ON k.event=c.id
 WHERE c.type='confirm' AND c.method='cash' ORDER BY c.id DESC`);
  const wire = db.prepare(`SELECT ref,sum(amount) amount,max(time) time FROM cod_events
 WHERE type='confirm' AND method='transfer' GROUP BY ref ORDER BY max(id) DESC`);
  const bank = db.prepare('SELECT * FROM mock_bank ORDER BY rowid DESC');
  function treasury() {
    const cash = receipts
      .all()
      .map((r) => ({
        ...r,
        number: 'PT' + String(r.id).padStart(6, '0'),
        date: localDay(new Date(r.time)),
      }));
    const transfers = wire.all().map((r) => ({ ...r, date: localDay(new Date(r.time)) }));
    return { cash, transfers, bank: bank.all() };
  }
  function countCash(id, { amount }) {
    validateAmount(amount, 0);
    return transaction(() => {
      if (
        !db.prepare("SELECT 1 FROM cod_events WHERE id=? AND type='confirm' AND method='cash'").get(id)
      )
        return null;
      const result = db
        .prepare('INSERT INTO cash_counts VALUES(?,?,?) ON CONFLICT(event) DO NOTHING')
        .run(id, amount, new Date().toISOString());
      if (!result.changes) throw new Conflict('Phiếu này đã được kiểm đếm.');
      return { id, amount };
    });
  }
  function deposit({ code, ref, date, status, amount }) {
    validateAmount(amount, 1);
    if (
      ![ref, code].every(
        (s) => typeof s === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(s.trim()),
      ) ||
      !['success', 'failed'].includes(status) ||
      typeof date !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date
    )
      throw new InputError('Kiểm tra mã, ngày và trạng thái giao dịch.');
    code = code.trim().toUpperCase();
    ref = ref.trim().toUpperCase();
    const result = db
      .prepare('INSERT INTO mock_bank VALUES(?,?,?,?,?,?) ON CONFLICT(code) DO NOTHING')
      .run(code, ref, amount, date, status, new Date().toISOString());
    if (!result.changes) throw new Conflict('Mã giao dịch đã tồn tại.');
    return { code, ref, date, amount, status };
  }
  function settle(channel, name) {
    return transaction(() => {
      const { cash, transfers, bank } = treasury();
      let left, right;
      if (channel === 'cash') {
        left = cash.map((r) => ({
          reference: r.number,
          date: r.date,
          amount: r.amount,
          description: r.ref + ' · ' + r.driver,
        }));
        right = cash
          .filter((r) => r.counted !== null)
          .map((r) => ({
            reference: r.number,
            date: localDay(new Date(r.countedAt)),
            amount: r.counted,
            description: r.ref + ' · Kiểm đếm',
          }));
      } else {
        left = transfers.map((r) => ({
          reference: r.ref,
          date: r.date,
          amount: r.amount,
          description: 'Công ty nhận chuyển khoản',
        }));
        right = bank
          .filter((r) => r.status === 'success')
          .map((r) => ({
            reference: r.ref,
            date: r.date,
            amount: r.amount,
            description: 'Giả lập · ' + r.code,
          }));
      }
      if (!left.length && !right.length) throw new InputError('Chưa có dữ liệu để đối soát kênh này.');
      const id = saveSnapshot(name, reconcileEntries(left, right), false);
      db.prepare('INSERT INTO report_channels VALUES(?,?)').run(id, channel);
      return get(id);
    });
  }
  return {
    treasury,
    deposit,
    countCash,
    settle,
    bankLedger: () =>
      db
        .prepare(
          `SELECT updated AS date,ref AS reference,
    cod-coalesce((SELECT sum(amount) FROM cod_events c WHERE c.ref=o.ref AND c.type='confirm' AND c.method='cash'),0) AS amount
    FROM orders o WHERE status='delivered' AND cod>0 AND amount>0 ORDER BY id DESC`,
        )
        .all(),
  };
}
