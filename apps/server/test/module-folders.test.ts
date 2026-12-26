import { globSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

const MODULES = path.resolve(import.meta.dirname, '../src/modules');
const MOST_FILES = 10;

it('no folder of a module holds more files than one look takes in', () => {
  const sizes = new Map<string, number>();
  for (const file of globSync('*/*/**/*.ts', { cwd: MODULES })) {
    const folder = path.dirname(file);
    sizes.set(folder, (sizes.get(folder) ?? 0) + 1);
  }
  expect(sizes.size).toBeGreaterThan(300);
  // Give each aggregate its folder (AGENTS.md, "Inside a server module").
  expect([...sizes].filter(([, size]) => size > MOST_FILES)).toEqual([]);
});
