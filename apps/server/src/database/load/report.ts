import { isDeepStrictEqual } from 'node:util';
import type { Row } from './catalog.js';

/** One checked thing; a side is missing when only the other database has it. */
export interface IComparison {
  readonly name: string;
  readonly source: Row | undefined;
  readonly target: Row | undefined;
  readonly isEqual: boolean;
}

export interface ILoadReport {
  readonly startedAt: string;
  readonly seconds: number;
  readonly isCommitted: boolean;
  readonly tables: readonly IComparison[];
  readonly figures: readonly IComparison[];
  readonly sequences: readonly IComparison[];
  readonly warnings: readonly Row[];
  /** Messages that were marked as not sent because the option asked for it. */
  readonly heldMessages: number;
}

/** Pairs the rows of both sides by their `name` and compares all other values. */
export function compare(source: readonly Row[], target: readonly Row[]): IComparison[] {
  const byName = (rows: readonly Row[]) => new Map(rows.map(({ name, ...values }) => [name ?? '', values]));
  const [before, after] = [byName(source), byName(target)];
  return [...new Set([...before.keys(), ...after.keys()])].sort().map((name) => {
    const [old, current] = [before.get(name), after.get(name)];
    return { name, source: old, target: current, isEqual: isDeepStrictEqual(old, current) };
  });
}

export const differencesOf = (report: Pick<ILoadReport, 'tables' | 'figures' | 'sequences'>): IComparison[] =>
  [...report.tables, ...report.figures, ...report.sequences].filter(({ isEqual }) => !isEqual);

const cells = (row: Row | undefined) => (row ? Object.values(row).join(' / ') : 'missing');

const section = (title: string, comparisons: readonly IComparison[]) => `## ${title}

| Name | Old | New | Equal |
| ---- | --- | --- | ----- |
${comparisons
  .map(
    ({ name, source, target, isEqual }) =>
      `| ${name} | ${cells(source)} | ${cells(target)} | ${isEqual ? 'yes' : 'NO'} |`,
  )
  .join('\n')}
`;

export const toMarkdown = (report: ILoadReport): string => `# Load of the old shop database

${report.startedAt}, ${report.seconds} s. ${
  report.isCommitted
    ? 'Every check is equal; the data is committed.'
    : `${differencesOf(report).length} checks differ; nothing is committed.`
}

## Already wrong in the old data

${report.warnings.map(({ name, count, examples }) => `- ${name}: ${count} (${examples})`).join('\n') || 'Nothing.'}

${report.heldMessages > 0 ? `${report.heldMessages} waiting messages were marked as not sent.\n` : ''}
${section('Money, points and stock: count / total', report.figures)}
${section('Tables: rows / checksum', report.tables)}
${section('Sequences: last value / used', report.sequences)}`;
