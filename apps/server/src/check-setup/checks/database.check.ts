import { QueryTypes, Sequelize } from 'sequelize';
import { createMigrator } from '#database/migrator.js';
import { checkOf, empty, notice, ok, wrong } from '../check.js';

const TIMEOUT_MS = 10_000;

const withDatabase = async <T>(url: string, look: (sequelize: Sequelize) => Promise<T>): Promise<T> => {
  const sequelize = new Sequelize(url, {
    logging: false,
    dialectOptions: { connectionTimeoutMillis: TIMEOUT_MS, statement_timeout: TIMEOUT_MS },
  });
  try {
    return await look(sequelize);
  } finally {
    await sequelize.close();
  }
};

const isUnset = () => wrong('Chưa có địa chỉ cơ sở dữ liệu.', 'điền POSTGRES_PASSWORD.');

export const databaseCheck = checkOf({
  title: 'Cơ sở dữ liệu PostgreSQL',
  advice: 'chạy dịch vụ postgres (up --detach --wait postgres). Mật khẩu chỉ có hiệu lực ở lần chạy đầu tiên của máy.',
  needs: ['DATABASE_URL'],
  whenEmpty: isUnset,
  run: ({ DATABASE_URL: url }) =>
    withDatabase(url, async (sequelize) => {
      // Asked first, because the migrator would create its table.
      const [history] = await sequelize.query<{ isThere: boolean }>(
        `SELECT to_regclass('public.schema_migration') IS NOT NULL AS "isThere"`,
        { type: QueryTypes.SELECT },
      );
      const waiting = history?.isThere ? (await createMigrator(sequelize).pending()).map(({ name }) => name) : null;
      if (waiting?.length === 0) return ok('Kết nối được, các bảng đã cập nhật đủ.');
      return wrong(
        waiting ? `Còn thiếu ${waiting.length} bước cập nhật bảng, từ ${waiting[0]}.` : 'Chưa có bảng nào.',
        'chạy dịch vụ migrate (run --rm migrate).',
      );
    }),
});

export const backupCheck = checkOf({
  title: 'Sao lưu hằng đêm',
  advice: 'xem nhật ký của dịch vụ backup, và docs/RUNBOOK.md mục 16.',
  needs: ['DATABASE_URL'],
  whenEmpty: isUnset,
  run: ({ DATABASE_URL: url, HAS_BACKUPS: hasBackups }) => {
    if (!hasBackups)
      return empty(
        'Chưa bật: hỏng máy là mất dữ liệu. Cách bật ở docs/RUNBOOK.md mục 16 (BACKUP_* và COMPOSE_PROFILES).',
      );
    return withDatabase(url, async (sequelize) => {
      const [last] = await sequelize.query<{ name: string }>(
        'SELECT name FROM platform.backup_run ORDER BY finished_at DESC LIMIT 1',
        { type: QueryTypes.SELECT },
      );
      return last
        ? ok(`Bản gần nhất đã xong: ${last.name}.`)
        : notice(
            'Đã điền BACKUP_BUCKET nhưng chưa có bản sao lưu nào hoàn tất; lệnh này không thử được khóa của kho sao lưu.',
            'thêm backup vào COMPOSE_PROFILES, chạy shop rồi xem nhật ký của dịch vụ backup.',
          );
    });
  },
});
