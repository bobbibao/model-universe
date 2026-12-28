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
if (spawnSync('uvx', ['--version']).status !== 0) {
  process.stderr.write('Cần uv: curl -LsSf https://astral.sh/uv/install.sh | sh\n');
  process.exit(1);
}
process.once('SIGINT', () => process.exit());
await startColab({ ...names, areReady });
process.stdout.write('Mô hình AI đã sẵn sàng. Giữ terminal này mở; Ctrl+C để trả máy.\n');
