import type { AddressMode, IAddressDraft, IAddressUnit } from '@mu/ui';
import { stripAreaPrefix } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { CLEAR_AREAS, createAreaLists, findAreas, keepHouseNumber, levelOf, modeOf, type Place } from '../utils/areas';
import { makeRoomFor } from '../utils/make-room';
import { type IPosition, useAddressMap } from '../hooks/use-address-map';
import { useAreas } from '../hooks/use-areas';
import { useStreetSuggestions } from '../hooks/use-street-suggestions';
import { AreaSelect } from './area-select';

const MODES = ['new', 'old'] as const satisfies readonly AddressMode[];
const LOCATE_TIMEOUT_MS = 10_000;
const GEO_PERMISSION_DENIED = 1;
const GEO_TIMEOUT = 3;
/** A click on a suggestion comes after the field lost the focus. */
const CLOSE_AFTER_MS = 200;
const LINE = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: '1.8' } as const;
const PROVINCE_ZOOM = 11;
const DISTRICT_ZOOM = 13;
const WARD_ZOOM = 15;

type AreaNames = Pick<Place, 'province' | 'district' | 'ward'>;
type LocationError = 'denied' | 'unavailable' | 'timeout';

const LOCATION_ERROR_KEY = {
  denied: 'locationDenied',
  unavailable: 'locationUnavailable',
  timeout: 'locationTimeout',
} as const satisfies Record<LocationError, string>;

const locationErrorOf = (code: number | undefined): LocationError => {
  if (code === GEO_PERMISSION_DENIED) return 'denied';
  if (code === GEO_TIMEOUT) return 'timeout';
  return 'unavailable';
};

const positionOf = ({ latitude, longitude }: Pick<IAddressDraft, 'latitude' | 'longitude'>): IPosition | null =>
  latitude && longitude ? { latitude, longitude } : null;

const isSameArea = (one: string | null | undefined, other: string | null | undefined): boolean =>
  Boolean(one && other) && stripAreaPrefix(one ?? '') === stripAreaPrefix(other ?? '');

const placeAt = async (level: AddressMode, { latitude, longitude }: IPosition): Promise<Place | null> => {
  const query = { lat: latitude, lng: longitude, level: levelOf(level) };
  return (await answerOf(visitorApi().GET('/api/v1/shipping/reverse', { params: { query } }))).place;
};

/** Suggestions of some maps come without a position: the place itself has it. */
const resolvePlace = async (level: AddressMode, place: Place): Promise<Place> => {
  if (place.placeId === null || positionOf(place)) return place;
  const query = { id: place.placeId, level: levelOf(level) };
  return (await answerOf(visitorApi().GET('/api/v1/shipping/place', { params: { query } }))).place ?? place;
};

export interface IDeliveryAddressPickerProps {
  readonly value: IAddressDraft;
  readonly onChange: (next: IAddressDraft) => void;
  readonly idPrefix?: string;
  /** The map stays folded away unless the address is still empty. */
  readonly isCompact?: boolean;
}

/**
 * A delivery address in the areas the carriers know, those since July 2025 or those before. The position of the
 * device, the pin on the map and the suggestions for the street fill the areas at once. The page has to load the
 * `address` texts.
 */
