import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { run, say, StopError, succeeds } from './commands.ts';
import { dockerGateway } from './containers.ts';
import { PORTS, ROOT } from './settings.ts';

/** Google's own command line for Colab; `uvx` runs it without installing anything. */
const COLAB = ['--from', 'google-colab-cli==0.8.1', '--with', 'keyrings.alt==5.0.2', 'colab'];
const MACHINE = 'model-universe-dev';
const GPU = 'L4';
const IDLE_MINUTES = 30;
/** From the root, where every command here runs: a path of the machine could hold a space. */
const KEY = '.artifacts/dev/colab-key';
const RETRY_MS = 3000;
/** Colab lets one tunnel in, and needs a while to see that a broken one is gone. */
const MOST_FAILURES = 8;

/** Where the models of the machine answer while the tunnel is open. */
export const COLAB_MODELS = `http://localhost:${PORTS.models}`;

export interface IColabModels {
  readonly model: string;
  readonly embeddingModel: string;
  /** Whether the machine has all of it by now. */
  readonly areReady: () => Promise<boolean>;
}

const colab = (...args: readonly string[]): string[] => [...COLAB, ...args, '--session', MACHINE];

export const tunnelArgs = (hosts: readonly string[]): string[] => [
  '-N',
  ...hosts.flatMap((host) => ['-L', `${host}:${PORTS.models}:127.0.0.1:11434`]),
  ...['-i', KEY],
  ...[
    `ProxyCommand=uvx ${colab('ssh', '--proxy-mode', '--identity', KEY).join(' ')}`,
    'ExitOnForwardFailure=yes',
    'ServerAliveInterval=10',
    'IdentitiesOnly=yes',
    // Google's machine is a new one each time, and the way to it is already encrypted and signed in.
    'StrictHostKeyChecking=no',
    'UserKnownHostsFile=/dev/null',
    'LogLevel=ERROR',
  ].flatMap((option) => ['-o', option]),
  'root@colab-runtime',
];

const checkTools = (): void => {
  if (!succeeds('uvx', ['--version']))
    throw new StopError('Cần uv để nói chuyện với Colab: https://docs.astral.sh/uv/getting-started/installation/');
  if (existsSync(path.join(ROOT, KEY))) return;
  mkdirSync(path.join(ROOT, path.dirname(KEY)), { recursive: true });
  run('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-C', MACHINE, '-f', KEY]);
};

/** Keeps the way to the machine open, and gives up when the machine is gone. */
class Tunnel {
  private ssh: ChildProcess | undefined;
  private isClosed = false;
  isLost = false;

  constructor() {
    void this.keepOpen();
  }

  close(): void {
    this.isClosed = true;
    this.ssh?.kill();
  }

