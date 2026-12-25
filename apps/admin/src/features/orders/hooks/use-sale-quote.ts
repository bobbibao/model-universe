import { useDebouncedValue } from '@mu/ui';
import { useCallback, useEffect, useState } from 'react';
import { problemMessage } from '../../../lib/api/api-problem';
import { quoteSale, type SaleItem, type SaleQuote } from '../utils/direct-sale';

const PAUSE_MS = 250;

interface IAnswer {
  readonly key?: string;
  readonly quote?: SaleQuote;
  readonly problem?: string;
}

/** Asks for the price of the goods whenever they change. The quote before stays until the new one is there. */
export const useSaleQuote = (items: readonly SaleItem[]) => {
  const content = JSON.stringify(items);
  const settled = useDebouncedValue(content, PAUSE_MS);
  const [round, setRound] = useState(0);
  const [answer, setAnswer] = useState<IAnswer>({});
  const settledKey = `${round} ${settled}`;

  useEffect(() => {
    const wanted = JSON.parse(settled) as SaleItem[];
    if (wanted.length === 0) return;
    let isCurrent = true;
    const ask = async (): Promise<void> => {
      try {
        const quote = await quoteSale(wanted);
        if (isCurrent) setAnswer({ key: settledKey, quote });
      } catch (error) {
        if (isCurrent) setAnswer({ key: settledKey, problem: problemMessage(error) });
      }
    };
    void ask();
    return () => {
      isCurrent = false;
    };
  }, [settled, settledKey]);

  const askAgain = useCallback((): void => {
    setRound((count) => count + 1);
  }, []);

  if (items.length === 0) return { quote: undefined, problem: undefined, isAsking: false, askAgain };
  return { ...answer, isAsking: answer.key !== `${round} ${content}`, askAgain };
};
