export const stages = {
  pending: 'Chờ lấy hàng',
  shipping: 'Đang giao',
  delivered: 'Đã giao',
  returned: 'Hoàn hàng',
  cancelled: 'Đã hủy',
};
export const moves = { pending: ['shipping', 'cancelled'], shipping: ['delivered', 'returned'] };
export const statuses = {
  matched: 'Khớp tự động',
  manual: 'Khớp thủ công',
  mismatch: 'Lệch tiền',
  duplicate: 'Trùng mã',
  ledgerOnly: 'Chỉ có trong sổ',
  bankOnly: 'Chỉ có sao kê',
};
const vietnamTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
export const localTimestamp = (value) => vietnamTime.format(new Date(value));
export const localDay = (date = new Date()) =>
  date.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
export function searchMatcher(query) {
  const fold = (text) => text.normalize('NFD').toLowerCase().replace(/\p{M}/gu, '').replaceAll('đ', 'd');
  const needle = fold(query.trim());
  return (text) => fold(text).includes(needle);
}

export function eligible(a, b) {
  return (
    a?.status === 'ledgerOnly' &&
    b?.status === 'bankOnly' &&
    a.left === b.right &&
    Math.abs(Date.parse(a.ledger[0].date) - Date.parse(b.bank[0].date)) <= 3 * 86400000
  );
}
