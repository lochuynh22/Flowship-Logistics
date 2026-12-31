import { treasuryStore } from './treasury.js';
import { DatabaseSync } from 'node:sqlite';
import { eligible, moves, localDay } from '../public/rules.js';
import { InputError } from './match.js';

import { codStore, Conflict } from './cod.js';
export { Conflict };
export function openStore(path) {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout=3000;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS orders(
      id INTEGER PRIMARY KEY, ref TEXT UNIQUE NOT NULL, recipient TEXT NOT NULL, phone TEXT NOT NULL,
      address TEXT NOT NULL, driver TEXT NOT NULL, cod INTEGER NOT NULL CHECK(cod>=0),
      status TEXT NOT NULL, created TEXT NOT NULL, updated TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS reports(
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, created TEXT NOT NULL, totals TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS entries(
      report INTEGER REFERENCES reports(id), ref TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(report,ref));
    CREATE TABLE IF NOT EXISTS pairs(
      report INTEGER, lref TEXT, bref TEXT, confirmed TEXT NOT NULL,
      PRIMARY KEY(report,lref), UNIQUE(report,bref),
      FOREIGN KEY(report,lref) REFERENCES entries(report,ref),
      FOREIGN KEY(report,bref) REFERENCES entries(report,ref));
  `);
  function transaction(work) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const value = work();
      db.exec('COMMIT');
      return value;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
  function save(name, { rows, totals }, internal = false) {
    return transaction(() => saveSnapshot(name, { rows, totals }, internal));
  }
  function saveSnapshot(name, { rows, totals }, internal) {
    const id = db
      .prepare('INSERT INTO reports(name,created,totals) VALUES(?,?,?)')
      .run(name, new Date().toISOString(), JSON.stringify(totals)).lastInsertRowid;
    if (internal) db.prepare('INSERT INTO order_reports VALUES(?)').run(id);
    const insert = db.prepare('INSERT INTO entries VALUES(?,?,?)');
    for (const row of rows) insert.run(id, row.ref, JSON.stringify(row));
    return id;
  }
  function get(id) {
    const report = db.prepare('SELECT * FROM reports WHERE id=?').get(id);
    if (!report) return null;
    const rows = new Map(
      db
        .prepare('SELECT * FROM entries WHERE report=? ORDER BY rowid')
        .all(id)
        .map((r) => [r.ref, JSON.parse(r.payload)]),
    );
    for (const { lref, bref, confirmed } of db.prepare('SELECT * FROM pairs WHERE report=?').all(id)) {
      const a = rows.get(lref),
        b = rows.get(bref);
      rows.set(lref, { ...a, bank: b.bank, right: b.right, status: 'manual', delta: 0, confirmed });
      rows.delete(bref);
    }
    const meta = db.prepare('SELECT channel FROM report_channels WHERE report=?').get(id);
    return { ...report, ...meta, totals: JSON.parse(report.totals), rows: [...rows.values()] };
  }
  function pair(id, left, right) {
    return transaction(() => {
      const report = get(id);
      if (!report) return null;
      if (report.channel) throw new Conflict('Phiên theo phương thức chỉ đối chiếu đúng mã.');
      const find = (ref) => report.rows.find((row) => row.ref === ref);
      if (!eligible(find(left), find(right)))
        throw new Conflict('Cặp này không hợp lệ hoặc đã được ghép.');
      db.prepare('INSERT INTO pairs VALUES(?,?,?,?)').run(id, left, right, new Date().toISOString());
      return get(id);
    });
  }
  function add(order, day = localDay(), status = 'pending') {
    const fields = ['recipient', 'phone', 'address', 'driver'].map((k) =>
      typeof order[k] === 'string' ? order[k].trim() : '',
    );
    if (
      fields.some((s) => !s || s.length > 200) ||
      !/^0\d{9}$/.test(fields[1]) ||
      !Number.isSafeInteger(order.cod) ||
      order.cod < 0 ||
      order.cod > 999999999999
    )
      throw new InputError('Kiểm tra thông tin, điện thoại 10 chữ số và COD nguyên không âm.');
    return transaction(() => {
      const n = db.prepare('SELECT count(*) AS n FROM orders').get().n;
      const ref = 'FS' + (10001 + n);
      db.prepare(
        'INSERT INTO orders(ref,recipient,phone,address,driver,cod,status,created,updated) VALUES(?,?,?,?,?,?,?,?,?)',
      ).run(ref, ...fields, order.cod, status, day, day);
      return { ref };
    });
  }
  const cod = codStore(db);
  function change(ref, status, collection) {
    return transaction(() => {
      const row = db.prepare('SELECT * FROM orders WHERE ref=?').get(ref);
      if (!row) return null;
      if (!moves[row.status]?.includes(status))
        throw new Conflict('Không thể chuyển trạng thái này. Vui lòng tải lại.');
      db.prepare('UPDATE orders SET status=?,updated=? WHERE ref=?').run(status, localDay(), ref);
      if (collection != null) {
        if (status !== 'delivered') throw new Conflict('Chỉ thu COD khi giao thành công.');
        cod.record(ref, { ...collection, type: 'collect', version: 0 });
      }
      return { ...row, status, updated: localDay() };
    });
  }
  const funds = treasuryStore(db, transaction, saveSnapshot, get);
  // Receipt references use the same event ID format as treasury(). Restrict the
  // lookup to this shipment instead of decoding every row of both reports.
  const cashStatuses = db.prepare(`SELECT json_extract(e.payload, '$.status') AS status
    FROM cod_events c JOIN entries e ON e.report=? AND e.ref=printf('PT%06d', c.id)
    WHERE c.ref=? AND c.type='confirm' AND c.method='cash' ORDER BY c.id DESC`);
  const transferStatuses = db.prepare(
    "SELECT json_extract(payload, '$.status') AS status FROM entries WHERE report=? AND ref=?",
  );
  return {
    ...cod,
    ...funds,
    codDetail(ref) {
      const detail = cod.codDetail(ref);
      if (!detail) return null;
      const channels = {};
      for (const key of ['cash', 'sim']) {
        const id = db
          .prepare('SELECT max(report) AS id FROM report_channels WHERE channel=?')
          .get(key).id;
        if (!id) continue;
        const rows = (key === 'cash' ? cashStatuses : transferStatuses).all(id, ref);
        if (rows.length)
          channels[key] = { id, status: rows.find((r) => r.status !== 'matched')?.status || 'matched' };
      }
      return { ...detail, channels };
    },
    record: (ref, data) => transaction(() => cod.record(ref, data)),
    save,
    get,
    pair,
    add,
    change,
    close: () => db.close(),
    list: () => db.prepare('SELECT id,name,created FROM reports ORDER BY id DESC').all(),
    orders: () => db.prepare('SELECT * FROM orders ORDER BY id DESC').all(),
    ledger: () =>
      db
        .prepare(
          "SELECT updated AS date,ref AS reference,cod AS amount FROM orders WHERE status='delivered' AND cod>0 ORDER BY id DESC",
        )
        .all(),
  };
}
