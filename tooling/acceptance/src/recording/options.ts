import path from 'node:path';
import { parseArgs } from 'node:util';

export const RECORDINGS_DIR = path.resolve(import.meta.dirname, '../../recordings');

/** `today`: apps/web-ecommerce. `new`: apps/server, whose paths and envelope `new-server.ts` describes. */
export type Server = 'today' | 'new';

/** Hosts the suite may write to; it places orders and moves (fake) money, so never a real shop. */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export const readTarget = (): { baseUrl: string; outsideUrl: string; server: Server } => {
  const { values } = parseArgs({
    options: {
      'base-url': { type: 'string', default: 'http://localhost:6150' },
      'outside-url': { type: 'string', default: 'http://localhost:6151' },
      server: { type: 'string', default: 'today' },
    },
  });
  const baseUrl = new URL(values['base-url']).origin;
  const outsideUrl = new URL(values['outside-url']).origin;
  for (const url of [baseUrl, outsideUrl])
    if (!LOCAL_HOSTS.has(new URL(url).hostname))
      throw new Error(`${url} is not on this machine; the suite only runs locally.`);
  const { server } = values;
  if (server !== 'today' && server !== 'new') throw new Error('--server is `today` or `new`.');
  return { baseUrl, outsideUrl, server };
};
