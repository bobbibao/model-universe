/* `yarn images:remove-mark [--dry-run]`: takes the shop's logo off every stored photo of a shop product (main photo
 * and gallery under /uploads/products) by putting back the clean original kept privately when it was stamped
 * (ProductPhoto.ts). The originals stay kept; a photo without one (never stamped) is left as it is, so running it
 * again changes nothing. Drawn post photos (/uploads/social) are keyed by their source's size and time, so they are
 * redrawn from the clean photos on their next use.
 * `--rename`: browsers and the CDN keep the stamped copy for up to a week under the same URL, so each clean photo is
 * also copied to a new name (`<name>-clean.<ext>`) and the product and gallery rows point at it. The old file stays
 * (orders and carts may still show it), clean too once the caches expire.
 */
export {}; // a module: its names do not collide with the other scripts in the server build

process.env.SEED_DATA = 'false';
process.env.DROP_TABLES = 'false';
process.env.STRICT_SEED = 'true';

/* eslint-disable @typescript-eslint/no-var-requires */
const fs = require('fs');
const path = require('path');
const { QueryTypes } = require('sequelize');
const DatabaseProvider = require('../src/core/server/database/Database.Provider').default;
const FileStorageService = require('../src/core/server/services/FileStorageService').default;
const { restoreCleanPhoto } = require('../src/core/server/services/media/ProductPhoto');
/* eslint-enable @typescript-eslint/no-var-requires */

const dryRun = process.argv.includes('--dry-run');
const rename = process.argv.includes('--rename');

DatabaseProvider.initialize()
  .then(async () => {
    const rows: { url: string }[] = await DatabaseProvider.getInstance().query(
      `SELECT p."imageUrl" AS url FROM product p WHERE p."partnerId" IS NULL
       UNION SELECT i.url FROM product_image i JOIN product p ON p.id = i."productId" WHERE p."partnerId" IS NULL`,
      { type: QueryTypes.SELECT },
    );
    const local = [...new Set(rows.map((row) => row.url).filter((url) => url?.startsWith('/uploads/products/')))];
    const counts = { restored: 0, clean: 0, missing: 0, failed: 0 };
    for (const url of local) {
      const file = path.join(FileStorageService.getUploadRoot(), url.slice('/uploads/'.length));
      if (!fs.existsSync(file)) {
        counts.missing++;
        continue;
      }
      if (dryRun) continue;
      try {
        counts[(await restoreCleanPhoto(file)) as 'restored' | 'clean']++;
      } catch (error) {
        counts.failed++;
        console.warn(`${url}: ${(error as Error).message}`);
      }
    }
    let renamed = 0;
    if (rename && !dryRun) {
      const sequelize = DatabaseProvider.getInstance();
      for (const url of local) {
        if (/-clean\.\w+$/.test(url)) continue;
        const file = path.join(FileStorageService.getUploadRoot(), url.slice('/uploads/'.length));
        if (!fs.existsSync(file)) continue;
        const next = url.replace(/(\.\w+)$/, '-clean$1');
        fs.copyFileSync(file, path.join(FileStorageService.getUploadRoot(), next.slice('/uploads/'.length)));
        await sequelize.transaction(async (transaction: unknown) => {
          await sequelize.query('UPDATE product SET "imageUrl" = :next WHERE "imageUrl" = :url', {
            replacements: { next, url },
            transaction,
          });
          await sequelize.query('UPDATE product_image SET url = :next WHERE url = :url', {
            replacements: { next, url },
            transaction,
          });
        });
        renamed++;
      }
    }
    console.log(
      `${dryRun ? '(dry run) ' : ''}${local.length} stored photo(s): ${counts.restored} restored without the mark, ${counts.clean} had no mark, ${counts.missing} missing, ${counts.failed} failed${rename ? `; ${renamed} moved to a new name` : ''}.`,
    );
    await DatabaseProvider.getInstance().close();
    process.exit(0);
  })
  .catch((error: unknown) => {
    console.error('removing the mark failed:', error);
    process.exit(1);
  });
