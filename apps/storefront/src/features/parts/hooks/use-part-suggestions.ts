import { useDebouncedValue } from '@mu/ui';
import { useEffect, useState } from 'react';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import type { PartSuggestions } from '../utils/data';

const TYPING_MS = 250;
const MIN_WORDS = 2;

/** What the shop has for the words being typed; `null` until it answered, and it is no harm when it does not. */
export const usePartSuggestions = (text: string): PartSuggestions | null => {
  const words = useDebouncedValue(text.trim(), TYPING_MS);
  const [found, setFound] = useState<{ readonly words: string; readonly suggestions: PartSuggestions } | null>(null);

  useEffect(() => {
    if (words.length < MIN_WORDS) return undefined;
    let isStale = false;
    answerOf(visitorApi().GET('/api/v1/parts/suggestions', { params: { query: { q: words } } }))
      .then((suggestions) => {
        if (!isStale) setFound({ words, suggestions });
      })
      .catch(() => undefined);
    return () => {
      isStale = true;
    };
  }, [words]);

  return found !== null && found.words === text.trim() ? found.suggestions : null;
};
