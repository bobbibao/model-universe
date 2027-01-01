import { useCallback, useEffect, useRef } from 'react';
import { readAccountDraft, removeAccountDraft, writeAccountDraft } from '@/lib/utils/account-draft';

interface ISent {
  readonly content: string;
  readonly key: string;
}

export interface IRequestKeyStorage {
  readonly accountId: number;
  readonly scope: string;
}

type SendWithKey = <TAnswer>(
  value: unknown,
  send: (requestKey: string) => Promise<TAnswer>,
  slot?: string,
) => Promise<TAnswer>;

const isSent = (raw: unknown): raw is ISent =>
  typeof raw === 'object' &&
  raw !== null &&
  typeof (raw as Record<string, unknown>).content === 'string' &&
  typeof (raw as Record<string, unknown>).key === 'string';

const parseKeys = (raw: unknown): Map<string, ISent> | undefined => {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const entries = new Map<string, ISent>();
  for (const [slot, value] of Object.entries(raw as Record<string, unknown>)) {
    if (isSent(value)) entries.set(slot, value);
  }
  return entries;
};

const readStored = (storage: IRequestKeyStorage | undefined): Map<string, ISent> =>
  storage
    ? (readAccountDraft(storage.accountId, storage.scope, parseKeys) ?? new Map<string, ISent>())
    : new Map<string, ISent>();

/**
 * The same content sent again, after an answer got lost or the shop refused it, gets the same key and so counts once.
 * After a success it is a new wish, with a new key. A page that sends several things has a `slot` for each.
 * Passing `storage` keeps pending keys in sessionStorage for the same account across sign-in reloads.
 */
export const useRequestKey = (storage?: IRequestKeyStorage): SendWithKey => {
  const accountId = storage?.accountId;
  const scope = storage?.scope;
  const sent = useRef<Map<string, ISent>>(readStored(storage));
  const storageId = accountId !== undefined && scope !== undefined ? `${String(accountId)}:${scope}` : undefined;
  const loadedId = useRef<string | undefined>(storageId);

  useEffect(() => {
    if (loadedId.current === storageId) return;
    loadedId.current = storageId;
    sent.current =
      accountId !== undefined && scope !== undefined ? readStored({ accountId, scope }) : new Map<string, ISent>();
  }, [accountId, scope, storageId]);

  const persist = useCallback((): void => {
    if (accountId === undefined || scope === undefined) return;
    if (sent.current.size === 0) {
      removeAccountDraft(accountId, scope);
      return;
    }
    writeAccountDraft(accountId, scope, Object.fromEntries(sent.current));
  }, [accountId, scope]);

  return useCallback(
    async (value, send, slot = '') => {
      const content = JSON.stringify(value);
      const before = sent.current.get(slot);
      const key = before?.content === content ? before.key : crypto.randomUUID();
      sent.current.set(slot, { content, key });
      persist();
      const answer = await send(key);
      sent.current.delete(slot);
      persist();
      return answer;
    },
    [persist],
  );
};
