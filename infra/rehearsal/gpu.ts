import { spawnSync } from 'node:child_process';
import { startColab } from '../../tooling/dev/src/colab.ts';

// The models of a rehearsal on a GPU in the owner's Google Colab, until Ctrl+C or half an hour without a question.
// The first time it shows an address of Google to sign in. Only to try the shop out: Colab may not serve customers.
const names = { model: 'qwen3.8:27b', embeddingModel: 'bge-m3' };
const areReady = async (): Promise<boolean> => {
  try {
    const answer = await fetch('http://localhost:6058/api/tags', { signal: AbortSignal.timeout(5000) });
    const { models } = (await answer.json()) as { models: { name: string }[] };
    return Object.values(names).every((name) => models.some((found) => found.name.startsWith(name)));
  } catch {
    return false;
  }
};
// Where the installer of uv puts it; a shell over ssh does not know.
process.env.PATH = `${process.env.HOME ?? ''}/.local/bin:${process.env.PATH ?? ''}`;
if (spawnSync('uvx', ['--version']).status !== 0) {
  process.stderr.write('Cần uv: curl -LsSf https://astral.sh/uv/install.sh | sh\n');
  process.exit(1);
}
process.once('SIGINT', () => process.exit());
await startColab({ ...names, areReady });
// What the assistant answers at once and what it searches needs the embedding model, so it is loaded only now.
const learn = 'shop-agent ingest && shop-agent sync-crons';
const { status } = spawnSync('docker', ['exec', 'mu-rehearsal-agent-1', 'sh', '-c', learn], { stdio: 'inherit' });
if (status !== 0) process.stdout.write('Trợ lý chưa nạp được kiến thức, lý do ở ngay trên.\n');
process.stdout.write('Mô hình AI đã sẵn sàng. Giữ terminal này mở; Ctrl+C để trả máy.\n');
