import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyOrder } from './copy.js';
import { FIGURES } from './figures.js';
import { LAST_OLD_MIGRATION, OLD_MIGRATION_COUNT } from './preflight.js';
import { compare } from './report.js';
import { UNENFORCED_REFERENCES } from './warnings.js';

const page = readFileSync(join(import.meta.dirname, '../docs/MAPPING.md'), 'utf8');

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
  it('reports the figures docs/MAPPING.md promises', () => {
    const table = page.slice(page.indexOf('## Money the load report compares'), page.indexOf('## Open questions'));
    const figures = [...table.matchAll(/^\| (.+?) +\|/gm)].map(([, figure]) => figure).slice(2);
    expect(Object.keys(FIGURES)).toEqual(figures);
  });

  it('looks for orphans in every column docs/MAPPING.md marks "no FK today"', () => {
    const marked = page
      .split('\n### ')
      .flatMap((section) =>
        [...section.matchAll(/^\| \w+ +\| (\w+) +\|.*no FK today -> \w+\.(\w+)/gm)].map(
          ([, column, parent]) => `${section.split('`')[3]!.split('.')[1]!}.${column!} -> ${parent!}`,
        ),
      );
    const checked = Object.entries(UNENFORCED_REFERENCES).flatMap(([parent, references]) =>
      references.map((reference) => `${reference} -> ${parent}`),
    );
    expect(checked.sort()).toEqual(marked.sort());
  });

  it('was written for the last migration of the old shop', () => {
    const migrations = readFileSync(
      join(import.meta.dirname, '../../../web-ecommerce/src/core/server/database/migrations/index.ts'),
      'utf8',
    );
    const names = [...migrations.matchAll(/^ {4}name: '(.+)',$/gm)].map(([, name]) => name).sort();
    expect([names.at(-1), names.length]).toEqual([LAST_OLD_MIGRATION, OLD_MIGRATION_COUNT]);
  });
});
