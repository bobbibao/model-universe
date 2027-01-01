/** Writes the route list of today's shop to `.artifacts/`: `ROUTES.md` to read, `routes.json` with every detail. */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { renderRoutes } from './render-routes.ts';
import { readShopRoutes } from './shop-routes.ts';

const directory = path.resolve(import.meta.dirname, '../../.artifacts');
const routes = readShopRoutes();
mkdirSync(directory, { recursive: true });
writeFileSync(path.join(directory, 'routes.json'), `${JSON.stringify(routes, undefined, 2)}\n`);
writeFileSync(path.join(directory, 'ROUTES.md'), renderRoutes(routes));
process.stdout.write(`${routes.length} routes written to ${directory}\n`);
