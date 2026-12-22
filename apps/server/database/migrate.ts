import { Sequelize } from 'sequelize';
import { loadDatabaseUrl } from '../src/platform/config/load-database-url.js';
import { createMigrator } from './migrator.js';

// Runs once per deploy, before the api and worker processes start.
const sequelize = new Sequelize(loadDatabaseUrl(), { logging: false });
try {
  const applied = await createMigrator(sequelize).up();
  process.stdout.write(`Migrations applied: ${applied.map(({ name }) => name).join(', ') || 'none'}.\n`);
} finally {
  await sequelize.close();
}
