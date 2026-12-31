import { InputError, isCalendarDate, readCsv, reconcile, reconcileEntries } from './match.js';

export function isJsonRequest(headers) {
  const mediaType = headers['content-type']?.split(';', 1)[0].trim().toLowerCase();
  return mediaType === 'application/json';
}

export function route(store, url, method, body, config) {
  const send = (data, status = 200) =>
    data ? { status, data } : { status: 404, data: { error: 'Không tìm thấy dữ liệu.' } };
  if (method === 'GET' && url === '/api/treasury') return send(store.treasury());
  if (method === 'POST' && url === '/api/treasury/bank') return send(store.deposit(body), 201);
  const count = url.match(/^\/api\/treasury\/cash\/(\d+)$/);
  if (method === 'POST' && count) return send(store.countCash(Number(count[1]), body), 201);
  const cod = url.match(/^\/api\/cod\/(FS\d+)(?:\/proof\/(\d+))?$/);
  if (method === 'GET' && url === '/api/cod') return send(store.codList());
  if (method === 'GET' && cod)
    return send(cod[2] ? store.proof(cod[1], Number(cod[2])) : store.codDetail(cod[1]));
  if (method === 'POST' && cod && !cod[2]) return send(store.record(cod[1], body), 201);
  const report = url.match(/^\/api\/reports\/(\d+)(\/pairs)?$/);
  if (method === 'GET') {
    if (url === '/api/config') return send(config);
    if (url === '/api/orders') return send(store.orders());
    if (url === '/api/ledger') return send(store.ledger());
    if (url === '/api/reports') return send(store.list());
    if (report && !report[2]) return send(store.get(Number(report[1])));
  }
  if (method === 'POST') {
    if (url === '/api/orders') return send(store.add(body), 201);
    const order = url.match(/^\/api\/orders\/(FS\d+)$/);
    if (order) return send(store.change(order[1], body.status, body.collection));
    if (report?.[2]) return send(store.pair(Number(report[1]), body.left, body.right));
    if (url === '/api/reports') {
      if (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 100)
        throw new InputError('Cần tên phiên tối đa 100 ký tự.');
      if (body.source !== undefined && !['orders', 'csv', 'sim', 'cash'].includes(body.source))
        throw new InputError('Nguồn đối soát không hợp lệ.');
      if (['sim', 'cash'].includes(body.source))
        return send(store.settle(body.source, body.name.trim()), 201);
      let result;
      if (body.source === 'orders') {
        const { from, to } = body;
        for (const day of [from, to]) {
          if (day != null && day !== '' && !isCalendarDate(day))
            throw new InputError('Ngày đối soát cần đúng định dạng YYYY-MM-DD.');
        }
        if (from && to && from > to) throw new InputError('Ngày kết thúc phải từ ngày bắt đầu.');
        const entries = store
          .bankLedger()
          .filter((x) => (!from || x.date >= from) && (!to || x.date <= to));
        result = reconcileEntries(
          entries.map((entry) => ({ ...entry, description: '' })),
          readCsv(body.bank, 'Sao kê'),
        );
      } else result = reconcile(body.ledger, body.bank);
      const id = store.save(body.name.trim(), result, body.source === 'orders');
      return send(store.get(id), 201);
    }
  }
  return send(null);
}
