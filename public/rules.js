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
export const localDay = (date = new Date()) =>
  date.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
export function eligible(a, b) {
  return (
    a?.status === 'ledgerOnly' &&
    b?.status === 'bankOnly' &&
    a.left === b.right &&
    Math.abs(Date.parse(a.ledger[0].date) - Date.parse(b.bank[0].date)) <= 3 * 86400000
  );
}
