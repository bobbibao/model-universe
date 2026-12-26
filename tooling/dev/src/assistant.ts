import { spawn } from 'node:child_process';
import { once } from 'node:events';
import path from 'node:path';
import { COLAB_MODELS, startColab } from './colab.ts';
import { compose, composeArgs, run, say, succeeds } from './commands.ts';
import { fromContainer, runImage } from './containers.ts';
import { withDatabase } from './database.ts';
import { AGENT_SETTINGS, DOCKER_DATABASE_URL, DOCKER_SERVER, ROOT } from './settings.ts';

const LOCAL_OLLAMA = 'http://localhost:11434';
const EMBEDDING_MODEL = 'bge-m3';
/** Of the profile `local`, `config/llm/local.yaml`. */
const LOCAL_MODEL = 'qwen3.5:9b';
/** The best one that an L4 holds beside the model for embeddings, with the length the copilot needs. */
const COLAB_MODEL = 'qwen3.6:27b';

export interface IModels {
  /** What the owner reads about it. */
  readonly label: string;
  /** Why there is no answer from a model yet, and what to do. */
  readonly advice?: string;
  readonly settings: Readonly<Record<string, string>>;
}

const modelsOn = async (server: string): Promise<readonly string[] | undefined> => {
  try {
    const answer = await fetch(new URL('/api/tags', server), { signal: AbortSignal.timeout(10_000) });
    const { models } = (await answer.json()) as { models: { name: string }[] };
    return models.map(({ name }) => name.replace(/:latest$/, ''));
  } catch {
    return undefined;
  }
};

/** Gemini with a key, as the real shop has it; else an Ollama, on this machine or at OLLAMA_BASE_URL. */
export const findModels = async (env: NodeJS.ProcessEnv = process.env): Promise<IModels> => {
  const { GOOGLE_API_KEY = '', LLM_MODEL = '', OLLAMA_BASE_URL = '' } = env;
  if (GOOGLE_API_KEY && (env.LLM_PROFILE ?? 'google') === 'google')
    return {
      label: 'Gemini',
      settings: { LLM_PROFILE: 'google', GOOGLE_API_KEY, LLM_MODEL, AGENT_MANIFEST: 'aegra.hosted.json' },
    };
  if (env.LLM_PROFILE === 'scripted')
    return {
      label: 'câu trả lời viết sẵn, chỉ để thử các nút bấm',
      settings: { LLM_PROFILE: 'scripted', AGENT_MANIFEST: 'aegra.hosted.json' },
    };
  const server = OLLAMA_BASE_URL || LOCAL_OLLAMA;
  const model = LLM_MODEL.replace(/^ollama:/, '') || LOCAL_MODEL;
  const settings = {
    LLM_PROFILE: env.LLM_PROFILE ?? 'local',
    LLM_MODEL: `ollama:${model}`,
    OLLAMA_BASE_URL: fromContainer(server, false),
    AGENT_MANIFEST: 'aegra.json',
  };
  const label = `${model} (Ollama, ${new URL(server).host})`;
  const found = await modelsOn(server);
  if (!found)
    return {
      ...{ label, settings },
      advice: `Chưa có mô hình AI ở ${server}. Đặt GOOGLE_API_KEY, hoặc cài Ollama rồi chạy: ollama pull ${model} && ollama pull ${EMBEDDING_MODEL}`,
    };
  const missing = [model, EMBEDDING_MODEL].filter((name) => !found.includes(name));
  if (missing.length === 0) return { label, settings };
  return { label, settings, advice: `Ollama còn thiếu: ${missing.map((name) => `ollama pull ${name}`).join(' && ')}` };
};

