import { useEffect, useEffectEvent, useRef, useState } from 'react';

const SEARCH_DELAY_MS = 400;

/** The text of a search box, which looks for it once somebody stops typing and follows external URL changes. */
export const useSearchText = (current: string, onSearch: (q: string) => void) => {
  const [text, setText] = useState(current);
  const previousCurrent = useRef(current);
  const previousText = useRef(text);
  const pending = useRef<string[]>([]);

  const search = useEffectEvent((q: string) => {
    const target = pending.current.at(-1) ?? current;
    if (q !== target) {
      pending.current.push(q);
      onSearch(q);
    }
  });

  useEffect(() => {
    if (current === previousCurrent.current) return;
    previousCurrent.current = current;
    const match = pending.current.indexOf(current);
    if (match !== -1) {
      pending.current.splice(0, match + 1);
      return;
    }
    pending.current = [];
    previousText.current = current;
    setText(current);
  }, [current]);

  useEffect(() => {
    if (text === previousText.current) return;
    previousText.current = text;
    const trimmed = text.trim();
    const timer = setTimeout(() => {
      search(trimmed);
    }, SEARCH_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [text]);

  return [text, setText] as const;
};
