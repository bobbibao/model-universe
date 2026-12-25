'use client';

import type { AddressMode, IAddressDraft, IAddressUnit } from '@mu/ui';
import { useEffect, useMemo, useState } from 'react';
import type { IAreaLists } from '../utils/areas';

const NOTHING: readonly never[] = [];

/** The list `load` answers with, empty until then. `load` is `null` while its parent area is not chosen. */
const useAreaList = (
  load: (() => Promise<readonly IAddressUnit[]>) | null,
  onFail: () => void,
): readonly IAddressUnit[] => {
  const [loaded, setLoaded] = useState<{ readonly by: unknown; readonly units: readonly IAddressUnit[] }>();

  useEffect(() => {
    if (!load) return undefined;
    let isCurrent = true;
    load().then(
      (units) => {
        if (isCurrent) setLoaded({ by: load, units });
      },
      () => {
        if (isCurrent) onFail();
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [load, onFail]);

  return loaded?.by === load ? loaded.units : NOTHING;
};

/** A code of the other areas is never sent: those since July 2025 begin with a P. */
const provinceOf = (mode: AddressMode, provinceCode: string | undefined): string | null => {
  if (!provinceCode) return null;
  return provinceCode.startsWith('P') === (mode === 'new') ? provinceCode : null;
};

/** What a customer chooses from: the areas inside the ones already chosen. */
export const useAreas = (lists: IAreaLists, mode: AddressMode, { provinceCode, districtCode }: IAddressDraft) => {
  const [hasFailed, setHasFailed] = useState(false);
  const [fail] = useState(() => () => {
    setHasFailed(true);
  });
  const isNew = mode === 'new';
  const province = provinceOf(mode, provinceCode);
  const parentCode = isNew ? province : (districtCode ?? null);

  const provinces = useAreaList(
    useMemo(() => () => lists.provinces(mode), [lists, mode]),
    fail,
  );
  const districts = useAreaList(
    useMemo(() => (isNew || province === null ? null : () => lists.districts(province)), [lists, isNew, province]),
    fail,
  );
  const wards = useAreaList(
    useMemo(() => (parentCode ? () => lists.wards(mode, parentCode) : null), [lists, mode, parentCode]),
    fail,
  );
  return { provinces, districts, wards, hasFailed };
};
