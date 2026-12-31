import { statuses, localTimestamp } from './rules.js';

const names = { collect: 'Thu từ khách', remit: 'Báo nộp tiền', confirm: 'Xác nhận thực nhận' };
const limits = { collect: 'customerDue', remit: 'toRemit', confirm: 'pending' };
const saveLabel = { collect: 'Ghi nhận thu tiền', remit: 'Lưu báo nộp', confirm: 'Ghi nhận tiền về' };
const money = (value) => value.toLocaleString('vi-VN') + ' ₫';
const total = (items, field) => items.reduce((sum, item) => sum + BigInt(item[field]), 0n);
export const filters = {
  customerDue: 'COD chưa ghi thu',
  toRemit: 'Cần nộp tiền',
  pending: 'Chờ xác nhận',
  debt: 'Có công nợ',
  done: 'Đã nhận đủ',
};
export function matches(r, key) {
  return !key || (key === 'done' ? r.received === r.cod : r[key] > 0);
}
export function financeUI({ btn, esc, link, table, tile, panel, title, popup, api }) {
  function dashboard(rows) {
    const fields = ['collected', 'remitted', 'received', 'toRemit', 'pending', 'debt'];
    const groups = new Map();
    for (const [index, row] of rows.entries()) {
      if (!groups.has(row.driver)) {
        const sums = Object.fromEntries(fields.map((field) => [field, 0n]));
        groups.set(row.driver, { driver: row.driver, index, sums });
      }
      const { sums } = groups.get(row.driver);
      for (const field of fields) sums[field] += BigInt(row[field]);
    }
    const byDriver = [...groups.values()].sort((a, b) => Number(b.sums.debt - a.sums.debt));
    return (
      title(
        'Công nợ shipper',
        'Công nợ = tiền shipper đã thu − tiền công ty xác nhận đã nhận.',
        btn('newReport', 'Tạo phiên đối soát', 'arrow-left-right', 'primary'),
      ) +
      `<div class="tiles">${tile('COD chưa ghi thu', money(total(rows, 'customerDue')), 'users', 'orange')}${tile('Shipper đã thu', money(total(rows, 'collected')), 'wallet', 'blue')}${tile('Công ty đã nhận', money(total(rows, 'received')), 'landmark', 'green')}${tile('Công nợ shipper', money(total(rows, 'debt')), 'clock', 'rose', 'Chờ xác nhận ' + money(total(rows, 'pending')))}</div>
   <article class="list drivers"><div class="bar"><h2>Tổng hợp theo shipper</h2><small>Chọn tên để lọc vận đơn</small></div>${table(['Shipper', 'Đã thu', 'Đã báo nộp', 'Công ty nhận', 'Chưa nộp', 'Chờ xác nhận', 'Công nợ'], byDriver.map(({ driver, index, sums }) => `<tr><td>${link('driver:' + index, driver)}</td>${fields.map((key) => `<td class="${key === 'debt' && sums[key] ? 'warn' : ''}">${money(sums[key])}</td>`).join('')}</tr>`).join(''))}</article>` +
      panel('Thu hộ theo vận đơn', filters)
    );
  }
  function render(items) {
    return table(
      ['Mã vận đơn', 'Shipper', 'COD dự kiến', 'Đã thu', 'Công ty nhận', 'Công nợ', 'Cần xử lý'],
      items
        .map(
          (r) =>
            `<tr><td>${link('cod:' + r.ref, r.ref)}</td><td>${esc(r.driver)}</td><td>${money(r.cod)}</td><td>${money(r.collected)}</td><td>${money(r.received)}</td><td>${money(r.debt)}</td><td>${r.pending ? '<span class="badge shipping">Chờ xác nhận</span>' : r.toRemit ? '<span class="badge pending">Cần nộp</span>' : r.customerDue ? '<span class="badge ledgerOnly">Chưa thu đủ</span>' : '<span class="badge matched">Đã nhận đủ</span>'}</td></tr>`,
        )
        .join(''),
    );
  }
  function inputs(max) {
    return `<label>Số tiền (VND)<input type="number" name="amount" min="1" step="1" max="${max}" value="${max}" required></label>
    <label>Phương thức<select name="method"><option value="cash">Tiền mặt</option><option value="transfer">Chuyển khoản</option></select></label>
    <label>Mã giao dịch / ghi chú<input name="note" maxlength="200" placeholder="Không bắt buộc"></label>
    <label>Ảnh minh chứng (tùy chọn)<input name="proof" type="file" accept="image/jpeg,image/png,image/webp"></label>`;
  }
  function delivery(o) {
    if (o.status !== 'shipping' || !o.cod) return '';
    return `<form id="delivery"><strong>Thanh toán COD</strong><div class="row"><label><input name="paid" type="radio" value="no" checked> Chưa thu</label><label><input name="paid" type="radio" value="yes"> Đã thu tiền</label></div>
   <fieldset hidden disabled>${inputs(o.cod)}</fieldset></form>`;
  }
  let current;
  async function detail(ref, isCurrent) {
    const r = await api('cod/' + ref);
    if (!isCurrent()) return;
    current = r;
    const rec = r.reconciliation;
    const values = {
      'COD dự kiến': r.cod,
      'COD chưa ghi thu': r.customerDue,
      'Shipper đã thu': r.collected,
      'Đã báo nộp': r.remitted,
      'Công ty nhận': r.received,
      'Chưa nộp': r.toRemit,
      'Chờ xác nhận': r.pending,
    };
    popup(
      ref + ' · Thu hộ COD',
      `<div class="balance"><span>${esc(r.driver)} · Công nợ</span><strong>${money(r.debt)}</strong></div>
  <dl>${Object.entries(values)
    .map(([k, v]) => `<dt>${k}</dt><dd>${money(v)}</dd>`)
    .join('')}</dl>
  <div class="row cod-actions">
   ${r.events.some((e) => e.type === 'confirm' && e.method === 'cash') ? '<a href="#cash" data-action="close">Sổ quỹ tiền mặt ↗</a>' : ''}
   ${r.events.some((e) => e.type === 'confirm' && e.method === 'transfer') ? '<a href="#bank" data-action="close">Ngân hàng giả lập ↗</a>' : ''}
  </div>
  ${Object.entries(r.channels || {})
    .map(
      ([key, item]) =>
        '<p>' +
        (key === 'cash' ? 'Phiên quỹ' : 'Ngân hàng giả lập') +
        ' gần nhất · <a data-action="close" href="#reports/' +
        item.id +
        '">' +
        esc(key === 'cash' && item.status === 'ledgerOnly' ? 'Chờ kiểm đếm' : statuses[item.status]) +
        ' ↗</a></p>',
    )
    .join('')}
  <p>Phiên CSV gần nhất · ${rec ? `<a href="#reports/${rec.id}" data-action="close">${statuses[rec.status]} ↗</a>` : 'Chưa có phiên nội bộ'}</p>
  <div class="row cod-actions">${Object.keys(limits)
    .filter((k) => r[limits[k]] > 0)
    .map((k) => btn('cash:' + k, names[k], '', k === 'confirm' ? 'primary' : ''))
    .join('')}</div>
  <h3>Lịch sử thu nộp</h3>${r.events.map((e) => `<div class="entry"><b>${names[e.type]} · ${money(e.amount)}</b><p>${e.method === 'cash' ? 'Tiền mặt' : 'Chuyển khoản'} · ${localTimestamp(e.time)}</p>${esc(e.note)} ${e.hasProof ? btn('proof:' + e.id, 'Xem ảnh', 'image', 'text') : ''}</div>`).join('') || '<p>Chưa ghi nhận khoản thu nào.</p>'}`,
    );
  }
  function form(type) {
    const max = current[limits[type]];
    popup(
      names[type] + ' · ' + current.ref,
      `<form id="cash" data-type="${type}"><p>${esc(current.driver)} · Tối đa ${money(max)}. ${type === 'confirm' ? 'Kế toán chỉ xác nhận sau khi đã kiểm tra tiền thực nhận.' : 'Có thể ghi nhận từng phần.'}</p>${inputs(max)}<div class="row">${btn('cod:' + current.ref, 'Quay lại')}<button class="primary">${saveLabel[type]}</button></div></form>`,
    );
  }
  async function payment(data) {
    let proof = null;
    if (data.proof?.size) {
      if (
        data.proof.size > 8 * 1024 * 1024 ||
        !['image/jpeg', 'image/png', 'image/webp'].includes(data.proof.type)
      )
        throw Error('Chọn ảnh PNG, JPEG hoặc WebP tối đa 8 MB.');
      const image = await createImageBitmap(data.proof);
      const canvas = document.createElement('canvas');
      const ratio = Math.min(1, 1100 / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * ratio));
      canvas.height = Math.max(1, Math.round(image.height * ratio));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      image.close();
      for (const quality of [0.85, 0.65, 0.45, 0.3]) {
        proof = canvas.toDataURL('image/jpeg', quality);
        if (proof.length <= 270000) break;
      }
      if (proof.length > 270000) throw Error('Ảnh sau nén vẫn quá lớn, vui lòng chọn ảnh nhỏ hơn.');
    }
    return { amount: Number(data.amount), method: data.method, note: data.note, proof };
  }
  async function submit(data, type) {
    const { ref, version } = current;
    await api('cod/' + ref, { type, version, ...(await payment(data)) });
  }
  async function showProof(target, id) {
    const result = await api('cod/' + current.ref + '/proof/' + id);
    const img = document.createElement('img');
    img.alt = 'Minh chứng thanh toán';
    img.src = result.proof;
    target.replaceWith(img);
  }
  return { dashboard, render, detail, delivery, form, payment, submit, showProof };
}
