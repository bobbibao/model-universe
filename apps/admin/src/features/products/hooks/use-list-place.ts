import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NavigationType, useLocation, useNavigationType } from 'react-router';
import { isReturn, lastScroll, rememberList, rememberScroll } from '../utils/list-place';

const tableOf = (container: HTMLElement | null) =>
  container?.querySelector<HTMLElement>('[data-slot="data-table-scroll"]');

/** Remembers which list this is and how far it was scrolled, and goes back there from a product or by the back button. */
export const useListPlace = (container: RefObject<HTMLElement | null>, hasRows: boolean): void => {
  const location = useLocation();
  const { search } = location;
  const isBack = useNavigationType() === NavigationType.Pop;
  const [place] = useState(() => (isBack || isReturn(location.state) ? lastScroll(search) : undefined));
  const isPlaced = useRef(false);
  const latest = useRef(search);

  useEffect(() => {
    latest.current = search;
    rememberList(search);
  }, [search]);

  useLayoutEffect(() => {
    if (!hasRows || !place || isPlaced.current) return;
    isPlaced.current = true;
    const table = tableOf(container.current);
    if (table) table.scrollTop = place.table;
    if (place.page > 0) globalThis.scrollTo(0, place.page);
  }, [container, hasRows, place]);

  // The cleanup of a layout effect still finds the page as it was left.
  useLayoutEffect(() => {
    const shown = container.current;
    return () => {
      rememberScroll(latest.current, {
        table: Math.round(tableOf(shown)?.scrollTop ?? 0),
        page: Math.round(globalThis.scrollY),
      });
    };
  }, [container]);
};
