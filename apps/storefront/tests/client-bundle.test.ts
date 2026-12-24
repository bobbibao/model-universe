import { existsSync, globSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { describe, expect, it } from 'vitest';

const IMPORTS = /^(?:import|export)\s+(?!type\b)([^;]*?)from\s+'([^']+)'/gm;
const isFile = (path: string): boolean => existsSync(path) && statSync(path).isFile();

const fileOf = (from: string, address: string): string | undefined => {
  if (!address.startsWith('@/') && !address.startsWith('.')) return undefined;
  const path = address.startsWith('@/') ? join('src', address.slice(2)) : normalize(join(dirname(from), address));
  return [path, `${path}.ts`, `${path}.tsx`, join(path, 'index.ts')].find(isFile);
};

/** The files whose code comes along with a file; what is imported as a type does not. */
const importedBy = (file: string): readonly string[] =>
  [...readFileSync(file, 'utf8').matchAll(IMPORTS)].flatMap(([, names = '', address = '']) => {
    const isTypeOnly = /^\{(?:\s*type\s[^,}]+,?)+\s*\}\s*$/.test(names);
    return isTypeOnly ? [] : (fileOf(file, address) ?? []);
  });

const pathTo = (start: string, target: string): readonly string[] => {
  const paths: string[][] = [[start]];
  const seen = new Set([start]);
  for (const path of paths) {
    const last = path.at(-1) ?? start;
    if (last === target) return path;
    for (const next of /\.tsx?$/.test(last) ? importedBy(last) : []) {
      if (!seen.has(next)) paths.push([...path, next]);
      seen.add(next);
    }
  }
  return [];
};

describe('the bundle of the browser', () => {
  it('holds the texts of neither language: a page sends the ones it needs', () => {
    const clientFiles = globSync('src/**/*.{ts,tsx}').filter((file) =>
      readFileSync(file, 'utf8').startsWith("'use client'"),
    );
    expect(clientFiles.length).toBeGreaterThan(100);
    expect(clientFiles.map((file) => pathTo(file, 'src/i18n/messages.ts')).filter(({ length }) => length > 0)).toEqual(
      [],
    );
  });
});