export const DeliveryAddressPicker = ({
  value,
  onChange,
  idPrefix = 'address',
  isCompact = false,
}: IDeliveryAddressPickerProps) => {
  const t = useTranslations('address');
  const tCommon = useTranslations('common');
  const [lists] = useState(createAreaLists);
  const [mode, setMode] = useState<AddressMode>(() => modeOf(value));
  const [typed, setTyped] = useState('');
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<LocationError>();
  const [isMapOpen, setIsMapOpen] = useState(() => !isCompact || (!value.communeCode && !value.street));
  const { provinces, districts, wards, hasFailed, retry } = useAreas(lists, mode, value);
  const places = useStreetSuggestions(typed, mode, value);

  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  }, [value]);
  // Only the newest search may fill the form: an older answer that arrives late is dropped.
  const search = useRef(0);
  const startSearch = (): (() => boolean) => {
    search.current += 1;
    const ticket = search.current;
    return () => ticket === search.current;
  };

  const change = (next: IAddressDraft): void => {
    latest.current = { ...latest.current, ...next };
    onChange(latest.current);
  };

  const fillAreas = async (level: AddressMode, names: AreaNames, isNewest: () => boolean): Promise<void> => {
    const areas = await findAreas(lists, level, names);
    if (isNewest() && areas.provinceCode) change({ ...CLEAR_AREAS, ...areas });
  };

  /** The place of the pin or of the device: its areas, and its street where none is typed yet. */
  const locate = async (level: AddressMode, position: IPosition, shouldKeepStreet: boolean): Promise<void> => {
    const isNewest = startSearch();
    change(position);
    const place = await placeAt(level, position);
    if (!place || !isNewest()) return;
    if (place.street && !(shouldKeepStreet && latest.current.street?.trim())) change({ street: place.street });
    await fillAreas(level, place, isNewest);
  };

  const map = useAddressMap({
    isOpen: isMapOpen,
    position: positionOf(value),
    onPick: (position) => {
      // The position stays; the areas are as they were.
      locate(mode, position, false).catch(() => undefined);
    },
  });

  const ownMode = value.communeCode || value.districtName ? modeOf(value) : null;
  useEffect(() => {
    if (ownMode) setMode(ownMode);
  }, [ownMode]);

  const named = value.provinceCode ? '' : [value.provinceName, value.districtName, value.communeName].join('|');
  useEffect(() => {
    // An older address that was typed: its areas are found by their names.
    const { provinceName, districtName = null, communeName = null } = latest.current;
    if (!provinceName || latest.current.provinceCode) return;
    const names = { province: provinceName, district: districtName, ward: communeName };
    fillAreas(modeOf(latest.current), names, startSearch()).catch(() => undefined);
  }, [named]);

  const handleMode = (next: AddressMode): void => {
    if (next === mode) return;
    const { provinceName = null } = latest.current;
    const position = positionOf(latest.current);
    setMode(next);
    change(CLEAR_AREAS);
    // The same place in the other areas; without a pin only the province has the same name in both.
    const names = { province: provinceName, district: null, ward: null };
    (position ? locate(next, position, true) : fillAreas(next, names, startSearch())).catch(() => undefined);
  };

  /** Shows a chosen area, so that the customer only has to tap the door. A map often names places elsewhere. */
  const showArea = async (kind: keyof AreaNames, names: readonly (string | undefined)[], zoom: number) => {
    if (!map.isShown()) return;
    const isNewest = startSearch();
    const { provinceName } = latest.current;
    const query = { q: names.filter(Boolean).join(', '), province: provinceName ?? '', level: levelOf(mode) };
    const found = await answerOf(visitorApi().GET('/api/v1/shipping/address-suggestions', { params: { query } }));
    const place = found.find(
      (row) =>
        isSameArea(row[kind], names[0]) &&
        (kind === 'province' || !provinceName || isSameArea(row.province, provinceName)),
    );
    const position = place && positionOf(await resolvePlace(mode, place));
    if (position && isNewest()) map.show(position, zoom);
  };
  /** The pin of before is not in a newly chosen area. */
  const chooseArea = (areas: IAddressDraft, ...shown: Parameters<typeof showArea>): void => {
    change({ ...areas, latitude: undefined, longitude: undefined });
    showArea(...shown).catch(() => undefined);
  };
  const chooseProvince = ({ code, name }: IAddressUnit): void => {
    if (code === value.provinceCode) return;
    chooseArea({ ...CLEAR_AREAS, provinceCode: code, provinceName: name }, 'province', [name], PROVINCE_ZOOM);
  };
  const chooseDistrict = ({ code, name }: IAddressUnit): void => {
    const areas = { districtCode: code, districtName: name, communeCode: undefined, communeName: undefined };
    chooseArea(areas, 'district', [name, value.provinceName], DISTRICT_ZOOM);
  };
  const chooseWard = ({ code, name }: IAddressUnit): void => {
    if (code === value.communeCode) return;
    const names = [name, value.districtName, value.provinceName];
    chooseArea({ communeCode: code, communeName: name }, 'ward', names, WARD_ZOOM);
  };

  const choosePlace = async (suggested: Place): Promise<void> => {
    const isNewest = startSearch();
    setTyped('');
    const place = await resolvePlace(mode, suggested).catch(() => suggested);
    if (!isNewest()) return;
    const street = keepHouseNumber(latest.current.street ?? '', suggested.street || place.street);
    change({ ...(street && { street }), ...positionOf(place) });
    // A place without a ward keeps the areas already chosen.
    if (place.ward !== null) await fillAreas(mode, place, isNewest);
  };

  const locateDevice = (): void => {
    setLocationError(undefined);
    const geolocation = navigator.geolocation as Geolocation | undefined;
    if (!geolocation) {
      setLocationError('unavailable');
      return;
    }
    setIsLocating(true);
    geolocation.getCurrentPosition(
      ({ coords }) => {
        setTyped('');
        locate(mode, { latitude: coords.latitude, longitude: coords.longitude }, false)
          .catch(() => {
            setLocationError('unavailable');
          })
          .finally(() => {
            setIsLocating(false);
          });
      },
      (error) => {
        setIsLocating(false);
        setLocationError(locationErrorOf(error.code));
      },
      { enableHighAccuracy: true, timeout: LOCATE_TIMEOUT_MS },
    );
  };

  const isNew = mode === 'new';
  const provinceSelect = (
    <AreaSelect
      label={t('province')}
      placeholder={t('provincePlaceholder')}
      units={provinces}
      value={value.provinceCode}
      onChange={chooseProvince}
    />
  );
  return (
    <div className="address-picker">
      {hasFailed && (
        <div role="alert" className="address-picker-alert">
          <span>{t('masterDataUnavailable')}</span>
          <button type="button" className="store-text-link" onClick={retry}>
            {tCommon('retry')}
          </button>
        </div>
      )}
      <div className="address-picker-bar">
        <div className="address-mode" role="radiogroup" aria-label={t('modeLabel')}>
          {MODES.map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={mode === option}
              className={mode === option ? 'is-active' : ''}
              onClick={() => {
                handleMode(option);
              }}
            >
              {t(option === 'new' ? 'modeNew' : 'modeOld')}
            </button>
          ))}
        </div>
        <div className="address-quick">
          <button
            type="button"
            className="address-quick-button"
            onClick={locateDevice}
            disabled={isLocating}
            aria-busy={isLocating}
            aria-describedby={locationError ? `${idPrefix}-location-note` : undefined}
          >
            <svg {...LINE} strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3.5" />
              <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
              <circle cx="12" cy="12" r="7.5" />
            </svg>
            {t(isLocating ? 'locating' : 'useMyLocation')}
          </button>
          <button
            type="button"
            className={`address-quick-button${isMapOpen ? ' is-active' : ''}`}
            aria-expanded={isMapOpen}
            onClick={() => {
              setIsMapOpen((isOpen) => !isOpen);
            }}
          >
            <svg {...LINE} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0113 0c0 5.4-6.5 11-6.5 11z" />
              <circle cx="12" cy="10" r="2.3" />
            </svg>
            {t(isMapOpen ? 'hideMap' : 'showMap')}
          </button>
          {locationError && (
            <p id={`${idPrefix}-location-note`} role="status" className="address-location-note">
              {t(LOCATION_ERROR_KEY[locationError])}
            </p>
          )}
        </div>
      </div>

      {isMapOpen && <div ref={map.element} className="address-map h-64 w-full overflow-hidden" />}

      {isNew ? (
        <div className="address-grid is-two">
          {provinceSelect}
          <AreaSelect
            label={t('ward')}
            placeholder={t(value.provinceCode ? 'wardPlaceholder' : 'chooseProvinceFirst')}
            units={wards}
            value={value.communeCode}
            isDisabled={!value.provinceCode}
            onChange={chooseWard}
          />
        </div>
      ) : (
        <div className="address-grid is-three">
          {provinceSelect}
          <AreaSelect
            label={t('district')}
            placeholder={t(value.provinceCode ? 'districtPlaceholder' : 'chooseProvinceFirst')}
            units={districts}
            value={value.districtCode}
            isDisabled={!value.provinceCode}
            onChange={chooseDistrict}
          />
          <AreaSelect
            label={t('ward')}
            placeholder={t(value.districtCode ? 'wardPlaceholder' : 'chooseDistrictFirst')}
            units={wards}
            value={value.communeCode}
            isDisabled={!value.districtCode}
            onChange={chooseWard}
          />
        </div>
      )}

      <label className="mu-field relative" htmlFor={`${idPrefix}-street`}>
        {t('street')}
        <input
          id={`${idPrefix}-street`}
          value={value.street ?? ''}
          placeholder={t('streetPlaceholder')}
          aria-describedby={`${idPrefix}-street-hint`}
          autoComplete="street-address"
          onFocus={(event) => {
            makeRoomFor(event.currentTarget);
          }}
          onChange={(event) => {
            setTyped(event.target.value);
            change({ street: event.target.value });
          }}
          onBlur={() => {
            setTimeout(() => {
              setTyped('');
            }, CLOSE_AFTER_MS);
          }}
        />
        {places.length > 0 && (
          <ul className="absolute left-0 right-0 top-full z-[1000] max-h-64 overflow-auto rounded-md border border-stroke bg-white shadow-lg dark:border-store-card dark:bg-store-panel">
            {places.map((place) => (
              <li key={place.placeId ?? `${String(place.latitude)},${String(place.longitude)}`}>
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left text-sm hover:bg-gray-2 dark:hover:bg-store-card"
                  onMouseDown={(event) => {
                    event.preventDefault();
                  }}
                  onClick={() => {
                    choosePlace(place).catch(() => undefined);
                  }}
                >
                  <span className="block font-semibold">{place.street}</span>
                  <span className="block text-xs text-body">
                    {[place.ward, place.district, place.province].filter(Boolean).join(', ')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </label>
      <p id={`${idPrefix}-street-hint`} className="sr-only">
        {t(isNew ? 'streetHintNew' : 'streetHint')}
      </p>
    </div>
  );
};
