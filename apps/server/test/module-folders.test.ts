import { globSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

const MODULES = path.resolve(import.meta.dirname, '../src/modules');

const sizes = new Map<string, number>();
for (const file of globSync('*/*/**/*.ts', { cwd: MODULES })) {
  const folder = path.dirname(file);
  sizes.set(folder, (sizes.get(folder) ?? 0) + 1);
}

// The rules and what to do about them: AGENTS.md, "Inside a server module".
it('no folder of a module holds more than ten files', () => {
  expect(sizes.size).toBeGreaterThan(300);
  expect([...sizes].filter(([, size]) => size > 10)).toEqual([]);
});

it('no aggregate has a folder for one or two files', () => {
  const ofAggregates = [...sizes].filter(([folder]) => /\/(domain|persistence)\/[^/]+$/.test(folder));
  expect(ofAggregates.length).toBeGreaterThan(10);
  expect(ofAggregates.filter(([, size]) => size < 3)).toEqual([]);
});
