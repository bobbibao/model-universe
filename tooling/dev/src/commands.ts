import { spawnSync, type SpawnSyncOptions } from 'node:child_process';
import path from 'node:path';
import { ROOT } from './settings.ts';

/** Told to the developer without a stack: something on their machine is in the way. */
export class StopError extends Error {}

export const say = (text: string): void => {
  process.stdout.write(`\n== ${text}\n`);
};

/** Runs a command in the root of the repository and shows what it says. */
export const run = (command: string, args: readonly string[], options: SpawnSyncOptions = {}): void => {
  const { status, error } = spawnSync(command, args, { cwd: ROOT, stdio: 'inherit', ...options });
  if (error) throw new StopError(`Không chạy được ${command}: ${error.message}`);
  if (status !== 0) throw new StopError(`Lệnh này không xong: ${[command, ...args].slice(0, 4).join(' ')}`);
};

export const succeeds = (command: string, args: readonly string[]): boolean =>
  spawnSync(command, args, { cwd: ROOT, stdio: 'ignore' }).status === 0;

export const composeArgs = ['compose', '--file', path.join(ROOT, 'tooling/dev/compose.yaml')];

export const compose = (...args: readonly string[]): void => {
  run('docker', [...composeArgs, ...args]);
};
