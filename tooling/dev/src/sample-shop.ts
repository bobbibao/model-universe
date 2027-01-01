import { composeArgs, run, say } from './commands.ts';
import { withDatabase } from './database.ts';
import { readSample } from './sample-sql.ts';
import { fileSettings, redisNumberOf } from './settings.ts';

/** The store starts empty, and the server only writes to buckets that are there. */
export const createBuckets = (): void => {
  const { R2_PUBLIC_BUCKET, R2_PRIVATE_BUCKET } = fileSettings;
  // Says nothing about a bucket that is there already.
  const commands = [R2_PUBLIC_BUCKET, R2_PRIVATE_BUCKET].map((name) => `fs.mkdir /buckets/${name}\n`);
  run('docker', [...composeArgs, 'exec', '-T', 'files', 'weed', 'shell'], {
    input: commands.join(''),
    stdio: ['pipe', 'ignore', 'inherit'],
  });
};

/** Fills migrated, empty tables with the sample shop: all of its rows or, after a failure, none. */
export const fillWithSample = async (databaseUrl: string): Promise<void> => {
  say('Nạp dữ liệu mẫu');
  // One text is one transaction.
  await withDatabase(databaseUrl, (client) => client.query(readSample()));
  // Jobs about rows that are not there any more.
  const forget = ['redis-cli', '-n', String(redisNumberOf(databaseUrl)), 'flushdb'];
  run('docker', [...composeArgs, 'exec', '-T', 'redis', ...forget], { stdio: 'ignore' });
};
