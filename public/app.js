import { treasuryUI } from './treasury.js';
import { financeUI, matches, filters } from './cod.js';
import { stages, moves, localDay, localTimestamp, searchMatcher, eligible } from './rules.js';
import { summary, exportCsv, ledgerTotal, reportStatuses } from './report.js';
const $ = (s) => document.querySelector(s);
const root = $('#app'),
  dialog = $('dialog');
const esc = (x) =>
  String(x ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const icon = (id) => `<svg class="icon" aria-hidden="true"><use href="/icons.svg#${id}"/></svg>`;
const money = (n) => n.toLocaleString('vi-VN') + ' ₫';
const date = (d) => d.slice(0, 10).split('-').reverse().join('/');
const day = (n) => localDay(new Date(Date.now() - 86400000 * n));
const btn = (a, label, i = '', cls = '') =>
  `<button type="button" data-action="${a}" class="${cls}">${i ? icon(i) : ''}${label}</button>`;
const badge = (k) => `<span class="badge ${k}">${stages[k] || reportLabels()[k]}</span>`;
const options = (obj) =>
  Object.entries(obj)
    .map(([key, value]) => `<option value="${key}">${value}</option>`)
    .join('');
const pages = {
  home: ['layout-dashboard', 'Tổng quan'],
  orders: ['package', 'Vận đơn'],
  ledger: ['wallet', 'Sổ thu hộ'],
  cod: ['hand-coins', 'Công nợ shipper'],
  cash: ['banknote', 'Sổ quỹ tiền mặt'],
  bank: ['landmark', 'Ngân hàng giả lập'],
  reports: ['arrow-left-right', 'Đối soát'],
  history: ['history', 'Lịch sử'],
};
let page,
  funds,
  codRows = [],
  orders = [],
  ledger = [],
  reports = [],
  report,
  period = 7,
  index = 0,
  selectedDriver = null,
  query = '',
  filter = '',
  demo = false,
  version = 0,
  timer;
async function api(path, data) {
  const response = await fetch(
    '/api/' + path,
    data
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }
      : {},
  );
  if (response.status === 413) throw Error('Yêu cầu quá lớn. Hãy giảm dung lượng tệp.');
  let result;
  try {
    result = await response.json();
  } catch {
    throw Error('Máy chủ trả về dữ liệu không hợp lệ (HTTP ' + response.status + ').');
  }
  if (!response.ok) throw Error(result?.error || 'Yêu cầu thất bại (HTTP ' + response.status + ').');
  return result;
}
function notify(message) {
  clearTimeout(timer);
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  timer = setTimeout(() => ($('#toast').hidden = true), 3000);
}
let dialogRevision = 0;
dialog.addEventListener('close', () => {
  if (!dialog.open) dialogRevision++;
});
function popup(title, body) {
  dialogRevision++;
  dialog.innerHTML = `<div class="modalhead"><h2 id="dialog-title" tabindex="-1">${title}</h2>${btn('close', '', 'x', 'square')}</div>${body}<div role="alert"></div>`;
  dialog.querySelector('.square').ariaLabel = 'Đóng';
  if (dialog.open) $('#dialog-title').focus();
  else dialog.showModal();
}
const title = (name, sub, actions) =>
  `<div class="title"><div><h1>${name}</h1><p>${sub}</p></div><div class="row">${actions}</div></div>`;
