// Minh họa TPP độc lập. Chỉ ghi mã mô phỏng và bản sao test trong thư mục tạm.
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const temp = mkdtempSync(join(tmpdir(), 'flowship-tpp-'));
const ready = "a?.status === 'ledgerOnly' && b?.status === 'bankOnly'";
const same = ready + ' && a.left === b.right';
const gap = 'Date.parse(b.bank[0].date) - Date.parse(a.ledger[0].date)';
const limit = '3 * 86400000';
const stages = [
  'undefined',
  'false',
  'Boolean(a && b)',
  ready,
  same,
  same + ' && (' + gap + ') <= ' + limit,
  same + ' && Math.abs(' + gap + ') <= ' + limit,
];

function check(n, red) {
  const expression = stages[red ? n - 1 : n];
  writeFileSync(join(temp, 'public/rules.js'), 'export function eligible(a,b){ return ' + expression + '; }');
  const result = spawnSync(process.execPath, [
    '--test', '--test-reporter=tap', '--test-name-pattern=^TPP-[1-' + n + ']:', 'tests/tpp.test.js',
  ], { cwd: temp, encoding: 'utf8' });
  if (result.error) throw result.error;
  const log = result.stdout;
  const failed = log.split('\n').filter(line => line.startsWith('not ok '));
  assert.equal(result.status, red ? 1 : 0, log + result.stderr);
  assert.equal(failed.length, red ? 1 : 0, log);
  assert.match(log, new RegExp('# pass ' + (red ? n - 1 : n) + '\\b'));
  if (red) {
    assert.ok(failed[0].includes('TPP-' + n + ':'), log);
    assert.match(log, /ERR_ASSERTION/);
  }
  console.log((red ? 'RED' : 'GREEN') + ' | ' + log.match(/# pass \d+/)[0] + ' | ' + log.match(/# fail \d+/)[0]);
  console.log('  return ' + expression);
  if (red) console.log('  ' + failed[0]);
}

try {
  mkdirSync(join(temp, 'public'));
  mkdirSync(join(temp, 'tests'));
  writeFileSync(join(temp, 'package.json'), '{"type":"module"}');
  copyFileSync(new URL('../tests/tpp.test.js', import.meta.url), join(temp, 'tests/tpp.test.js'));
  console.log('Mô phỏng độc lập TPP. Mỗi bước chạy lại tất cả ca từ 1 đến bước hiện tại.');
  for (let n = 1; n < stages.length; n++) {
    console.log('\nBước ' + n);
    check(n, true);
    check(n, false);
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
