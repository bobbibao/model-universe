import { useDebouncedValue } from '@mu/ui';
import { useEffect, useEffectEvent, useState } from 'react';

const SEARCH_DELAY_MS = 400;

/** The text of a search box, which looks for it once somebody stops typing. */
export const useSearchText = (current: string, onSearch: (q: string) => void) => {
  const [text, setText] = useState(current);
  const wanted = useDebouncedValue(text.trim(), SEARCH_DELAY_MS);
  const search = useEffectEvent((q: string) => {
    if (q !== current) onSearch(q);
  });
  useEffect(() => {
    search(wanted);
  }, [wanted]);
  return [text, setText] as const;
};
