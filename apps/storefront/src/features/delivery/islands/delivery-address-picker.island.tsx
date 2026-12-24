'use client';

import {
  AddressPicker,
  useDebouncedValue,
  type AddressMode,
  type IAddressDraft,
  type IAddressPickerLabels,
  type IAddressSuggestion,
  type IAddressUnit,
} from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { createAreaLists, findAreas, keepHouseNumber, levelOf, modeOf, type IAreaLists, type Place } from '../areas';

const SEARCH_MIN = 3;
const SEARCH_PAUSE_MS = 400;
const LOCATE_TIMEOUT_MS = 10_000;
const NOTHING: readonly never[] = [];

const LABEL_KEYS = [
  'modeLabel',
  'modeNew',
  'modeOld',
  'province',
  'provincePlaceholder',
  'district',
  'districtPlaceholder',
  'chooseProvinceFirst',
  'ward',
  'wardPlaceholder',
  'chooseDistrictFirst',
  'street',
  'streetPlaceholder',
  'streetHintNew',
  'streetHintOld',
  'useMyLocation',
  'locating',
  'noMatches',
] as const satisfies readonly (keyof IAddressPickerLabels)[];

/** The list `load` answers with, `undefined` until then. `load` is `null` while its parent area is not chosen. */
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

const useAreas = (lists: IAreaLists, mode: AddressMode, { provinceCode, districtCode }: IAddressDraft) => {
  const [hasFailed, setHasFailed] = useState(false);
  const [fail] = useState(() => () => {
    setHasFailed(true);
  });
  const isNew = mode === 'new';
  const parentCode = isNew ? provinceCode : districtCode;

  const provinces = useAreaList(
    useMemo(() => () => lists.provinces(mode), [lists, mode]),
    fail,
  );
  const districts = useAreaList(
    useMemo(() => (isNew || !provinceCode ? null : () => lists.districts(provinceCode)), [lists, isNew, provinceCode]),
    fail,
  );
  const wards = useAreaList(
    useMemo(() => (parentCode ? () => lists.wards(mode, parentCode) : null), [lists, mode, parentCode]),
    fail,
  );
  return { provinces, districts, wards, hasFailed };
};

const useSuggestions = (typedStreet: string, mode: AddressMode, provinceName: string | undefined) => {
  const [places, setPlaces] = useState<readonly Place[]>(NOTHING);
  const text = useDebouncedValue(typedStreet.trim(), SEARCH_PAUSE_MS);

  useEffect(() => {
    setPlaces(NOTHING);
    if (text.length < SEARCH_MIN) return undefined;
    let isCurrent = true;
    const query = { q: text, level: levelOf(mode), ...(provinceName ? { province: provinceName } : {}) };
    answerOf(visitorApi().GET('/api/v1/shipping/address-suggestions', { params: { query } })).then(
      (found) => {
        if (isCurrent) setPlaces(found);
      },
      // Suggestions are a help: without them the customer types on.
      () => undefined,
    );
    return () => {
      isCurrent = false;
    };
  }, [text, mode, provinceName]);

  return typedStreet === '' ? NOTHING : places;
};

const findPosition = (): Promise<GeolocationPosition> =>
  new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: LOCATE_TIMEOUT_MS,
    });
  });

interface IFoundPlace {
  /** The areas to look for; without them those of the form stay. */
  readonly names?: Pick<Place, 'province' | 'district' | 'ward'>;
  readonly draft?: IAddressDraft;
}

export interface IDeliveryAddressPickerIslandProps {
  readonly value: IAddressDraft;
  readonly onChange: (next: IAddressDraft) => void;
  readonly errorMessage?: string | undefined;
}

/**
 * A delivery address from the areas the carriers know, in the areas since July 2025 or those before. A suggestion or
 * the position of the device fills the areas at once. The page has to load the `addressPicker` texts.
 */
