/**
 * Asks a freshly started server the recorded questions and reports every answer that differs:
 *
 *   pnpm compare --base-url http://localhost:4000 --outside-url http://localhost:4001
 *
 * Exits with 1 when anything differs. `.artifacts/api.json` keeps the full list.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { SCENARIOS } from '../scenarios/index.ts';
import { RECORDED_AT } from '../shop/environment.ts';
import { differences } from './differences.ts';
import { RECORDINGS_DIR, readTarget } from './options.ts';
import { runScenario } from './run-scenario.ts';
import { type IStep } from './shop-under-test.ts';

const SHOWN_PER_SCENARIO = 20;

const { baseUrl, outsideUrl } = readTarget();
const report: Record<string, { request: string; differences: string[] }[]> = {};
let failed = 0;
for (const scenario of SCENARIOS) {
  const recorded = JSON.parse(readFileSync(path.join(RECORDINGS_DIR, `${scenario.name}.json`), 'utf8')) as IStep[];
  const { steps, stoppedBy } = await runScenario(scenario, { baseUrl, outsideUrl, startedAt: RECORDED_AT });
  const wrong = recorded.slice(0, steps.length).flatMap((step, index) => {
    const found = differences(step, steps[index]);
    return found.length > 0 ? [{ request: `${index + 1}. ${step.request}`, differences: found }] : [];
  });
  if (steps.length !== recorded.length)
    wrong.push({
      request: 'whole scenario',
      differences: [`expected ${recorded.length} requests, sent ${steps.length}${stoppedBy ? `: ${stoppedBy}` : ''}`],
    });
  report[scenario.name] = wrong;
  failed += wrong.length;
  process.stdout.write(
    `${wrong.length === 0 ? 'same     ' : 'DIFFERENT'} ${scenario.name}: ${recorded.length} requests, ${wrong.length} differ\n`,
  );
  for (const { request, differences: found } of wrong.slice(0, SHOWN_PER_SCENARIO))
    process.stdout.write(
      `  ${request}\n${found
        .slice(0, 5)
        .map((line) => `    ${line}\n`)
        .join('')}`,
    );
}
const reportFile = path.resolve(import.meta.dirname, '../../.artifacts/api.json');
mkdirSync(path.dirname(reportFile), { recursive: true });
writeFileSync(reportFile, `${JSON.stringify(report, undefined, 2)}\n`);
process.exitCode = failed === 0 ? 0 : 1;
