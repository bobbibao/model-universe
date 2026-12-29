import type { ICheck } from './check.js';
import { backupCheck, databaseCheck } from './checks/database.check.js';
import { googleCheck } from './checks/google.check.js';
import { agentKeysCheck, connectionsKeyCheck, shopKeysCheck } from './checks/keys.check.js';
import { mailCheck, ordersMailCheck } from './checks/mail.check.js';
import { payosCheck, payosPayoutCheck } from './checks/payos.check.js';
import { redisCheck } from './checks/redis.check.js';
import { bankAccountCheck, formCheck, ownerCheck, testOnlyCheck } from './checks/settings.check.js';
import { openmapCheck, superAiCheck } from './checks/shipping.check.js';
import { storageChecks } from './checks/storage.check.js';
import { telegramBotCheck, telegramGroupsCheck } from './checks/telegram.check.js';
import { webPushCheck } from './checks/web-push.check.js';
import { adminAddressCheck, agentServerCheck, shopAddressCheck } from './checks/website.check.js';

/** In the order the owner reads them. */
export const CHECKS: readonly ICheck[] = [
  formCheck,
  testOnlyCheck,
  ownerCheck,
  shopKeysCheck,
  databaseCheck,
  redisCheck,
  shopAddressCheck,
  adminAddressCheck,
  ...storageChecks,
  mailCheck,
  ordersMailCheck,
  telegramBotCheck,
  telegramGroupsCheck,
  bankAccountCheck,
  payosCheck,
  payosPayoutCheck,
  superAiCheck,
  openmapCheck,
  googleCheck,
  webPushCheck,
  agentKeysCheck,
  connectionsKeyCheck,
  agentServerCheck,
  backupCheck,
];
