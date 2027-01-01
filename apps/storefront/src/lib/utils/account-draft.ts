const PREFIX = 'mu-draft:';

const keyOf = (accountId: number, scope: string): string => `${PREFIX}${String(accountId)}:${scope}`;

const storageOf = (): Storage | null => {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
};

/** Reads a draft kept in this tab for one signed-in account. */
export const readAccountDraft = <T>(
  accountId: number,
  scope: string,
  parse: (raw: unknown) => T | undefined,
): T | undefined => {
  const storage = storageOf();
  if (!storage) return undefined;
  try {
    const raw = storage.getItem(keyOf(accountId, scope));
    if (raw === null) return undefined;
    return parse(JSON.parse(raw) as unknown);
  } catch {
    return undefined;
  }
};

/** Keeps a draft in this tab for one signed-in account; ignores storage failures. */
export const writeAccountDraft = (accountId: number, scope: string, value: unknown): void => {
  const storage = storageOf();
  if (!storage) return;
  try {
    storage.setItem(keyOf(accountId, scope), JSON.stringify(value));
  } catch {
    // Without storage the draft lives as long as the page.
  }
};

/** Removes one draft of a signed-in account. */
export const removeAccountDraft = (accountId: number, scope: string): void => {
  const storage = storageOf();
  if (!storage) return;
  try {
    storage.removeItem(keyOf(accountId, scope));
  } catch {
    // Ignore storage failures when clearing.
  }
};

/** Removes all drafts of an account (or every draft in this tab) when signing out. */
export const clearAccountDrafts = (accountId?: number): void => {
  const storage = storageOf();
  if (!storage) return;
  const prefix = accountId === undefined ? PREFIX : `${PREFIX}${String(accountId)}:`;
  try {
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key?.startsWith(prefix)) keys.push(key);
    }
    for (const key of keys) storage.removeItem(key);
  } catch {
    // Ignore storage failures when clearing.
  }
};
