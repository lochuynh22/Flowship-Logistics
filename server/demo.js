import { localDay } from '../public/rules.js';
import { reconcile } from './match.js';

export function seed(store) {
  const names = [
    'Nguyễn Mai Anh',
    'Lê Hoàng Nam',
    'Bùi Ngọc Hà',
    'Trần Gia Huy',
    'Phạm Thu Trang',
    'Võ Minh Khang',
    'Lê Thu Thảo',
    'Đặng Hải Yến',
  ];
  const places = [
    'Quận 1, TP.HCM',
    'Hải Châu, Đà Nẵng',
    'Cầu Giấy, Hà Nội',
    'Ninh Kiều, Cần Thơ',
    'Thủ Đức, TP.HCM',
    'Thanh Xuân, Hà Nội',
    'Bình Thạnh, TP.HCM',
    'Hồng Bàng, Hải Phòng',
  ];
  const drivers = ['Quốc Anh', 'Tuấn Minh', 'Ngọc Hân', 'Hoàng Phúc'];
  const counts = [6, 8, 11, 6, 10, 14, 9, 12, 17, 14, 22, 18, 25, 21];
  let n = 0;
  counts.forEach((count, d) => {
    const date = localDay(new Date(Date.now() - (13 - d) * 86400000));
    for (let i = 0; i < count; i++) {
      const status =
        n % 17 === 1
          ? 'returned'
          : n % 13 === 2
            ? 'cancelled'
            : i < count * (d === 13 ? 0.31 : 0.69)
              ? 'delivered'
              : n % 3 === 1
                ? 'pending'
                : 'shipping';
      store.add(
        {
          recipient: names[n % 8],
          address: places[(n * 3) % 8],
          phone: '0900000' + String(n).padStart(3, '0'),
          driver: drivers[n % 4],
          cod: [450000, 1250000, 320000, 680000, 890000, 215000, 560000, 975000][n % 8],
        },
        date,
        status,
      );
      n++;
    }
  });
  const ledger = store.ledger().slice(0, 16);
  const bank = ledger.map((x) => ({ ...x }));
  bank[0].reference = 'VCB00856';
  bank[1].amount -= 35000;
  bank.splice(2, 1);
  bank.push({ ...bank[3] });
  bank.push({ ...bank[4], reference: 'MB00745', amount: 120000 });
  const csv = (rows) =>
    ['date,reference,amount', ...rows.map((x) => [x.date, x.reference, x.amount].join(','))].join('\n');
  store.save('Đối soát COD mẫu', reconcile(csv(ledger), csv(bank)), true);
  ledger.forEach(({ reference, amount }, i) => {
    if (i % 5 === 0) return;
    const log = (type, value, version) =>
      store.record(reference, {
        type,
        amount: value,
        version,
        method: type === 'collect' || i % 2 === 0 ? 'cash' : 'transfer',
        note: 'Dữ liệu mẫu',
      });
    log('collect', amount, 0);
    if (i % 5 === 1) return;
    log('remit', amount, 1);
    if (i % 5 === 2) return;
    log('confirm', i % 5 === 3 ? amount - 50000 : amount, 2);
  });
  const { cash, transfers } = store.treasury();
  if (cash[1]) store.countCash(cash[1].id, { amount: cash[1].amount });
  if (cash[2]) store.countCash(cash[2].id, { amount: cash[2].amount - 10000 });
  transfers
    .slice(1, 3)
    .forEach((t, i) =>
      store.deposit({
        ref: t.ref,
        amount: t.amount - i * 5000,
        code: 'DEMO' + i,
        status: 'success',
        date: t.date,
      }),
    );
}
