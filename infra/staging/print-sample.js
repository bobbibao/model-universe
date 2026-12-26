// The sample shop as SQL, with an account of the admin that only this machine knows: everybody can read the one in the
// repository. `start.sh` runs it in the image of the server, which has the library for the password.
import { createRequire } from 'node:module';
import { readSample } from '../../tooling/dev/src/sample-sql.ts';

const { hashSync } = createRequire('/app/')('bcryptjs');
const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (!ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD are not set.');
const quoted = (value) => `'${value.replaceAll("'", "''")}'`;

process.stdout.write(`${readSample()}
UPDATE identity."user" SET email = ${quoted(ADMIN_EMAIL)}, password_hash = ${quoted(hashSync(ADMIN_PASSWORD, 12))}
 WHERE role = 'ADMIN';
`);
