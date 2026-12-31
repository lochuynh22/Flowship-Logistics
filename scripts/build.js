import { cpSync, copyFileSync, mkdirSync } from 'node:fs';

mkdirSync('dist', { recursive: true });
cpSync('public', 'dist', { recursive: true });
copyFileSync('node_modules/lucide-static/sprite.svg', 'dist/icons.svg');
for (const subset of ['latin', 'vietnamese']) {
  copyFileSync(
    'node_modules/@fontsource-variable/inter/files/inter-' + subset + '-wght-normal.woff2',
    'dist/' + subset + '.woff2',
  );
}
