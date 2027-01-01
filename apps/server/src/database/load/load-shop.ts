import { Client, escapeIdentifier } from 'pg';
import { Sequelize } from 'sequelize';
import { createMigrator } from '../migrator.js';
import { type ITable, type Row, type Side, withTables } from './catalog.js';
import { copySequences, copyTables, readSequences } from './copy.js';
import { figuresSql } from './figures.js';
import { holdMessages } from './messages.js';
import { readOpenAmounts } from './open-amounts.js';
import { comparePhotoTexts, copyPhotoTexts } from './photo-texts.js';
import { preflight } from './preflight.js';
import { addPrivateFiles, comparePrivateFiles } from './private-files.js';
import { compare, differencesOf, type ILoadReport } from './report.js';
import { dropNewSchemas } from './reset.js';
import { fillClaimPoints } from './claim-points.js';
import { openStockLots } from './stock-lots.js';
import { warningsSql } from './warnings.js';

const LOAD_LOCK = 20_261_222;
const AS_TEXT = { getTypeParser: () => (value: string) => value };

export interface ILoadOptions {
  readonly sourceUrl: string;
  readonly targetUrl: string;
  /** Builds the new schemas again first, for a target that holds an earlier load. */
  readonly shouldReplace: boolean;
  /** Marks the messages that were still waiting as not sent. */
  readonly shouldHoldMessages?: boolean;
}

/** Copies the old shop database into the new one in one transaction, which commits only when every check is equal. */
export async function loadShop({
  sourceUrl,
  targetUrl,
  shouldReplace,
  shouldHoldMessages = false,
}: ILoadOptions): Promise<ILoadReport> {
  const start = new Date();
  const source = new Client({ connectionString: sourceUrl, types: AS_TEXT });
  const target = new Client({ connectionString: targetUrl, types: AS_TEXT });
  const sequelize = new Sequelize(targetUrl, { logging: false });
  const migrator = createMigrator(sequelize);
  try {
    await Promise.all([source.connect(), target.connect()]);
    await refuseWrongDatabases(source, target);
    if (shouldReplace) {
      await dropNewSchemas(target);
      await migrator.up();
    }

    await source.query('begin transaction isolation level repeatable read read only');
    await target.query('begin');
    await Promise.all(
      [source, target].map((client) => client.query(`set local timezone = 'UTC'; set local datestyle = 'ISO'`)),
    );
    const pending = await migrator.pending();
    const tables = await preflight(
      source,
      target,
      pending.map(({ name }) => name),
    );
    await copyTables(source, target, tables);
    await copySequences(await readSequences(source, tables, 'source'), target);
    await addPrivateFiles(target);
    await copyPhotoTexts(source, target);
    await openStockLots(target);
    await fillClaimPoints(target);

    const [before, after] = await Promise.all([measure(source, tables, 'source'), measure(target, tables, 'target')]);
    const [openBefore, openAfter, files, photoTexts] = await Promise.all([
      readOpenAmounts(source, tables, 'source'),
      readOpenAmounts(target, tables, 'target'),
      comparePrivateFiles(source, target),
      comparePhotoTexts(source, target),
    ]);
    const comparisons = {
      tables: compare(before.tables, after.tables),
      figures: [
        ...compare(before.figures, after.figures),
        ...compare(openBefore, openAfter),
        ...compare(files.before, files.after),
        ...compare(photoTexts.before, photoTexts.after),
      ],
      sequences: compare(before.sequences, after.sequences),
    };
    const { rows: warnings } = await source.query<Row>(warningsSql(tables, before.sequences));
    const isCommitted = differencesOf(comparisons).length === 0;
    // Only now: until here both sides had to be equal.
    const heldMessages = shouldHoldMessages && isCommitted ? await holdMessages(target) : 0;
    await target.query(isCommitted ? 'commit' : 'rollback');
    const seconds = (Date.now() - start.getTime()) / 1000;
    return { startedAt: start.toISOString(), seconds, isCommitted, ...comparisons, warnings, heldMessages };
  } finally {
    await Promise.all([source.end(), target.end(), sequelize.close()]);
  }
}

async function refuseWrongDatabases(source: Client, target: Client): Promise<void> {
  // An advisory lock belongs to one database, so the second attempt fails when both connections reach the same one.
  for (const client of [target, source]) {
    const { rows } = await client.query<{ locked: string }>('select pg_try_advisory_lock($1) as locked', [LOAD_LOCK]);
    if (rows[0]?.locked !== 't')
      throw new Error('Source and target are the same database, or another load is running.');
  }
  const { rowCount } = await target.query(`select where to_regclass('public."SequelizeMeta"') is not null`);
  if (rowCount) throw new Error('The target is a database of the old shop.');
}

/** Everything that must be equal on both sides. */
async function measure(client: Client, tables: readonly ITable[], side: Side) {
  const checksums: Row[] = [];
  for (const table of tables) {
    const { rows } = await client.query<Row>(`
      ${withTables([table], side)}
      select '${table.newName}' as name, count(*) as rows, md5(string_agg(hash, '' order by hash collate "C")) as checksum
      from (select md5(entry::text) from ${escapeIdentifier(table.name)} entry) as hashes(hash)`);
    checksums.push(...rows);
  }
  const { rows: figures } = await client.query<Row>(figuresSql(tables, side));
  return { tables: checksums, figures, sequences: await readSequences(client, tables, side) };
}
