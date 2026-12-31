import { statuses } from './rules.js';

export function ledgerTotal(entries) {
  return entries.reduce((total, entry) => total + BigInt(entry.amount), 0n);
}

export function summary(rows) {
  const matched = rows.filter((row) => ['matched', 'manual'].includes(row.status)).length;
  const absolute = rows.reduce((total, row) => total + BigInt(Math.abs(row.delta)), 0n);
  return {
    matched,
    open: rows.length - matched,
    absolute: absolute > BigInt(Number.MAX_SAFE_INTEGER) ? absolute : Number(absolute),
  };
}
export function reportStatuses(channel) {
  if (channel !== 'cash') return statuses;
  return {
    ...statuses,
    matched: 'Đã khớp quỹ',
    ledgerOnly: 'Chờ kiểm đếm',
    bankOnly: 'Chỉ có kiểm đếm',
  };
}

function cell(value) {
  if (typeof value === 'number') return String(value);
  const text = /^\s*[=+@-]/.test(value) ? "'" + value : value;
  return '"' + text.replaceAll('"', '""') + '"';
}
export function exportCsv(rows, channel) {
  const labels = reportStatuses(channel);
  const result = [
    ['Nhóm', 'Trạng thái', 'Nguồn', 'Ngày', 'Mã', 'Số tiền VND', 'Diễn giải', 'Thời điểm ghép'],
  ];
  rows.forEach((row, i) => {
    for (const source of ['ledger', 'bank']) {
      for (const item of row[source])
        result.push([
          i + 1,
          labels[row.status],
          channel === 'cash'
            ? source === 'ledger'
              ? 'Phiếu thu'
              : 'Kiểm đếm'
            : source === 'ledger'
              ? 'Sổ'
              : channel === 'sim'
                ? 'Sao kê giả lập'
                : 'Sao kê',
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
