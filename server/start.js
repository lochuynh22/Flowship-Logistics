import { mkdirSync } from 'node:fs';
import { createApp } from './app.js';
import { seed } from './demo.js';

mkdirSync('data', { recursive: true });
const port = Number(process.env.PORT || 5274);
createApp('data/orders.db').listen(port, '127.0.0.1', () =>
  console.log('Flowship http://127.0.0.1:' + port),
);
createApp('data/demo.db', seed).listen(port + 1, '127.0.0.1', () =>
  console.log('Demo http://127.0.0.1:' + (port + 1)),
);
