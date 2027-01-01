import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import { readShopRoutes } from '../src/inventory/shop-routes.ts';
import { RECORDINGS_DIR } from '../src/recording/options.ts';
import { type IStep } from '../src/recording/step.interface.ts';

// Reads the code of today's shop, which takes a while beside other checks. Goes away with that code.
it('every route of today that is not open to everyone is in the recordings', { timeout: 180_000 }, () => {
  const access = JSON.parse(readFileSync(path.join(RECORDINGS_DIR, '12-access.json'), 'utf8')) as IStep[];
  const protectedRoutes = readShopRoutes({ hasCoverage: false }).filter((route) => !route.access.includes('guest'));
  const agentRoutes = protectedRoutes.filter((route) => route.access.includes('agent'));
  expect(access.filter(({ request }) => request.startsWith('guest '))).toHaveLength(
    protectedRoutes.length + agentRoutes.length,
  );
});
