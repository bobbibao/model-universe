import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import { WELL_KNOWN_PATHS } from '#platform/http/well-known-paths.js';

const ROOT = path.resolve(import.meta.dirname, '../../..');

/** Whoever stands before the api sends it these addresses beside `/api`, and nothing else below `/.well-known`. */
it.each(['infra/Caddyfile', 'tooling/acceptance/src/shop/start-new-shop.ts', 'apps/storefront/next.config.ts'])(
  'reaches the sign-in of applications through %s',
  (file) => {
    const text = readFileSync(path.join(ROOT, file), 'utf8').replaceAll(/^\s*(#|\/\/|\/?\*).*$/gm, '');
    const found = [...text.matchAll(/\/\.well-known[^\s'"`]*/g)].map(([address]) => address);
    expect(found.toSorted()).toEqual(WELL_KNOWN_PATHS.toSorted());
  },
);