const createOrder = () => btn('newOrder', 'Tạo vận đơn', 'plus', 'primary');
const createReport = () => btn('newReport', 'Tạo phiên', 'plus', 'primary');
function tile(label, value, ico, color, foot = '') {
  return `<div class="tile"><div class="row"><i class="${color}">${icon(ico)}</i>${label}</div><strong>${value}</strong>${foot ? `<small>${foot}</small>` : ''}</div>`;
}
function chart() {
  const days = Array.from({ length: period }, (_, i) => day(period - 1 - i));
  const series = ['created', 'updated'].map((k) =>
    days.map(
      (d) => orders.filter((o) => o[k] === d && (k === 'created' || o.status === 'delivered')).length,
    ),
  );
  const step = Math.max(1, Math.ceil(Math.max(...series.flat()) / 4));
  const x = (i) => 34 + (i * 528) / (period - 1),
    y = (n) => 175 - (n * 38) / step;
  const grid = Array.from(
    { length: 5 },
    (_, i) =>
      `<path stroke="#e5e8f0" stroke-dasharray="4 4" d="M34 ${y(i * step)}H562"/><text x="4" y="${y(i * step) + 4}">${i * step}</text>`,
  ).join('');
  const lines = series
    .map((data, k) => {
      const color = ['#574eed', '#0eb491'][k];
      const path = data.reduce(
        (s, n, i) =>
          i
            ? s + ` C${x(i - 0.55)} ${y(data[i - 1])} ${x(i - 0.45)} ${y(n)} ${x(i)} ${y(n)}`
            : `M34 ${y(n)}`,
        '',
      );
      return `<linearGradient id="g${k}" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".15"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient><path d="${path}V175H34Z" fill="url(#g${k})"/><path d="${path}" stroke="${color}" stroke-width="3" fill="none"/>${data.map((n, i) => `<circle cx="${x(i)}" cy="${y(n)}" r="4" fill="${color}" stroke="white" stroke-width="2"><title>${date(days[i])} · ${k ? 'Đã giao' : 'Đơn tạo'}: ${n}</title></circle>`).join('')}`;
    })
    .join('');
  return `<article><div class="spread"><h2>Biến động vận đơn</h2><select id="period" aria-label="Khoảng thời gian"><option value="7">7 ngày qua</option><option value="14" ${period === 14 ? 'selected' : ''}>14 ngày qua</option></select></div><div class="legend"><span>Đơn tạo mới</span><span>Đã giao</span></div><svg class="chart" viewBox="0 0 585 210">${grid}${lines}${days.map((d, i) => `<text x="${x(i)}" y="203" text-anchor="middle">${date(d).slice(0, 5)}</text>`).join('')}</svg></article>`;
}
function donut() {
  let total = 0;
  const groups = [
    ['delivered', '#14b896'],
    ['shipping', '#594fee'],
    ['pending', '#f9b344'],
    ['returned', '#fa7284'],
    ['cancelled', '#adb5c5'],
  ];
  const parts = groups.map(([key, c]) => {
    const n = orders.filter((x) => x.status === key).length;
    const start = total;
    total += (n * 100) / (orders.length || 1);
    return {
      n,
      c,
      key,
      arc: `${c} ${start}% ${Math.max(start, total - 0.65)}%,white ${Math.max(start, total - 0.65)}% ${total}%`,
    };
  });
  return `<article class="distribution"><h2>Trạng thái vận đơn</h2><div class="ring" style="background:${total ? 'conic-gradient(' + parts.map((x) => x.arc).join(',') + ')' : '#eee'}"><div><b>${orders.length}</b>Vận đơn</div></div><div class="keys">${parts.map((x) => `<div><em style="background:${x.c}"></em>${stages[x.key]}<b>${x.n}</b></div>`).join('')}</div></article>`;
}
function home() {
  const count = (s) => orders.filter((o) => o.status === s).length;
  return (
    title('Tổng quan vận hành', 'Theo dõi vận đơn và dòng tiền thu hộ.', createOrder()) +
    `<div class="tiles">${tile('Tổng vận đơn', orders.length, 'package', 'violet')}${tile('Đang giao', count('shipping'), 'truck', 'blue')}${tile('Đã giao', count('delivered'), 'circle-check', 'green')}${tile('COD đã giao', money(ledgerTotal(ledger)), 'wallet', 'orange')}</div><div class="graphs">${chart()}${donut()}</div>
 <article class="list"><div class="bar"><h2>Vận đơn gần đây</h2><a href="#orders">Xem tất cả ${icon('arrow-right')}</a></div>${orderTable(orders.slice(0, 5))}</article>`
  );
}
const table = (headers, body) =>
  body
    ? `<div class="scroll"><table><thead><tr>${headers.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`
    : '<div class="empty">Chưa có dữ liệu phù hợp.</div>';
