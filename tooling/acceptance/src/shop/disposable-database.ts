import { execFileSync } from 'node:child_process';

/** The database of a test shop. It is dropped and created again, so its name must say that it is for tests. */
export const disposableDatabase = () => {
  const url = new URL(process.env.ACCEPTANCE_DATABASE_URL ?? '');
  const name = url.pathname.slice(1);
  if (!/^[a-z0-9_]+_test$/.test(name))
    throw new Error('ACCEPTANCE_DATABASE_URL must name a database that ends in _test.');

  const psql = (target: string, ...statements: string[]) => {
    const address = new URL(url);
    address.pathname = `/${target}`;
    execFileSync('psql', [address.href, '-qv', 'ON_ERROR_STOP=1', ...statements.flatMap((sql) => ['-c', sql])], {
      stdio: 'inherit',
    });
  };
  psql('postgres', `DROP DATABASE IF EXISTS ${name} WITH (FORCE)`, `CREATE DATABASE ${name}`);
  return { url, name, psql };
};