/** The models on a GPU of the developer's own Google Colab. */
export const findModelsOnColab = async (env: NodeJS.ProcessEnv = process.env): Promise<IModels> => {
  const model = (env.LLM_MODEL ?? '').replace(/^ollama:/, '') || COLAB_MODEL;
  const find = () => findModels({ LLM_PROFILE: 'local-large', LLM_MODEL: model, OLLAMA_BASE_URL: COLAB_MODELS });
  await startColab({
    model,
    embeddingModel: EMBEDDING_MODEL,
    areReady: async () => (await find()).advice === undefined,
  });
  return { ...(await find()), label: `${model} trên Google Colab` };
};

/**
 * The agent reads the shop as a role that sees nothing but the views, and has a database of its own in our server. In a
 * server of the developer a role `ci_reader` may belong to something else, so there it is only made, never changed.
 */
const readerAddress = async (databaseUrl: string): Promise<string | undefined> => {
  if (process.env.SHOP_READ_DSN) return process.env.SHOP_READ_DSN;
  const isOurs = databaseUrl === DOCKER_DATABASE_URL;
  const hasReader = await withDatabase(databaseUrl, async (client) => {
    const { rowCount } = await client.query(`SELECT 1 FROM pg_roles WHERE rolname = 'ci_reader'`);
    return rowCount === 1;
  });
  if (hasReader && !isOurs) return undefined;
  const { username, pathname } = new URL(databaseUrl);
  const script = 'cd /sql && psql --quiet "$SHOP" -v web_role="$OWNER" -v ci_reader_password=dev -f ci_reader.sql';
  runImage(
    'pgvector/pgvector:pg18',
    { SHOP: fromContainer(databaseUrl), OWNER: decodeURIComponent(username) },
    ['bash', '-c', script],
    [[path.join(ROOT, 'infra/sql'), '/sql']],
  );
  const reader = new URL(isOurs ? `postgresql://postgres:5432${pathname}` : fromContainer(databaseUrl, false));
  reader.username = 'ci_reader';
  reader.password = 'dev';
  return reader.href;
};

const makeAgentDatabase = (): void => {
  const script = `cd /sql && psql --quiet "$SERVER/postgres" -v agent_password=dev -f shop_agent.sql &&
    psql --quiet "$SERVER/shop_agent" -c 'CREATE EXTENSION IF NOT EXISTS vector'`;
  runImage(
    'pgvector/pgvector:pg18',
    { SERVER: fromContainer(DOCKER_SERVER) },
    ['bash', '-c', script],
    [[path.join(ROOT, 'infra/sql'), '/sql']],
  );
};

/** Starts the Agent Server beside the api. Answers false where it cannot read the shop. */
export const startAgent = async (databaseUrl: string, { settings }: IModels): Promise<boolean> => {
  const reader = await readerAddress(databaseUrl);
  if (reader === undefined) return false;
  makeAgentDatabase();
  if (!succeeds('docker', ['image', 'inspect', 'mu-dev/agent'])) {
    say('Dựng máy chủ AI (chỉ lần đầu, vài phút)');
    run('docker', ['build', '--quiet', '--tag', 'mu-dev/agent', path.join(ROOT, 'apps/agent-service')]);
  }
  say('Bật máy chủ AI');
  const env = { ...process.env, ...AGENT_SETTINGS, ...settings, SHOP_READ_DSN: reader };
  run('docker', [...composeArgs, '--profile', 'ai', 'up', '--detach', '--wait', 'agent'], { env });
  return true;
};

export const stopAgent = (): void => {
  compose('--profile', 'ai', 'stop', 'agent');
};

const ingest = async (...options: readonly string[]): Promise<boolean> => {
  const args = [...composeArgs, 'exec', '-T', 'agent', 'shop-agent', 'ingest', ...options];
  const [code] = (await once(spawn('docker', args, { cwd: ROOT, stdio: 'ignore' }), 'exit')) as [number | null];
  return code === 0;
};

/**
 * The documents of the shop and its products, for the answers that quote them. Repeating it changes only what changed.
 * What another model has indexed is refused, by every agent of the admin site too, so after a change it is made anew.
 */
export const teachAgent = async (): Promise<boolean> => (await ingest()) || ingest('--reindex');
