import path from 'node:path';
import { parseArgs } from 'node:util';

export const RECORDINGS_DIR = path.resolve(import.meta.dirname, '../../recordings');

/** Hosts the suite may write to; it places orders and moves (fake) money, so never a real shop. */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export const readTarget = () => {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      'base-url': { type: 'string', default: 'http://localhost:6150' },
      'outside-url': { type: 'string', default: 'http://localhost:6151' },
    },
  });
  const baseUrl = new URL(values['base-url']).origin;
  const outsideUrl = new URL(values['outside-url']).origin;
  for (const url of [baseUrl, outsideUrl])
    if (!LOCAL_HOSTS.has(new URL(url).hostname))
      throw new Error(`${url} is not on this machine; the suite only runs locally.`);
  return { baseUrl, outsideUrl, names: positionals };
};
