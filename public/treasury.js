import { localDay } from './rules.js';

const sum = (items, key = 'amount') => items.reduce((value, r) => value + BigInt(r[key] ?? 0), 0n);
const state = (r) =>
  r.counted === null ? 'waiting' : r.counted === r.amount ? 'balanced' : 'difference';
const cashLabels = { waiting: 'Chờ kiểm đếm', balanced: 'Khớp quỹ', difference: 'Lệch quỹ' };
const bankLabels = { success: 'Thành công', failed: 'Thất bại' };
export function treasuryUI({ btn, esc, money, date, link, table, tile, panel, title, popup }) {
  function cashPage({ cash }) {
    const counted = cash.filter((r) => r.counted !== null);
    const delta = sum(counted) - sum(counted, 'counted');
    return (
      title(
        'Sổ quỹ tiền mặt',
        'Mỗi lần công ty xác nhận thực nhận bằng tiền mặt sẽ tạo một phiếu thu.',
        btn('settle:cash', 'Đối soát quỹ', 'scale', 'primary'),
      ) +
      `<div class="tiles">${tile('Tổng phiếu thu', money(sum(cash)), 'wallet', 'violet', cash.length + ' phiếu')}
   ${tile('Thực đếm', money(sum(counted, 'counted')), 'banknote', 'green', counted.length + ' phiếu đã kiểm')}
   ${tile('Lệch đã kiểm', money(delta), 'scale', 'orange', counted.filter((r) => state(r) === 'difference').length + ' phiếu lệch')}
   ${tile('Chờ kiểm đếm', cash.length - counted.length, 'clock', 'blue', money(sum(cash) - sum(counted)))}</div>
   <p class="notice">Chỉ kiểm đếm tiền mặt công ty đã nhận. Nếu thiếu phiếu, mở <a href="#cod">Công nợ shipper ↗</a> để kiểm tra phương thức thực nhận.</p>` +
      panel('Phiếu thu COD', cashLabels)
    );
  }
  function cashList(rows, filter, match) {
    const list = rows.filter(
      (r) => (!filter || state(r) === filter) && match([r.ref, r.driver, r.number].join(' ')),
    );
    const render = (items) =>
      table(
        ['Phiếu thu', 'Vận đơn', 'Shipper', 'Số tiền', 'Thực đếm', 'Chênh lệch', 'Trạng thái'],
        items
          .map(
            (r) =>
              `<tr><td>${r.number}<small>${date(r.date)}</small></td><td>${link('cod:' + r.ref, r.ref)}</td><td>${esc(r.driver)}</td><td>${money(r.amount)}</td>
    <td>${r.counted === null ? '—' : money(r.counted)}</td><td>${r.counted === null ? '—' : money(r.amount - r.counted)}</td>
    <td>${r.counted === null ? btn('count:' + r.id, 'Kiểm đếm', 'calculator') : r.amount === r.counted ? '<span class="badge matched">Đã khớp quỹ</span>' : '<span class="badge mismatch">Lệch quỹ</span>'}</td></tr>`,
          )
          .join(''),
      );
    return { list, render };
  }
  function countForm(row) {
    popup(
      'Kiểm đếm · ' + row.number,
      `<form id="count" data-event="${row.id}">
    <p>${row.ref} · ${esc(row.driver)} · Phiếu thu ${money(row.amount)}</p>
    <label>Tiền mặt thực đếm (VND)<input name="amount" type="number" step="1" min="0" max="999999999999" required></label>
    <p>Nhập 0 nếu không thấy tiền. Mỗi phiếu chỉ ghi một lần, hãy kiểm tra kỹ trước khi lưu.</p>
    <button class="primary">Lưu kiểm đếm</button></form>`,
    );
  }
  function bankPage({ transfers, bank }) {
    const success = bank.filter((t) => t.status === 'success');
    return (
      title(
        'Ngân hàng giả lập',
        'Chỉ mô phỏng giao dịch ghi có. Không chuyển tiền thật.',
        btn('deposit', 'Tạo giao dịch', 'plus') +
          btn('settle:sim', 'Đối soát ngân hàng', 'scale', 'primary'),
      ) +
      `<div class="tiles">${tile('Chuyển khoản đã nhận', money(sum(transfers)), 'wallet', 'violet', 'Theo công ty xác nhận')}
    ${tile('Sao kê giả lập', money(sum(success)), 'landmark', 'green', success.length + ' giao dịch thành công')}
    ${tile('Chênh lệch ròng', money(sum(transfers) - sum(success)), 'scale', 'orange')}
    ${tile('Giao dịch lỗi', bank.length - success.length, 'circle-alert', 'rose', 'Không tính vào sao kê')}</div>
    <article class="list drivers"><div class="bar"><h2>Chuyển khoản theo sổ công ty</h2><small>Đối chiếu theo mã vận đơn</small></div>
    ${table(['Vận đơn', 'Lần nhận cuối', 'Tổng đã nhận', ''], transfers.map((t) => `<tr><td>${link('cod:' + t.ref, t.ref)}</td><td>${date(t.date)}</td><td>${money(t.amount)}</td><td>${btn('deposit:' + t.ref, 'Mô phỏng', 'plus', 'text')}</td></tr>`).join(''))}</article>` +
      panel('Giao dịch giả lập', bankLabels)
    );
  }
  function bankList(rows, filter, match) {
    const list = rows.filter((r) => (!filter || r.status === filter) && match(r.ref + ' ' + r.code));
    const render = (items) =>
      table(
        ['Mã giao dịch', 'Ngày', 'Tham chiếu', 'Số tiền', 'Trạng thái'],
        items
          .map(
            (r) =>
              `<tr><td>${esc(r.code)}</td><td>${date(r.date)}</td><td>${esc(r.ref)}</td><td>${money(r.amount)}</td><td><span class="badge ${r.status === 'success' ? 'matched' : 'mismatch'}">${bankLabels[r.status]}</span></td></tr>`,
          )
          .join(''),
      );
    return { list, render };
  }
  function depositForm(ref = '') {
    popup(
      'Giao dịch giả lập',
      `<form id="deposit">
  <p>Dùng mã giao dịch mới cho mỗi lần thử. Hai giao dịch thành công cùng mã vận đơn sẽ được báo trùng.</p>
  <label>Mã giao dịch<input name="code" required maxlength="64" value="GD${Date.now()}"></label>
  <label>Mã vận đơn / tham chiếu<input name="ref" maxlength="64" placeholder="FS10192" value="${esc(ref)}" required></label>
  <label>Số tiền (VND)<input name="amount" type="number" min="1" step="1" max="999999999999" required></label>
  <label>Ngày giao dịch<input type="date" name="date" value="${localDay()}" required></label>
  <label>Trạng thái<select name="status"><option value="success">Thành công</option><option value="failed">Thất bại</option></select></label>
  <button class="primary">Ghi giao dịch</button></form>`,
    );
  }
  return { cashPage, cashList, countForm, bankPage, bankList, depositForm };
}
