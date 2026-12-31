import { parse } from 'csv-parse/sync';

export class InputError extends Error {}

function safe(value, label) {
  if (!Number.isSafeInteger(value)) throw new InputError(label + ': số tiền vượt giới hạn chính xác.');
  return value;
}

export function isCalendarDate(date) {
  return (
    typeof date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0, 10) === date
  );
}

export function readCsv(text, label) {
  const reject = (message) => {
    throw new InputError(label + ': ' + message);
  };
  if (typeof text !== 'string') reject('Chưa chọn tệp CSV.');
  let records;
  try {
    records = parse(text, { bom: true, trim: true, skip_empty_lines: true, max_record_size: 4096 });
  } catch {
    reject('CSV không hợp lệ. Kiểm tra dấu phẩy, dấu nháy và số cột.');
  }
  const [header, ...lines] = records;
  if (!lines.length || lines.length > 10000) reject('Cần từ 1 đến 10.000 giao dịch.');
  if (
    new Set(header).size !== header.length ||
    !['date', 'reference', 'amount'].every((key) => header.includes(key))
  )
    reject('Cần các cột date, reference, amount và không lặp tên cột.');
  return lines.map((line, i) => {
    const get = (key) => line[header.indexOf(key)]?.trim() ?? '';
    const date = get('date'),
      reference = get('reference'),
      amount = get('amount');
    const row = 'Giao dịch ' + (i + 1);
    if (!isCalendarDate(date)) reject(row + ' sai ngày YYYY-MM-DD.');
    if (!reference || reference.length > 100 || /[\x00-\x1f]/.test(reference))
      reject(row + ' có mã không hợp lệ.');
    if (!/^[+-]?\d+$/.test(amount)) reject(row + ' cần số nguyên VND, không có dấu phân cách.');
    return { reference, date, amount: safe(Number(amount), label), description: get('description') };
  });
}

export function reconcile(ledgerCsv, bankCsv) {
  return reconcileEntries(readCsv(ledgerCsv, 'Sổ nội bộ'), readCsv(bankCsv, 'Sao kê'));
}
export function reconcileEntries(ledgerCsv, bankCsv) {
  const groups = new Map();
  const totals = { ledger: 0, bank: 0 };
  for (const [side, text, label] of [
    ['ledger', ledgerCsv, 'Sổ nội bộ'],
    ['bank', bankCsv, 'Sao kê'],
  ]) {
    for (const entry of text) {
      const ref = entry.reference.toUpperCase();
      if (!groups.has(ref)) groups.set(ref, { ref, ledger: [], bank: [] });
      groups.get(ref)[side].push(entry);
      totals[side] = safe(totals[side] + entry.amount, label);
    }
  }
  totals.delta = safe(totals.ledger - totals.bank, 'Chênh lệch');
  const rows = Array.from(groups.values(), (group) => {
    const { ledger, bank } = group;
    const sum = (entries) => entries.reduce((n, e) => safe(n + e.amount, group.ref), 0);
    const left = sum(ledger),
      right = sum(bank);
    const delta = safe(left - right, group.ref);
    let status;
    if (ledger.length > 1 || bank.length > 1) status = 'duplicate';
    else if (!ledger.length) status = 'bankOnly';
    else if (!bank.length) status = 'ledgerOnly';
    else status = delta === 0 ? 'matched' : 'mismatch';
    return { ...group, left, right, delta, status };
  });
  return { totals, rows };
}