  private async keepOpen(): Promise<void> {
    const hosts = ['127.0.0.1', ...dockerGateway()];
    let failures = 0;
    while (!this.isClosed) {
      const since = Date.now();
      const ssh = spawn('ssh', tunnelArgs(hosts), { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
      this.ssh = ssh;
      await new Promise((resolve) => ssh.once('exit', resolve).once('error', resolve));
      failures = Date.now() - since < 60_000 ? failures + 1 : 1;
      if (failures >= MOST_FAILURES) break;
      // A laptop that wakes up needs a moment to find its network.
      await setTimeout(RETRY_MS * failures);
    }
    if (this.isClosed) return;
    this.isLost = true;
    say('Mất máy Colab, nên AI ngừng trả lời. Cần tiếp thì chạy lại `pnpm dev --colab`.');
  }
}

/**
 * Without a keychain, as on a machine in the cloud, every command would ask to sign in again. There the sign-in lies in a
 * file that only this user can read; the machine is as private as its owner keeps it.
 */
const keepSignIn = (): void => {
  const hasKeychain = process.platform !== 'linux' || process.env.DBUS_SESSION_BUS_ADDRESS !== undefined;
  if (!hasKeychain) process.env.PYTHON_KEYRING_BACKEND ??= 'keyrings.alt.file.PlaintextKeyring';
};

/** The first time it shows an address of Google and waits for the code that the page gives. */
const signIn = (): void => {
  keepSignIn();
  const { status } = spawnSync('uvx', [...COLAB, 'sessions'], { cwd: ROOT, stdio: 'inherit' });
  if (status !== 0) throw new StopError('Chưa đăng nhập được Google Colab, lý do ở ngay trên.');
};

const startMachine = (): void => {
  const { status } = spawnSync('uvx', [...colab('new'), '--gpu', GPU], { cwd: ROOT, stdio: 'inherit' });
  if (status !== 0)
    throw new StopError(
      `Colab chưa cho thuê máy ${GPU}, lý do ở ngay trên. Cần gói Colab Pro và còn compute units; lúc hết máy thì thử lại sau ít phút.`,
    );
};

const stopMachine = (): void => {
  if (succeeds('uvx', colab('stop'))) process.stdout.write('  Đã tắt máy Colab.\n');
  else if (succeeds('uvx', colab('status')))
    process.stdout.write('  CHƯA tắt được máy Colab. Tắt ở https://colab.research.google.com, mục Manage sessions.\n');
};

const serve = ({ model, embeddingModel }: IColabModels): ChildProcess => {
  const values = { MODEL: model, EMBEDDING_MODEL: embeddingModel, IDLE_MINUTES };
  const env = Object.entries(values).flatMap(([name, value]) => ['--env', `${name}=${value}`]);
  const cell = ['--file', 'tooling/dev/src/colab-cell.py', '--timeout', '0'];
  return spawn('uvx', [...colab('exec'), ...cell, ...env], { cwd: ROOT, stdio: ['ignore', 'inherit', 'pipe'] });
};

/**
 * Colab takes back a machine about 20 minutes after the last program that waits for its cell has gone, busy or not, and
 * the line of such a program can break at any time. Another one then waits in its place: its own code comes after the
 * cell that serves, so it ends when that one does.
 */
const stayConnected = async (cell?: ChildProcess): Promise<void> => {
  let waiting = cell;
  process.once('exit', () => waiting?.kill());
  for (let failures = 0; failures < MOST_FAILURES;) {
    const since = Date.now();
    if (!waiting) {
      waiting = spawn('uvx', colab('exec', '--timeout', '0'), { cwd: ROOT, stdio: ['pipe', 'ignore', 'ignore'] });
      waiting.stdin?.end('pass');
    }
    if (waiting.exitCode === null && waiting.signalCode === null) await once(waiting, 'exit');
    if (waiting.exitCode === 0) return;
    waiting = undefined;
    failures = Date.now() - since < 60_000 ? failures + 1 : 1;
    await setTimeout(RETRY_MS * failures);
  }
};

/**
 * Rents a machine with a GPU in the developer's own Colab, runs the models there and brings them to COLAB_MODELS. The
 * machine is given back when this process ends, or by itself after half an hour without a question.
 */
export const startColab = async (models: IColabModels): Promise<void> => {
  checkTools();
  say(`Thuê máy ${GPU} trên Google Colab (tốn compute units của bạn tới khi dừng)`);
  signIn();
  let tunnel: Tunnel | undefined;
  process.once('exit', () => {
    tunnel?.close();
    stopMachine();
  });
  if (succeeds('uvx', colab('status'))) {
    // Left by a start whose window was closed.
    tunnel = new Tunnel();
    for (let tries = 0; tries < 10; tries++) {
      if (await models.areReady()) {
        void stayConnected();
        return;
      }
      await setTimeout(RETRY_MS);
    }
    tunnel.close();
    run('uvx', colab('stop'));
  }
  startMachine();
  const cell = serve(models);
  let isReady = false;
  // Later it only says that it is alive.
  cell.stderr?.on('data', (text: Buffer) => isReady || process.stderr.write(text));
  tunnel = new Tunnel();
  while (!(await models.areReady())) {
    if (cell.exitCode !== null || tunnel.isLost)
      throw new StopError('Mô hình AI trên Colab chưa chạy được, lý do ở ngay trên.');
    await setTimeout(RETRY_MS);
  }
  isReady = true;
  void stayConnected(cell);
};
