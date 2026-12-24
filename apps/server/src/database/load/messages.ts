import type { Client } from 'pg';

/** The new worker tries a message at most this often: `MAX_ATTEMPTS` of the notifications. */
const MAX_ATTEMPTS = 5;

/** The messages it would send, over the table in its new name. */
export const WAITING_MESSAGES = `
  select id, channel from notification_delivery
  where status in ('pending', 'failed') and attempt_count < ${MAX_ATTEMPTS}`;

/** Marks them as not sent, with the reason, so that staff can still read and send each one. Answers how many. */
export async function holdMessages(target: Client): Promise<number> {
  const { rowCount } = await target.query(`
    update notifications.notification_delivery
    set status = 'skipped', last_error = 'Not sent: it was still waiting when the old shop closed.', updated_at = now()
    where id in (select id from (${WAITING_MESSAGES.replace('from ', 'from notifications.')}) waiting)`);
  return rowCount ?? 0;
}
