import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { IGNORED_TABLES, MAPPED_TABLES, newColumnName, newTableName, schemaOf } from './mapping.js';

const page = readFileSync(join(import.meta.dirname, '../docs/MAPPING.md'), 'utf8');
const sections = page.split('\n### ').slice(1);

describe('the table and column mapping', () => {
  it('gives every table exactly one home', () => {
    expect(new Set(MAPPED_TABLES).size).toBe(MAPPED_TABLES.length);
    expect(MAPPED_TABLES.filter((table) => table in IGNORED_TABLES)).toEqual([]);
    expect(() => schemaOf('unknown_table')).toThrow('unknown_table');
  });

  it('is what docs/MAPPING.md shows, table by table', () => {
    const headings = sections.map((section) => section.slice(0, section.indexOf('\n')));
    expect(headings).toEqual(
      MAPPED_TABLES.map((table) => `\`${table}\` -> \`${schemaOf(table)}.${newTableName(table)}\``),
    );
  });

  it.each(sections.map((section) => [section.split('`')[1]!, section]))('names the columns of %s', (table, section) => {
    const columns = [...section.matchAll(/^\| (\w+) +\| (\w+) +\|/gm)].map(([, before, after]) => [before, after]);
    expect(columns).not.toEqual([]);
    expect(columns).toEqual(columns.map(([before]) => [before, newColumnName(table, before!)]));
    expect(new Set(columns.map(([, after]) => after)).size).toBe(columns.length);
    for (const [, after] of columns) expect(after).toMatch(/^[a-z][a-z0-9_]*$/);
  });
});