const link = (action, text) => btn(action, esc(text), '', 'text');
const treasury = treasuryUI({ btn, esc, money, date, link, table, tile, panel, title, popup });
const leftLabel = () =>
  report?.channel === 'cash' ? 'Phiếu thu' : report?.channel === 'sim' ? 'Công ty nhận' : 'Sổ nội bộ';
const rightLabel = () =>
  report?.channel === 'cash' ? 'Kiểm đếm' : report?.channel === 'sim' ? 'Sao kê giả lập' : 'Sao kê';
const reportLabels = () => reportStatuses(report?.channel);
const finance = financeUI({ btn, esc, link, table, tile, panel, title, popup, api });
const orderTable = (items) =>
  table(
    ['Mã vận đơn', 'Người nhận', 'Điểm đến', 'COD', 'Trạng thái', 'Ngày tạo'],
    items
      .map(
        (o) =>
          `<tr><td>${link('order:' + o.ref, o.ref)}</td><td>${esc(o.recipient)}</td><td class="cut">${esc(o.address)}</td><td>${money(o.cod)}</td><td>${badge(o.status)}</td><td>${date(o.created)}</td></tr>`,
      )
      .join(''),
  );
function panel(label, choices) {
  return `<article class="list"><div class="bar"><h2>${label}</h2><div class="row"><label class="search">${icon('search')}<input id="search" type="search" placeholder="Tìm kiếm…" aria-label="Tìm kiếm"></label>${choices ? `<select id="filter" aria-label="Trạng thái"><option value="">Tất cả trạng thái</option>${options(choices)}</select>` : ''}</div></div><div id="results"></div></article>`;
}
function labelCells() {
  for (const table of document.querySelectorAll('table')) {
    const headers = Array.from(table.querySelectorAll('th'), (el) => el.textContent);
    for (const row of table.tBodies[0].rows)
      Array.from(row.cells).forEach((cell, i) => (cell.dataset.label = headers[i]));
  }
}
function renderList() {
  queueMicrotask(labelCells);
  const textMatch = searchMatcher(query);
  let list, render;
  if (page === 'cash') ({ list, render } = treasury.cashList(funds.cash, filter, textMatch));
  else if (page === 'bank') ({ list, render } = treasury.bankList(funds.bank, filter, textMatch));
  else if (page === 'cod') {
    list = codRows.filter(
      (r) =>
        matches(r, filter) &&
        (selectedDriver === null ? textMatch(r.ref + ' ' + r.driver) : r.driver === selectedDriver),
    );
    render = finance.render;
  } else if (page === 'orders') {
    list = orders.filter(
      (o) =>
        (!filter || filter === o.status) &&
        textMatch([o.ref, o.recipient, o.phone, o.address, o.driver].join(' ')),
    );
    render = orderTable;
  } else if (page === 'reports') {
    list = report.rows.filter(
      (r) =>
        (!filter ||
          filter === r.status ||
          (filter === 'open' && !['matched', 'manual'].includes(r.status))) &&
        textMatch(
          [r.ref, ...r.ledger.concat(r.bank).flatMap((x) => [x.reference, x.description])].join(' '),
        ),
    );
    render = (items) =>
      table(
        ['Mã tham chiếu', leftLabel(), rightLabel(), 'Chênh lệch', 'Trạng thái', ''],
        items
          .map(
            (r) =>
              `<tr><td>${link('detail:' + report.rows.indexOf(r), r.ref)}${report.channel === 'cash' ? '<small>' + esc(r.ledger[0].description) + '</small>' : r.status === 'manual' ? '<small>' + esc(r.bank[0].reference) + '</small>' : ''}</td><td>${r.ledger.length ? money(r.left) : '—'}</td><td>${r.bank.length ? money(r.right) : '—'}</td><td class="${r.delta ? 'warn' : ''}">${money(r.delta)}</td><td>${badge(r.status)}</td><td>${btn('detail:' + report.rows.indexOf(r), 'Chi tiết', 'chevron-right', 'text')}</td></tr>`,
          )
          .join(''),
      );
  } else if (page === 'ledger') {
    list = ledger.filter((o) => textMatch(o.reference));
    render = (items) =>
      table(
        ['Mã vận đơn', 'Ngày giao', 'Tiền thu hộ'],
        items
          .map(
            (o) =>
              `<tr><td>${link('cod:' + o.reference, o.reference)}</td><td>${date(o.date)}</td><td>${money(o.amount)}</td></tr>`,
          )
          .join(''),
      );
  } else {
    list = reports.filter((r) => textMatch(r.name));
    render = (items) =>
      table(
        ['Phiên', 'Thời gian tạo', ''],
        items
          .map(
            (r) =>
              `<tr><td>${esc(r.name)}</td><td>${localTimestamp(r.created)}</td><td><a href="#reports/${r.id}">Xem kết quả →</a></td></tr>`,
          )
          .join(''),
      );
  }
  const end = Math.ceil(list.length / 10);
  $('#results').innerHTML =
    render(list.slice(index * 10, index * 10 + 10)) +
    `<footer>${list.length} kết quả ${end > 1 ? `<div class="row">${index ? btn('prev', 'Trước') : ''} ${index + 1} / ${end} ${index < end - 1 ? btn('next', 'Sau') : ''}</div>` : ''}</footer>`;
}
function reconciliation() {
  const head = title(
    'Đối soát dòng tiền',
    report
      ? esc(report.name) + ' · ' + localTimestamp(report.created)
      : 'Đối chiếu tiền thu hộ với sao kê ngân hàng.',
    (report ? btn('export', 'Xuất CSV', 'download') : '') + createReport(),
  );
  if (!report)
    return (
      head +
      '<article class="empty"><h2>Chưa có phiên đối soát</h2><p>Tạo phiên với sổ thu hộ hoặc nhập hai tệp CSV.</p></article>'
    );
  const { matched, open, absolute } = summary(report.rows);
  return (
    head +
    (report.channel
      ? '<p class="notice">' +
        (report.channel === 'cash'
          ? 'Phiếu thu tiền mặt so với số thủ quỹ thực đếm.'
          : 'Chuyển khoản công ty đã nhận so với giao dịch giả lập thành công.') +
        ' Phiên đã lưu, tạo phiên mới sau khi cập nhật.</p>'
      : '<p class="notice">Phiên đối soát sao kê đã lưu. Kiểm tra tiền mặt ở <a href="#cash">Sổ quỹ tiền mặt</a> hoặc thử <a href="#bank">Ngân hàng giả lập</a>.</p>') +
    `<div class="tiles">${tile(leftLabel(), money(report.totals.ledger), 'book-open', 'violet')}${tile(rightLabel(), money(report.totals.bank), 'landmark', 'blue')}${tile('Chênh lệch ròng', money(report.totals.delta), 'scale', 'orange', 'Tổng lệch tuyệt đối: ' + money(absolute))}${tile('Cần kiểm tra', open, 'scan-search', 'rose', matched + ' nhóm đã khớp')}</div>` +
    panel('Chi tiết đối soát', { open: 'Cần kiểm tra', ...reportLabels() })
  );
}

