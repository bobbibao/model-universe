'use client';

import { useTranslations } from 'next-intl';
import { useShopFormat } from '@/lib/use-shop-format';
import { useShownTime } from '@/lib/use-shown-time';
import type { Hold } from '../utils/hold';

/** Only their own words: what staff and the system wrote down is for the shop. */
const OWN_WORDS: ReadonlySet<string> = new Set(['customer_dispute', 'cancel_requested']);

const wordOf = (kind: Hold['payments'][number]['kind']): 'forfeit' | 'refund' | 'payment' =>
  kind === 'forfeit' || kind === 'refund' ? kind : 'payment';

/** The money and the steps of a hold. */
export const HoldHistory = ({ payments, events }: Pick<Hold, 'payments' | 'events'>) => {
  const t = useTranslations('reservation');
  const { money } = useShopFormat();
  const { short } = useShownTime();
  return (
    <details>
      <summary className="cursor-pointer font-bold max-[640px]:py-2.5">{t('history')}</summary>
      <ul className="mt-3 space-y-3">
        {payments.map(({ id, kind, amountVnd, externalReference }) => (
          <li key={`p-${String(id)}`} className="mu-note">
            {t(`paymentKinds.${wordOf(kind)}`)} · {money(amountVnd)} · {externalReference}
          </li>
        ))}
        {events.map(({ id, action, reason, createdAt }) => (
          <li key={`e-${String(id)}`} className="mu-note">
            {short(createdAt)} · {t.has(`events.${action}`) ? t(`events.${action}`) : action}
            {OWN_WORDS.has(action) && reason ? ` · ${reason}` : null}
          </li>
        ))}
      </ul>
    </details>
  );
};
