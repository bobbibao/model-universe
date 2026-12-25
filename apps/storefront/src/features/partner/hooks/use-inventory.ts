'use client';

import { useCallback, useEffect, useState } from 'react';
import { useToast } from '@/components/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { Listing, ListingList } from '../utils/listing';
import { askPartner, type Partner } from '../utils/partner';

const askInventory = async (offset: number) => {
  const [list, partner, categories] = await Promise.all([
    answerOf(visitorApi().GET('/api/v1/partners/listings', { params: { query: { offset } } })),
    askPartner(),
    answerOf(visitorApi().GET('/api/v1/categories')),
  ]);
  return { list, partner, categories };
};
interface IInventory extends Awaited<ReturnType<typeof askInventory>> {
  readonly list: ListingList;
  readonly partner: Partner | null;
}

const readListing = (listingId: number): Promise<Listing> =>
  answerOf(visitorApi().GET('/api/v1/partners/listings/{listingId}', { params: { path: { listingId } } }));

/** The listings of a seller and the one that is open. `linkedId` opens the one a notice of the shop links to. */
export const useInventory = (linkedId: number | null) => {
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [inventory, setInventory] = useState<IInventory | null>(null);
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<Listing | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    try {
      setInventory(await askInventory(offset));
      setHasFailed(false);
    } catch {
      setHasFailed(true);
    }
  }, [offset]);
  useEffect(() => {
    void load();
  }, [load]);

  /** Whether it went well; a refusal is told, and what is open stays. */
  const run = useCallback(
    async (work: () => Promise<void>): Promise<boolean> => {
      setIsBusy(true);
      try {
        await work();
        return true;
      } catch (error) {
        notify({ tone: 'danger', title: problemText(error) });
        return false;
      } finally {
        setIsBusy(false);
      }
    },
    [notify, problemText],
  );
  const open = useCallback(
    (id: number): Promise<boolean> =>
      run(async () => {
        setSelected(await readListing(id));
      }),
    [run],
  );
  useEffect(() => {
    if (linkedId !== null) void open(linkedId);
  }, [linkedId, open]);

  /** Sends a step or a new listing, and shows what the server made of it. */
  const send = async (work: () => Promise<Listing>, doneText: (listing: Listing) => string): Promise<boolean> => {
    const isDone = await run(async () => {
      const next = await work();
      setSelected(next);
      notify({ tone: 'success', title: doneText(next) });
      await load();
    });
    // Somebody at the shop may have taken a step, or something was sold: a refusal shows the listing as it is now.
    if (!isDone && selected) setSelected(await readListing(selected.id).catch(() => selected));
    return isDone;
  };

  return { inventory, offset, setOffset, selected, setSelected, isBusy, hasFailed, load, open, send };
};