// Concurrent navigation on first visit must share the request that sets the demo cookie.
let pendingConfig;
function loadConfig() {
  pendingConfig ??= api('config').finally(() => {
    pendingConfig = undefined;
  });
  return pendingConfig;
}

async function load() {
  const revision = ++version;
  const [route, id, ...extra] = location.hash.slice(1).split('/');
  const key = Object.hasOwn(pages, route) ? route : 'home';
  try {
    if (key === 'reports' && (extra.length || (id && !/^[1-9]\d*$/.test(id))))
      throw Error('Đường dẫn phiên đối soát không hợp lệ.');
    const config = await loadConfig();
    if (revision !== version) return;
    const paths = {
      home: ['orders', 'ledger'],
      orders: ['orders'],
      ledger: ['ledger'],
      cod: ['cod'],
      bank: ['treasury'],
      cash: ['treasury'],
      history: ['reports'],
      reports: id ? [] : ['reports'],
    };
    const entries = await Promise.all(paths[key].map(async (path) => [path, await api(path)]));
    if (revision !== version) return;
    const data = Object.fromEntries(entries);
    const reportId = id || data.reports?.[0]?.id;
    const current = key === 'reports' && reportId ? await api('reports/' + reportId) : null;
    if (revision !== version) return;
    orders = data.orders ?? [];
    ledger = data.ledger ?? [];
    reports = data.reports ?? [];
    funds = data.treasury;
    codRows = data.cod ?? [];
    demo = config.demo;
    report = current;
    page = key;
    selectedDriver = null;
    filter = query = '';
    index = 0;
    $('nav').innerHTML = Object.entries(pages)
      .map(
        ([k, [i, label]]) =>
          (k === 'home' ? '<small>Vận hành</small>' : k === 'ledger' ? '<small>Tài chính</small>' : '') +
          `<a href="#${k}" class="${key === k ? 'active' : ''}">${icon(i)}${label}</a>`,
      )
      .join('');
    $('#workspace').innerHTML = config.online
      ? '<strong>Bản demo riêng</strong><p>Dữ liệu gắn với trình duyệt này. Chỉ dùng thông tin mẫu.</p>'
      : `<strong>${demo ? 'Dữ liệu mẫu' : 'Sổ làm việc'}</strong><p>${demo ? 'Tách riêng với sổ làm việc.' : 'Lưu trên máy tính này.'}</p><a href="http://127.0.0.1:${Number(location.port) + (demo ? -1 : 1)}" target="_blank" rel="noopener">${demo ? 'Mở sổ làm việc' : 'Mở bản mẫu'} ${icon('arrow-up-right')}</a>`;
    $('#crumb').innerHTML =
      `<span>Flowship</span>${icon('chevron-right')}${pages[key][1]} ${demo ? '<b class="demo">Dữ liệu mẫu</b>' : ''}`;
    if (key === 'home') {
      root.innerHTML = home();
      labelCells();
    }
    if (key === 'cod') {
      root.innerHTML = finance.dashboard(codRows);
      labelCells();
    }
    if (key === 'orders')
      root.innerHTML =
        title('Quản lý vận đơn', 'Nhấn mã vận đơn để cập nhật tiến trình giao hàng.', createOrder()) +
        panel('Danh sách vận đơn', stages);
    if (key === 'ledger')
      root.innerHTML =
        title(
          'Sổ thu hộ COD',
          'Các khoản dự kiến từ đơn đã giao, chưa trừ phí.',
          btn('ledgerCsv', 'Xuất sổ', 'download') + createReport(),
        ) + panel('Sổ thu hộ · ' + money(ledgerTotal(ledger)));
    if (key === 'cash') root.innerHTML = treasury.cashPage(funds);
    if (key === 'bank') root.innerHTML = treasury.bankPage(funds);
    if (key === 'history')
      root.innerHTML =
        title('Lịch sử đối soát', 'Mở lại kết quả và các cặp đã xác nhận.', createReport()) +
        panel('Các phiên đã lưu');
    if (key === 'reports') root.innerHTML = reconciliation();
    if ($('#results')) renderList();
    $('#demo-notice').hidden = !config.online;
  } catch (e) {
    if (revision !== version) return;
    root.innerHTML =
      '<p class="warn" role="alert">' + esc(e.message) + '</p><div class="row">' +
      btn('retry', 'Thử lại', 'refresh-cw') +
      (key === 'reports' ? '<a href="#history">Mở lịch sử đối soát</a>' : '') +
      '</div>';
  }
}
function orderForm() {
  popup(
    'Tạo vận đơn',
    `<form id="shipment">
 <label>Người nhận<input required maxlength="100" name="recipient"></label>
 <label>Số điện thoại<input type="tel" pattern="0[0-9]{9}" placeholder="10 chữ số" name="phone" required></label>
 <label>Địa chỉ giao hàng<input required maxlength="200" name="address"></label>
 <label>Nhân viên giao hàng<input required maxlength="100" name="driver"></label>
 <label>Thu hộ COD (VND)<input name="cod" type="number" min="0" max="999999999999" required value="0"></label>
 <button class="primary">Lưu vận đơn</button></form>`,
  );
}
async function readStatement(file) {
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw Error(file.name + ' không phải UTF-8. Hãy lưu lại dưới dạng CSV UTF-8.');
  }
}

