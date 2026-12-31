import { parseArgs } from 'node:util';
import { loadDatabaseUrl, loadSetting } from '#platform/config/load-database-url.js';
import { copyFiles } from './copy-files.js';

// Step 5 of the cutover in load.ts. Options: --uploads <dir> --images <dir> --evidence <dir>
const { values: folders } = parseArgs({
  options: { uploads: { type: 'string' }, images: { type: 'string' }, evidence: { type: 'string' } },
});

const folder = (name: keyof typeof folders): string => {
  const path = folders[name];
  if (path === undefined) throw new Error(`Name the folder with --${name}.`);
  return path;
};

try {
  const report = await copyFiles({
    databaseUrl: loadDatabaseUrl(),
    shopUrl: loadSetting('SHOP_PUBLIC_URL'),
    folders: { uploads: folder('uploads'), images: folder('images'), evidence: folder('evidence') },
    storage: {
      endpoint: loadSetting('R2_ENDPOINT'),
      publicUrl: loadSetting('MEDIA_PUBLIC_URL'),
      buckets: {
        private: {
          name: loadSetting('R2_PRIVATE_BUCKET'),
          accessKeyId: loadSetting('R2_PRIVATE_ACCESS_KEY_ID'),
          secretAccessKey: loadSetting('R2_PRIVATE_SECRET_ACCESS_KEY'),
        },
        public: {
          name: loadSetting('R2_PUBLIC_BUCKET'),
          accessKeyId: loadSetting('R2_PUBLIC_ACCESS_KEY_ID'),
          secretAccessKey: loadSetting('R2_PUBLIC_SECRET_ACCESS_KEY'),
        },
      },
    },
  });
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  // The files that could be copied are copied; a person decides about the others.
  if (report.brokenEvidence.length + report.missingFiles.length > 0) process.exitCode = 1;
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
