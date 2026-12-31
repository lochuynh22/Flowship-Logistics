import { InputError } from './match.js';
export class Conflict extends Error {}

const limits = new Map([
  ['collect', 'customerDue'],
  ['remit', 'toRemit'],
  ['confirm', 'pending'],
]);
function validate({ type, amount, method, version, proof, note }) {
  if (
    !limits.has(type) ||
    !['cash', 'transfer'].includes(method) ||
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    !Number.isSafeInteger(version) ||
    version < 0
  )
    throw new InputError('Kiểm tra nghiệp vụ, phương thức và số tiền nguyên dương.');
  if (note != null && (typeof note !== 'string' || note.length > 200))
    throw new InputError('Ghi chú tối đa 200 ký tự.');
  if (proof != null) {
    if (
      typeof proof !== 'string' ||
      proof.length > 280000 ||
      !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(proof)
    )
      throw new InputError('Minh chứng cần là ảnh JPEG tối đa 200 KB.');
    const encoded = proof.split(',')[1];
    const bytes = Buffer.from(encoded, 'base64');
    if (
      bytes.length > 200 * 1024 ||
      bytes.toString('base64').replace(/=+$/, '') !== encoded.replace(/=+$/, '') ||
      !bytes.subarray(-2).equals(Buffer.from([255, 217]))
    )
      throw new InputError('Minh chứng cần là ảnh JPEG tối đa 200 KB.');
  }
}

export function codStore(db) {
  db.exec(`
 CREATE TABLE IF NOT EXISTS cod_events(
   id INTEGER PRIMARY KEY,ref TEXT NOT NULL REFERENCES orders(ref),
   version INTEGER NOT NULL, type TEXT NOT NULL CHECK(type IN ('collect','remit','confirm')),
   amount INTEGER NOT NULL CHECK(amount>0 AND typeof(amount)='integer'),
   method TEXT NOT NULL CHECK(method IN ('cash','transfer')),
   note TEXT NOT NULL, proof TEXT, time TEXT NOT NULL, UNIQUE(ref,version)
 );
 CREATE TABLE IF NOT EXISTS order_reports(report INTEGER PRIMARY KEY REFERENCES reports(id));
 CREATE INDEX IF NOT EXISTS entries_ref ON entries(ref,report);
 `);
  // Only internally sourced reports are meaningful for a shipment.
  const base = `
 SELECT o.ref,o.driver,o.cod,o.updated AS date,
   (SELECT max(e.report) FROM entries e JOIN order_reports r ON r.report=e.report WHERE e.ref=o.ref
      AND json_array_length(e.payload, '$.ledger') > 0) AS report,
   count(c.id) AS version,
   coalesce(sum(c.amount) FILTER (WHERE c.type='collect'),0) AS collected,
   coalesce(sum(c.amount) FILTER (WHERE c.type='remit'),0) AS remitted,
   coalesce(sum(c.amount) FILTER (WHERE c.type='confirm'),0) AS received
 FROM orders o LEFT JOIN cod_events c ON c.ref=o.ref
 WHERE o.status='delivered' AND o.cod>0`;
  const match = db.prepare(`SELECT CASE WHEN p.lref IS NOT NULL THEN 'manual'
 ELSE json_extract(e.payload,'$.status') END AS status FROM entries e
 LEFT JOIN pairs p ON p.report=e.report AND p.lref=e.ref WHERE e.report=? AND e.ref=?`);
  const snapshot = (row) => {
    const { report, ...r } = row;
    return {
      ...r,
      customerDue: r.cod - r.collected,
      toRemit: r.collected - r.remitted,
      pending: r.remitted - r.received,
      debt: r.collected - r.received,
      reconciliation: report ? { id: report, status: match.get(report, r.ref).status } : null,
    };
  };
  const one = db.prepare(base + ' AND o.ref=? GROUP BY o.id');
  const all = db.prepare(base + ' GROUP BY o.id ORDER BY o.id DESC');
  function codDetail(ref) {
    const row = one.get(ref);
    if (!row) return null;
    const events = db
      .prepare(
        'SELECT id,type,amount,method,note,proof IS NOT NULL AS hasProof,time FROM cod_events WHERE ref=? ORDER BY id DESC',
      )
      .all(ref);
    return { ...snapshot(row), events };
  }
  function record(ref, body) {
    validate(body);
    const { type, amount, version, method, note, proof } = body;

    const row = codDetail(ref);
    if (!row) {
      if (!db.prepare('SELECT 1 FROM orders WHERE ref=?').get(ref)) return null;
      throw new Conflict('Chỉ ghi tiền cho đơn đã giao có COD.');
    }
    if (row.version !== version) throw new Conflict('Đơn đã thay đổi. Mở lại chi tiết trước khi ghi.');
    if (amount > row[limits.get(type)]) throw new Conflict('Số tiền vượt phần còn lại của đơn.');
    db.prepare(
      'INSERT INTO cod_events(ref,version,type,amount,method,note,proof,time) VALUES(?,?,?,?,?,?,?,?)',
    ).run(
      ref,
      version,
      type,
      amount,
      method,
      note?.trim() || '',
      proof || null,
      new Date().toISOString(),
    );
    return codDetail(ref);
  }
  return {
    record,
    codDetail,
    codList: () => all.all().map(snapshot),
    proof: (ref, id) =>
      db.prepare('SELECT proof FROM cod_events WHERE ref=? AND id=? AND proof IS NOT NULL').get(ref, id),
  };
}