function reportForm() {
  popup(
    'Tạo phiên đối soát',
    `<form id="import">
 <label>Tên phiên<input name="name" maxlength="100" required value="COD ${date(day(0))}"></label>
 <label>Nguồn đối soát<select name="source"><option value="orders">COD dự kiến trừ tiền mặt · sao kê CSV</option><option value="cash">Tiền mặt · phiếu thu và kiểm đếm</option><option value="sim">Chuyển khoản · ngân hàng giả lập</option><option value="csv">Nhập hai tệp CSV</option></select></label><div id="files">
 <div id="range" class="row"><label>Từ ngày<input type="date" name="from"></label><label>Đến ngày<input type="date" name="to"></label></div>
 <label id="external" hidden>Sổ nội bộ<input name="ledger" disabled type="file" accept=".csv"></label>
 <label>Sao kê ngân hàng<input name="bank" type="file" accept=".csv" required></label>
 <p>CSV UTF-8, phân cách bằng dấu phẩy. Cột date (YYYY-MM-DD), reference (mã), amount (VND, chi ghi âm), description (tùy chọn). Chọn cùng kỳ và tài khoản.</p>
 <div class="row"><a href="/ledger.csv" download>Sổ mẫu ↓</a><a href="/bank.csv" download>Sao kê mẫu ↓</a></div></div><p id="channelHint" hidden>Phiên này dùng toàn bộ dữ liệu đang có trong kênh đã chọn.</p>
 <button class="primary">Chạy đối soát</button></form>`,
  );
}
function orderDetail(ref) {
  const o = orders.find((item) => item.ref === ref);
  const labels = {
    shipping: 'Bắt đầu giao',
    delivered: 'Xác nhận đã giao',
    returned: 'Hoàn hàng',
    cancelled: 'Hủy đơn',
  };
  popup(
    ref,
    `${badge(o.status)}<dl>${Object.entries({
      'Người nhận': o.recipient,
      'Điện thoại': o.phone,
      'Địa chỉ': o.address,
      'Nhân viên': o.driver,
      COD: money(o.cod),
      'Cập nhật': date(o.updated),
    })
      .map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`)
      .join('')}</dl>
 ${finance.delivery(o)}${o.status === 'delivered' && o.cod ? btn('cod:' + ref, 'Quản lý thu hộ', 'wallet', 'primary') : ''} <div class="row">${(moves[o.status] || []).map((s, i) => btn('move:' + ref + ':' + s, labels[s], '', i ? '' : 'primary')).join('')}</div>`,
  );
}
function detail(i) {
  const r = report.rows[i];
  const entries = (name, items) =>
    `<h3>${name}</h3>${items.map((x) => `<div class="entry"><b>${esc(x.reference)}</b> · ${date(x.date)} · ${money(x.amount)}<p>${esc(x.description)}</p></div>`).join('') || '<p>Không có dòng tương ứng.</p>'}`;
  const left = r.status === 'ledgerOnly';
  const possible = report.channel
    ? []
    : report.rows.map((x, j) => ({ x, j })).filter(({ x }) => (left ? eligible(r, x) : eligible(x, r)));
  popup(
    'Chi tiết đối soát',
    badge(r.status) +
      entries(leftLabel(), r.ledger) +
      entries(rightLabel(), r.bank) +
      (r.confirmed ? '<p>Đã xác nhận ' + localTimestamp(r.confirmed) + '</p>' : '') +
      (possible.length
        ? `<form id="pair" data-index="${i}"><label>Gợi ý cùng số tiền, lệch tối đa 3 ngày<select name="candidate" required>${possible.length > 1 ? '<option value="">Chọn giao dịch</option>' : ''}${possible
            .map(({ x, j }) => {
              const item = left ? x.bank[0] : x.ledger[0];
              return `<option value="${j}">${esc(x.ref)} · ${date(item.date)} · ${money(item.amount)} · ${esc(item.description)}</option>`;
            })
            .join('')}</select></label><button class="primary">Xác nhận ghép</button></form>`
        : report.channel
          ? '<p>Đối chiếu đúng mã trong phiên đã lưu. Cập nhật tại <a data-action="close" href="#' +
            (report.channel === 'cash' ? 'cash' : 'bank') +
            '">' +
            (report.channel === 'cash' ? 'Sổ quỹ tiền mặt' : 'Ngân hàng giả lập') +
            '</a> rồi tạo phiên mới.</p>'
          : ['ledgerOnly', 'bankOnly'].includes(r.status)
            ? '<p>Không có giao dịch đủ điều kiện ghép.</p>'
            : ''),
  );
}
function download(name, content) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  a.download = name + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
function fail(e) {
  if (dialog.open) dialog.querySelector('[role=alert]').textContent = e.message;
  else notify(e.message);
}
document.addEventListener('click', async (e) => {
  const target = e.target.closest('[data-action]');
  if (!target) return;
  const [action, id, state] = target.dataset.action.split(':');
  try {
    if (action === 'retry') {
      target.disabled = true;
      await load();
    }
    if (action === 'close') dialog.close();
    if (action === 'count') treasury.countForm(funds.cash.find((r) => r.id === Number(id)));
    if (action === 'deposit') treasury.depositForm(id);
    if (action === 'settle') {
      target.disabled = true;
      const result = await api('reports', {
        source: id,
        name: (id === 'cash' ? 'Kiểm quỹ tiền mặt' : 'Ngân hàng giả lập') + ' · ' + date(day(0)),
      });
      location.hash = 'reports/' + result.id;
    }
    if (action === 'newOrder') orderForm();
    if (action === 'newReport') reportForm();
    if (action === 'cod') {
      const request = ++dialogRevision;
      const screen = version;
      const isCurrent = () => request === dialogRevision && screen === version;
      try {
        await finance.detail(id, isCurrent);
      } catch (error) {
        if (isCurrent()) fail(error);
      }
    }
    if (action === 'driver') {
      query = selectedDriver = codRows[Number(id)].driver;
      index = 0;
      filter = '';
      $('#filter').value = '';
      $('#search').value = query;
      renderList();
      $('#results').scrollIntoView({ block: 'nearest' });
    }
    if (action === 'cash') finance.form(id);
    if (action === 'proof') await finance.showProof(target, id);
    if (action === 'order') orderDetail(id);
    if (action === 'detail') detail(id);
    if (action === 'move') {
      target.disabled = true;
      let collection;
      const form = $('#delivery');
      if (state === 'delivered' && form?.elements.paid.value === 'yes') {
        if (!form.reportValidity()) {
          target.disabled = false;
          return;
        }
        collection = await finance.payment(Object.fromEntries(new FormData(form)));
      }
      await api('orders/' + id, { status: state, collection });
      await load();
      if (state === 'shipping') orderDetail(id);
      else dialog.close();
      notify('Đã cập nhật ' + id);
    }
    if (action === 'prev' || action === 'next') {
      index += action === 'next' ? 1 : -1;
      renderList();
    }
    if (action === 'export') download('doi-soat-' + report.id, exportCsv(report.rows, report.channel));
    if (action === 'ledgerCsv')
      download(
        'so-cod',
        ['date,reference,amount', ...ledger.map((o) => [o.date, o.reference, o.amount].join(','))].join(
          '\n',
        ),
      );
  } catch (err) {
    target.disabled = false;
    fail(err);
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'search') {
    selectedDriver = null;
    query = e.target.value;
    index = 0;
    renderList();
  }
});
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.id === 'filter') {
    filter = el.value;
    index = 0;
    renderList();
  }
  if (el.id === 'period') {
    period = Number(el.value);
    root.innerHTML = home();
    labelCells();
  }
  if (el.name === 'paid') {
    const fields = $('#delivery fieldset');
    fields.hidden = fields.disabled = el.value !== 'yes';
    if (!fields.hidden) fields.scrollIntoView({ block: 'nearest' });
  }
  if (el.name === 'source') {
    const external = el.value === 'csv';
    const internal = ['sim', 'cash'].includes(el.value);
    $('#files').hidden = internal;
    $('#channelHint').hidden = !internal;
    $('[name=bank]').required = !internal;
    for (const input of document.querySelectorAll('#range input'))
      input.disabled = external || internal;
    $('#range').hidden = external;
    $('[name=ledger]').disabled = !external;
    $('[name=bank]').disabled = internal;
    $('#external').hidden = !external;
    $('[name=ledger]').required = external;
  }
});
dialog.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (e.target.id === 'delivery') return;
  const f = e.target,
    data = Object.fromEntries(new FormData(f));
  if (f.getAttribute('aria-busy') === 'true') return;
  f.setAttribute('aria-busy', 'true');
  const actions = f.querySelectorAll('button:enabled');
  for (const action of actions) action.disabled = true;
  try {
    let destination;
    if (['count', 'deposit'].includes(f.id)) {
      const count = f.id === 'count';
      await api(count ? 'treasury/cash/' + f.dataset.event : 'treasury/bank', {
        ...data,
        amount: Number(data.amount),
      });
      dialog.close();
      await load();
      notify(count ? 'Đã lưu kiểm đếm' : 'Đã ghi giao dịch giả lập');
      return;
    }
    if (f.id === 'import' && ['cash', 'sim'].includes(data.source)) {
      const r = await api('reports', { name: data.name, source: data.source });
      dialog.close();
      location.hash = 'reports/' + r.id;
      return;
    }
    if (f.id === 'cash') {
      await finance.submit(data, f.dataset.type);
      dialog.close();
      if (page === 'cod') {
        const revision = version;
        let updated;
        try {
          updated = await api('cod');
        } catch (error) {
          if (revision === version)
            notify('Đã lưu COD. Không thể làm mới số dư, hãy tải lại trang.');
          return;
        }
        if (revision !== version) return;
        codRows = updated;
        root.innerHTML = finance.dashboard(codRows);
        $('#search').value = query;
        $('#filter').value = filter;
        index = 0;
        labelCells();
        renderList();
      } else await load();
      notify('Đã ghi nhận giao dịch COD');
      return;
    }
    if (f.id === 'shipment') {
      await api('orders', { ...data, cod: Number(data.cod) });
      destination = 'orders';
    } else if (f.id === 'import') {
      if (data.source === 'orders' && data.from && data.to && data.from > data.to)
        throw Error('Ngày kết thúc phải từ ngày bắt đầu.');
      if (data.bank.size + (data.ledger?.size ?? 0) > 6 * 1024 * 1024)
        throw Error('Tổng dữ liệu quá 6 MB.');
      data.bank = await readStatement(data.bank);
      if (data.ledger) data.ledger = await readStatement(data.ledger);
      const created = await api('reports', data);
      destination = 'reports/' + created.id;
    } else {
      const a = report.rows[f.dataset.index],
        b = report.rows[data.candidate];
      const [left, right] = a.status === 'ledgerOnly' ? [a.ref, b.ref] : [b.ref, a.ref];
      await api('reports/' + report.id + '/pairs', { left, right });
      destination = 'reports/' + report.id;
    }
    dialog.close();
    if (location.hash.slice(1) === destination) await load();
    else location.hash = destination;
  } catch (err) {
    fail(err);
  } finally {
    f.removeAttribute('aria-busy');
    for (const action of actions) action.disabled = false;
  }
});
window.addEventListener('hashchange', () => {
  dialog.close();
  load();
});
load();
