// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useRequestKey } from '@/hooks/use-request-key';
import { clearAccountDrafts } from '@/lib/utils/account-draft';

const echo = (key: string) => Promise.resolve(key);
const lost = (keys: string[]) => (key: string) => {
  keys.push(key);
  return Promise.reject(new TypeError('No answer.'));
};

afterEach(() => {
  sessionStorage.clear();
});

describe('the key of a request', () => {
  it('stays the same until the shop has the request, and is new for the next wish', async () => {
    const { result } = renderHook(() => useRequestKey());
    const refund = { amountVnd: 50_000, reason: 'Đổi ý' };
    const keys: string[] = [];
    await expect(result.current(refund, lost(keys))).rejects.toThrow('No answer.');
    await expect(result.current(refund, lost(keys))).rejects.toThrow('No answer.');
    const accepted = await result.current(refund, echo);
    expect(keys).toEqual([accepted, accepted]);
    expect(await result.current(refund, echo)).not.toBe(accepted);
  });

  it('changes with the content, and is kept for each thing a page sends', async () => {
    const { result } = renderHook(() => useRequestKey());
    const keys: string[] = [];
    await expect(result.current({ amountVnd: 1 }, lost(keys), 'first')).rejects.toThrow();
    expect(await result.current({ amountVnd: 1 }, echo, 'second')).not.toBe(keys[0]);
    expect(await result.current({ amountVnd: 1 }, echo, 'first')).toBe(keys[0]);
    await expect(result.current({ amountVnd: 1 }, lost(keys), 'first')).rejects.toThrow();
    expect(await result.current({ amountVnd: 2 }, echo, 'first')).not.toBe(keys[1]);
  });

  it('survives remount for the same account, stays isolated across accounts, and clears on success or sign-out', async () => {
    const item = { name: 'HG Aerial', evidenceIds: [40, 41, 42] };
    const keys: string[] = [];
    const first = renderHook(() => useRequestKey({ accountId: 7, scope: 'basket-keys' }));
    await expect(first.result.current(item, lost(keys), 'row-2')).rejects.toThrow('No answer.');
    first.unmount();

    const otherAccount = renderHook(() => useRequestKey({ accountId: 8, scope: 'basket-keys' }));
    expect(await otherAccount.result.current(item, echo, 'row-2')).not.toBe(keys[0]);
    otherAccount.unmount();

    const sameAccount = renderHook(() => useRequestKey({ accountId: 7, scope: 'basket-keys' }));
    expect(await sameAccount.result.current(item, echo, 'row-2')).toBe(keys[0]);
    expect(sessionStorage.length).toBe(0);

    await expect(sameAccount.result.current(item, lost(keys), 'row-2')).rejects.toThrow('No answer.');
    expect(sessionStorage.length).toBe(1);
    clearAccountDrafts(7);
    expect(sessionStorage.length).toBe(0);
  });
});
