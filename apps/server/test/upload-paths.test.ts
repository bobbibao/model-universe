import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const read = (file: string): string => readFileSync(path.join(ROOT, file), 'utf8');

/** Every address that takes files, as the contract has them. */
const uploadPaths = (): string[] => {
  const found = new Set<string>();
  let address = '';
  for (const line of read('packages/contracts/openapi/shop-api.yaml').split('\n')) {
    address = /^ {2}(\/\S+):$/.exec(line)?.[1] ?? address;
    if (/^ +multipart\/form-data:$/.test(line)) found.add(address);
  }
  return [...found];
};

/** The proxy refuses more than 1 MB everywhere else, so a photo sent there never reaches the api. */
it('lets photos through the proxy at every address that takes them', () => {
  const allowed = /^\s*@files path (.+)$/m.exec(read('infra/Caddyfile'))?.[1]?.split(' ') ?? [];
  expect(allowed.toSorted()).toEqual(uploadPaths().toSorted());
});
