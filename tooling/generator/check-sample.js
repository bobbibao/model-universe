/** Generates one of everything into apps/server, checks it like hand-written code and removes it again. */
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';

const SERVER = join(import.meta.dirname, '../../apps/server');
const FEATURE_MODULES = join(SERVER, 'src/feature-modules.ts');
const AREA = 'src/modules/generator-sample';

const run = async (cwd, ...command) => {
  try {
    await promisify(execFile)('pnpm', ['exec', ...command], { cwd });
    console.log(`ok: ${command.join(' ')}`);
  } catch (error) {
    throw new Error(`${command.join(' ')}\n${error.stdout}${error.stderr}`, { cause: error });
  }
};
const generate = (...answers) => run(import.meta.dirname, 'plop', ...answers);

if (existsSync(join(SERVER, AREA))) throw new Error(`${AREA} exists already.`);
const featureModules = readFileSync(FEATURE_MODULES);
try {
  await generate('module', 'generator-sample', 'gadgets');
  await generate('command', 'generator-sample/gadgets', 'register-gadget');
  await generate('query', 'generator-sample/gadgets', 'get-gadget');
  await generate('event-handler', 'generator-sample/gadgets', 'orders.OrderCancelled.v1', 'register-gadget');
  const results = await Promise.allSettled([
    run(SERVER, 'eslint', AREA, 'src/feature-modules.ts'),
    run(SERVER, 'tsc', '--noEmit'),
    run(SERVER, 'prettier', '--check', AREA, 'src/feature-modules.ts'),
    // The route test builds the whole app, the sample module included.
    run(SERVER, 'vitest', 'run', '--project', 'unit', AREA, 'test/routes.test.ts'),
  ]);
  for (const { reason } of results.filter(({ status }) => status === 'rejected')) {
    console.error(reason.message);
    process.exitCode = 1;
  }
} finally {
  rmSync(join(SERVER, AREA), { recursive: true });
  writeFileSync(FEATURE_MODULES, featureModules);
}
