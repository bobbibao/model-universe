import { runScenario } from '../src/recording/run-scenario.ts';
import { opening } from '../src/scenarios/opening.ts';
import { saveAdminSessions } from './new/admin-session.ts';
import { OUTSIDE_URL, SERVER, STORE_URL } from './targets.ts';

/** Staff, stock and approved rules, as an owner sets them up; on a second run the shop just refuses to repeat them. */
// eslint-disable-next-line no-restricted-syntax -- Playwright reads the default export.
export default async () => {
  const { stoppedBy } = await runScenario(opening, {
    baseUrl: STORE_URL,
    outsideUrl: OUTSIDE_URL,
    server: SERVER,
    startedAt: new Date(),
  });
  if (stoppedBy !== undefined) throw new Error(`The shop at ${STORE_URL} is not ready: ${stoppedBy}`);
  if (SERVER === 'new') await saveAdminSessions();
};
