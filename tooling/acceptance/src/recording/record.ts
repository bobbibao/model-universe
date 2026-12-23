/**
 * Writes down how a freshly started shop answers, one file per scenario:
 *
 *   pnpm shop            (in another terminal)
 *   pnpm record
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { SCENARIOS } from '../scenarios/index.ts';
import { RECORDED_AT } from '../shop/environment.ts';
import { RECORDINGS_DIR, readTarget } from './options.ts';
import { runScenario } from './run-scenario.ts';

const { baseUrl, outsideUrl, server } = readTarget();
if (server !== 'today') throw new Error("Only today's shop is recorded.");
mkdirSync(RECORDINGS_DIR, { recursive: true });
for (const scenario of SCENARIOS) {
  const { steps, stoppedBy } = await runScenario(scenario, { baseUrl, outsideUrl, server, startedAt: RECORDED_AT });
  if (stoppedBy !== undefined) throw new Error(`${scenario.name} stopped after ${steps.length} requests: ${stoppedBy}`);
  writeFileSync(path.join(RECORDINGS_DIR, `${scenario.name}.json`), `${JSON.stringify(steps)}\n`);
  process.stdout.write(`${scenario.name}: ${steps.length} requests recorded\n`);
}
