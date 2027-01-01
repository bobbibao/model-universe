import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { expect, it } from 'vitest';

it('keeps serving after the dev runner closes both log pipes', async () => {
  const server = spawn(
    process.execPath,
    [
      '--input-type=module',
      '--eval',
      `
        import { installProcessErrorHandlers } from 'next/dist/server/node-environment-extensions/process-error-handlers.js';
        installProcessErrorHandlers();
        await import('./next.config.ts');
        let exceptions = 0;
        process.on('uncaughtExceptionMonitor', () => {
          if (++exceptions === 10) process.exit(10);
        });
        process.stdout.write('request');
        process.stderr.write('warning');
        setImmediate(() => setImmediate(() => process.exit(exceptions)));
      `,
    ],
    { env: { ...process.env, NODE_ENV: 'development' }, timeout: 5000 },
  );
  server.stdout.destroy();
  server.stderr.destroy();
  expect(await once(server, 'exit')).toEqual([0, null]);
});