export const DeliveryAddressPickerIsland = ({ value, onChange, errorMessage }: IDeliveryAddressPickerIslandProps) => {
  const t = useTranslations('addressPicker');
  const [lists] = useState(createAreaLists);
  const [mode, setMode] = useState<AddressMode>(() => modeOf(value));
  const [typedStreet, setTypedStreet] = useState('');
  const [isLocating, setIsLocating] = useState(false);
  const [hasNoPosition, setHasNoPosition] = useState(false);
  const { provinces, districts, wards, hasFailed } = useAreas(lists, mode, value);
  const places = useSuggestions(typedStreet, mode, value.provinceName);

  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  }, [value]);
  // Only the newest search may fill the form: an older answer that arrives late is dropped.
  const search = useRef(0);

  const change = (next: IAddressDraft): void => {
    latest.current = next;
    onChange(next);
  };

  const fill = async (level: AddressMode, find: () => Promise<IFoundPlace>): Promise<void> => {
    search.current += 1;
    const ticket = search.current;
    const { names, draft = {} } = await find();
    if (ticket !== search.current) return;
    change({ ...latest.current, ...draft });
    if (!names) return;
    const areas = await findAreas(lists, level, names);
    if (ticket === search.current && areas.provinceCode) {
      change({
        ...latest.current,
        districtCode: undefined,
        districtName: undefined,
        communeCode: undefined,
        communeName: undefined,
        ...areas,
      });
    }
  };

  /** What cannot be found stays for the customer to choose. */
  const fillQuietly = (...wanted: Parameters<typeof fill>): void => {
    fill(...wanted).catch(() => undefined);
  };

  const placeAt = async (level: AddressMode, latitude: number, longitude: number): Promise<Place | null> => {
    const query = { lat: latitude, lng: longitude, level: levelOf(level) };
    return (await answerOf(visitorApi().GET('/api/v1/shipping/reverse', { params: { query } }))).place;
  };

  const isNamedOnly = Boolean(value.provinceName) && !value.provinceCode;
  useEffect(() => {
    // An address that was typed: its areas are found by their names.
    if (!isNamedOnly) return;
    const { provinceName = null, districtName = null, communeName = null } = latest.current;
    fillQuietly(mode, () =>
      Promise.resolve({ names: { province: provinceName, district: districtName, ward: communeName } }),
    );
    // Once, for the address the form opens with.
  }, []);

  const handleChange = (next: IAddressDraft): void => {
    if (next.street !== value.street) setTypedStreet(next.street ?? '');
    change(next);
  };

  const handleModeChange = (next: AddressMode): void => {
    const { latitude, longitude, provinceName = null } = latest.current;
    setMode(next);
    // The same place in the other areas; without a position only the province has the same name in both.
    fillQuietly(next, async () => {
      const place = latitude && longitude ? await placeAt(next, latitude, longitude) : null;
      return place
        ? { names: place, draft: { latitude, longitude } }
        : { names: { province: provinceName, district: null, ward: null } };
    });
  };

  const handleSuggestion = ({ id }: IAddressSuggestion): void => {
    const chosen = places[Number(id)];
    if (!chosen) return;
    const typed = latest.current.street ?? '';
    setTypedStreet('');
    fillQuietly(mode, async () => {
      const query = { id: chosen.placeId ?? '', level: levelOf(mode) };
      const found =
        chosen.placeId !== null && chosen.latitude === null
          ? (await answerOf(visitorApi().GET('/api/v1/shipping/place', { params: { query } }))).place
          : null;
      const { latitude, longitude, ...names } = found ?? chosen;
      const draft = { street: keepHouseNumber(typed, chosen.street), latitude, longitude };
      return names.ward === null ? { draft } : { names, draft };
    });
  };

  const locate = async (): Promise<void> => {
    setIsLocating(true);
    setHasNoPosition(false);
    try {
      const { latitude, longitude } = (await findPosition()).coords;
      const place = await placeAt(mode, latitude, longitude);
      if (!place) throw new Error('No address is known there.');
      setTypedStreet('');
      const street = latest.current.street?.trim() ? {} : { street: place.street };
      await fill(mode, () => Promise.resolve({ names: place, draft: { ...street, latitude, longitude } }));
    } catch {
      setHasNoPosition(true);
    } finally {
      setIsLocating(false);
    }
  };

  const labels = useMemo(() => Object.fromEntries(LABEL_KEYS.map((key) => [key, t(key)])), [t]);
  const trouble = hasFailed ? t('listsFailed') : hasNoPosition ? t('noPosition') : undefined;

  return (
    <AddressPicker
      value={value}
      onChange={handleChange}
      mode={mode}
      onModeChange={handleModeChange}
      provinces={provinces}
      districts={districts}
      wards={wards}
      suggestions={places.map(({ street, province, district, ward }, index) => ({
        id: String(index),
        street,
        province,
        district,
        ward,
      }))}
      onSelectSuggestion={handleSuggestion}
      onLocateClick={() => {
        void locate();
      }}
      isLocating={isLocating}
      errorMessage={errorMessage ?? trouble}
      labels={labels}
    />
  );
};
