import { spawnSync } from 'node:child_process';
import { run } from './commands.ts';

const isLinuxHost = process.platform === 'linux';
/** What this machine calls localhost has another name inside a container of Docker Desktop. */
export const fromContainer = (address: string, isLinux = isLinuxHost): string => {
  const url = new URL(address);
  if (isLinux || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return address;
  return address
    .replace(`${url.hostname}:`, 'host.docker.internal:')
    .replace(`${url.hostname}/`, 'host.docker.internal/');
};

/** On Linux a container reaches what listens on the bridge of Docker, not what listens on localhost only. */
export const dockerGateway = (): readonly string[] => {
  if (!isLinuxHost) return [];
  const format = '{{(index .IPAM.Config 0).Gateway}}';
  const { stdout } = spawnSync('docker', ['network', 'inspect', 'bridge', '--format', format], { encoding: 'utf8' });
  return [stdout.trim()].filter(Boolean);
};

/** Runs an image once. The values go in through the environment, so that no list of processes shows a password. */
export const runImage = (
  image: string,
  env: Readonly<Record<string, string>>,
  command: readonly string[] = [],
  folders: readonly (readonly [string, string])[] = [],
): void => {
  const args = [
    ...['run', '--rm', ...(isLinuxHost ? ['--network', 'host'] : [])],
    ...Object.keys(env).flatMap((name) => ['--env', name]),
    ...folders.flatMap(([from, to]) => ['--volume', `${from}:${to}:ro`]),
    ...[image, ...command],
  ];
  run('docker', args, { env: { ...process.env, ...env } });
};
