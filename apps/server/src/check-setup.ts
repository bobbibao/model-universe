import 'reflect-metadata';
import { setDefaultResultOrder } from 'node:dns';
import { readSettings } from '#platform/config/read-settings.js';
import { CHECKS } from './check-setup/checks.js';
import { runChecks } from './check-setup/run-checks.js';

const GRACE_MS = 15_000;

// As in the worker: payOS payouts accept only an allowlisted IPv4 address.
setDefaultResultOrder('ipv4first');

// Tells the owner of a new installation what is right, wrong or left empty in infra/.env.platform.
const isReady = await runChecks(CHECKS, readSettings(), (line) => process.stdout.write(`${line}\n`));
process.exitCode = isReady ? 0 : 1;
// A check that came too late has this long to delete the object it wrote; without one the process ends at once.
setTimeout(() => process.exit(), GRACE_MS).unref();
