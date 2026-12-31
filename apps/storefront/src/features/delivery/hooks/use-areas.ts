import type { AddressMode, IAddressDraft, IAddressUnit } from '@mu/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { IAreaLists } from '../utils/areas';

const NOTHING: readonly never[] = [];

interface IAreaListResult {
  readonly units: readonly IAddressUnit[];
  readonly hasFailed: boolean;
}

interface IAreaListState {
  readonly by: unknown;
  readonly round: number;
  readonly units: readonly IAddressUnit[];
  readonly hasFailed: boolean;
}

/** The list `load` answers with, empty until then. `load` is `null` while its parent area is not chosen. */
const useAreaList = (load: (() => Promise<readonly IAddressUnit[]>) | null, round: number): IAreaListResult => {
  const [state, setState] = useState<IAreaListState>();
  const loadedBy = useRef<unknown>(undefined);

  useEffect(() => {
    if (!load) {
      loadedBy.current = undefined;
      return undefined;
    }
    if (loadedBy.current === load) return undefined;
    let isCurrent = true;
    load().then(
      (units) => {
        if (!isCurrent) return;
        loadedBy.current = load;
        setState({ by: load, round, units, hasFailed: false });
      },
      () => {
        if (isCurrent) setState({ by: load, round, units: NOTHING, hasFailed: true });
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [load, round]);

  if (!load || state?.by !== load) return { units: NOTHING, hasFailed: false };
  return { units: state.units, hasFailed: state.hasFailed && state.round === round };
};

/** A code of the other areas is never sent: those since July 2025 begin with a P. */
const provinceOf = (mode: AddressMode, provinceCode: string | undefined): string | null => {
  if (!provinceCode) return null;
  return provinceCode.startsWith('P') === (mode === 'new') ? provinceCode : null;
};

/** What a customer chooses from: the areas inside the ones already chosen. */
export const useAreas = (lists: IAreaLists, mode: AddressMode, { provinceCode, districtCode }: IAddressDraft) => {
  const [round, setRound] = useState(0);
  const retry = useCallback((): void => {
    setRound((count) => count + 1);
  }, []);
  const isNew = mode === 'new';
  const province = provinceOf(mode, provinceCode);
  const parentCode = isNew ? province : (districtCode ?? null);

  const provinces = useAreaList(
    useMemo(() => () => lists.provinces(mode), [lists, mode]),
    round,
  );
  const districts = useAreaList(
    useMemo(() => (isNew || province === null ? null : () => lists.districts(province)), [lists, isNew, province]),
    round,
  );
  const wards = useAreaList(
    useMemo(() => (parentCode ? () => lists.wards(mode, parentCode) : null), [lists, mode, parentCode]),
    round,
  );
  const hasFailed = provinces.hasFailed || districts.hasFailed || wards.hasFailed;
  return { provinces: provinces.units, districts: districts.units, wards: wards.units, hasFailed, retry };
};
