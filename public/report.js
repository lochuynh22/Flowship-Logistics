import { statuses } from './rules.js';

export function summary(rows) {
  const matched = rows.filter((row) => ['matched', 'manual'].includes(row.status)).length;
  const absolute = rows.reduce((total, row) => total + BigInt(Math.abs(row.delta)), 0n);
  return {
    matched,
    open: rows.length - matched,
    absolute: absolute > BigInt(Number.MAX_SAFE_INTEGER) ? absolute : Number(absolute),
  };
}
function cell(value) {
  if (typeof value === 'number') return String(value);
  const text = /^\s*[=+@-]/.test(value) ? "'" + value : value;
  return '"' + text.replaceAll('"', '""') + '"';
}
export function exportCsv(rows) {
  const result = [
    ['Nhóm', 'Trạng thái', 'Nguồn', 'Ngày', 'Mã', 'Số tiền VND', 'Diễn giải', 'Thời điểm ghép'],
  ];
  rows.forEach((row, i) => {
    for (const source of ['ledger', 'bank']) {
      for (const item of row[source])
        result.push([
          i + 1,
          statuses[row.status],
          source === 'ledger' ? 'Sổ' : 'Sao kê',
          item.date,
          item.reference,
          item.amount,
          item.description,
          row.confirmed || '',
        ]);
    }
  });
  return '\uFEFF' + result.map((line) => line.map(cell).join(',')).join('\r\n');
}
