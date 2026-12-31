import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyOrder } from '#database/load/copy.js';
import { LAST_OLD_MIGRATION, OLD_MIGRATION_COUNT } from '#database/load/preflight.js';
import { compare } from '#database/load/report.js';

describe('copyOrder', () => {
  it('puts parents before children and ignores a table that references itself', () => {
    const references = [
      { child: 'item', parent: 'order' },
      { child: 'order', parent: 'user' },
      { child: 'order', parent: 'order' },
      { child: 'user', parent: 'not copied' },
    ];
    expect(copyOrder(['item', 'order', 'user'], references)).toEqual(['user', 'order', 'item']);
  });

  it('names the tables of a circle', () => {
    const references = [
      { child: 'a', parent: 'b' },
      { child: 'b', parent: 'a' },
    ];
    expect(() => copyOrder(['a', 'b', 'c'], references)).toThrow('in a circle: a, b.');
  });
});

it('compares by name and notices what only one side has', () => {
  const result = compare(
    [{ name: 'same', rows: '1' }, { name: 'changed', rows: '1' }, { name: 'lost', rows: '1' }], // prettier-ignore
    [{ name: 'changed', rows: '2' }, { name: 'same', rows: '1' }, { name: 'new', rows: null }], // prettier-ignore
  );
  expect(result.filter(({ isEqual }) => isEqual).map(({ name }) => name)).toEqual(['same']);
  expect(result.map(({ name }) => name)).toEqual(['changed', 'lost', 'new', 'same']);
});

describe('what the load knows about the old shop', () => {
  it('was written for the last migration of the old shop', () => {
    const migrations = readFileSync(
      join(import.meta.dirname, '../../../../web-ecommerce/src/core/server/database/migrations/index.ts'),
      'utf8',
    );
    const names = [...migrations.matchAll(/^ {4}name: '(.+)',$/gm)].map(([, name]) => name).sort();
    expect([names.at(-1), names.length]).toEqual([LAST_OLD_MIGRATION, OLD_MIGRATION_COUNT]);
  });
});
