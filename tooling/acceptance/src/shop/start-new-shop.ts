/**
 * Starts the new shop on a fresh, disposable database, with every outside service replaced by a local fake:
 *
 *   ACCEPTANCE_DATABASE_URL=postgres://postgres@localhost:5432/flows_test \
 *   ACCEPTANCE_REDIS_URL=redis://localhost:6379/9 pnpm new-shop
 *
 * The database is dropped and the one of Redis emptied, so give both of their own. Needs a build of the server and of
 * both sites; the storefront is built with `SHOP_PUBLIC_URL=http://localhost:6250`, the address its pages hold.
 */
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createReadStream, mkdtempSync, statSync } from 'node:fs';
import { createServer, request as send, type ServerResponse } from 'node:http';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { disposableDatabase } from './disposable-database.ts';
import { ADMIN_DIR, newShopEnvironment, PAYOS_CHECKSUM_KEY, SERVER_DIR, STOREFRONT_DIR } from './environment.ts';
import { FakePayos } from './fake-payos.ts';
import { openMailbox } from './open-mailbox.ts';
import { createOutsideWorld } from './outside-world.ts';

const port = Number(process.env.PORT ?? 6250);
const ports = { outside: port + 1, mail: port + 2, api: port + 3, worker: port + 4, storefront: port + 5 };
const publicUrl = `http://localhost:${port}`;
const redisUrl = new URL(process.env.ACCEPTANCE_REDIS_URL ?? '');
if (!/^\/[1-9]\d*$/.test(redisUrl.pathname))
  throw new Error('ACCEPTANCE_REDIS_URL must end in the number of a database of its own, not 0.');

const emptyRedis = (): Promise<void> =>
  new Promise((resolve, reject) => {
    const socket = connect(Number(redisUrl.port || 6379), redisUrl.hostname, () =>
      socket.end(`SELECT ${redisUrl.pathname.slice(1)}\r\nFLUSHDB\r\n`),
    );
    socket.on('error', reject).on('close', () => {
      resolve();
    });
    socket.resume();
  });

const FILE_TYPES: Readonly<Record<string, string>> = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};
/** The admin site is files; any other address below it is a page of the site. */
const sendAdminSite = (pathname: string, response: ServerResponse): void => {
  const site = path.join(ADMIN_DIR, 'dist');
  const asked = path.join(site, pathname.replace(/^\/admin/, ''));
  const file = statSync(asked, { throwIfNoEntry: false })?.isFile() ? asked : path.join(site, 'index.html');
  response.writeHead(200, { 'content-type': FILE_TYPES[path.extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(response);
};

/** Beside `/api` for the api, as in `infra/Caddyfile`. */
const CONNECTION_PATHS = new Set([
  '/.well-known/oauth-authorization-server',
  '/.well-known/oauth-protected-resource',
  '/.well-known/oauth-protected-resource/api/mcp/admin',
  '/.well-known/oauth-protected-resource/api/mcp/account',
]);

/** One address for the pages, the admin site and the API, as `infra/Caddyfile` has it. */
const door = createServer((request, response) => {
  const { url: address = '/', method, headers } = request;
  const { pathname, searchParams } = new URL(address, publicUrl);
  if (pathname.startsWith('/admin/')) {
    sendAdminSite(pathname, response);
    return;
  }
  const picture = pathname === '/_next/image' ? searchParams.get('url') : null;
  // Next fetches no picture from this machine itself, so the browser gets the original.
  if (picture?.startsWith('http://localhost:')) {
    response.writeHead(302, { location: picture }).end();
    return;
  }
  const isOfApi = pathname.startsWith('/api/') || CONNECTION_PATHS.has(pathname);
  const target = isOfApi ? ports.api : ports.storefront;
  const inner = send({ host: 'localhost', port: target, path: address, method, headers }, (answer) => {
    response.writeHead(answer.statusCode ?? 502, answer.headers);
    answer.pipe(response);
  });
  inner.on('error', () => response.writeHead(502).end());
  // A page that is gone must not keep its live notices open.
  response.on('close', () => inner.destroy());
  request.pipe(inner);
});
// First of all: where a shop already runs, this stops here and leaves its database alone.
await once(door.listen(port, 'localhost'), 'listening');

const workDir = mkdtempSync(path.join(tmpdir(), 'mu-new-shop-'));
const { url: databaseUrl } = disposableDatabase();
await emptyRedis();
const mailbox = openMailbox(workDir, ports.mail);
createOutsideWorld(new FakePayos(PAYOS_CHECKSUM_KEY), mailbox).listen(ports.outside, 'localhost');

const env = newShopEnvironment({ databaseUrl, redisUrl: redisUrl.href, publicUrl, ports, workDir });
const server = (script: string) => path.join(SERVER_DIR, 'dist/src', script);
const migrated = spawnSync(process.execPath, [server('database/migrate.js')], {
  cwd: SERVER_DIR,
  env,
  stdio: 'inherit',
});
if (migrated.status !== 0) process.exit(migrated.status ?? 1);

const run = (cwd: string, args: readonly string[], extra: Record<string, string> = {}) =>
  spawn(process.execPath, args, { cwd, env: { ...env, ...extra }, stdio: 'inherit' });
const processes = [
  run(SERVER_DIR, [server('main.js')]),
  run(SERVER_DIR, [server('worker.js')]),
  run(STOREFRONT_DIR, ['node_modules/next/dist/bin/next', 'start', '-p', String(ports.storefront)], {
    SHOP_API_URL: `http://localhost:${ports.api}`,
  }),
];

const stop = (code: number) => {
  for (const child of processes) child.kill();
  process.exit(code);
};
for (const child of processes)
  child.once('exit', (code) => {
    stop(code ?? 1);
  });
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => {
    stop(0);
  });
