'use client';

import { type AddressMode, type IAddressDraft, stripAreaPrefix, useDebouncedValue } from '@mu/ui';
import { useEffect, useState } from 'react';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { levelOf, type Place } from '../utils/areas';

const SEARCH_MIN = 5;
const SEARCH_PAUSE_MS = 700;
const NOTHING: readonly never[] = [];

/** Places for what the customer types, those of the chosen ward first. `typed` is empty while nothing is typed. */
export const useStreetSuggestions = (
  typed: string,
  mode: AddressMode,
  { provinceName, districtName, communeName }: IAddressDraft,
): readonly Place[] => {
  const [places, setPlaces] = useState<readonly Place[]>(NOTHING);
  const text = useDebouncedValue(typed.trim(), SEARCH_PAUSE_MS);
  const q = text.length < SEARCH_MIN ? '' : [text, communeName, districtName].filter(Boolean).join(', ');

  useEffect(() => {
    setPlaces(NOTHING);
    if (!q) return undefined;
    let isCurrent = true;
    const query = { q, level: levelOf(mode), ...(provinceName ? { province: provinceName } : {}) };
    answerOf(visitorApi().GET('/api/v1/shipping/address-suggestions', { params: { query } })).then(
      (found) => {
        if (!isCurrent) return;
        const known = found.filter(({ province }) => province !== null);
        const isHere = ({ ward }: Place): boolean =>
          Boolean(ward && communeName) && stripAreaPrefix(ward ?? '') === stripAreaPrefix(communeName ?? '');
        setPlaces([...known.filter(isHere), ...known.filter((place) => !isHere(place))]);
      },
      // Suggestions are a help: without them the customer types on.
      () => undefined,
    );
    return () => {
      isCurrent = false;
    };
  }, [q, mode, provinceName, communeName]);

  return typed === '' ? NOTHING : places;
};
