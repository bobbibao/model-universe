'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import Api from '@/core/client/api/Api';
import { isTwoLevelAddress, type DeliveryAddress } from '@/shared/fulfillment';
import { bareName as bare, plainName as plain } from '@/shared/area-names';
import type { Map as MapLibreMap, Marker, StyleSpecification } from 'maplibre-gl';

interface Unit {
  code: string;
  name: string;
}
interface Suggestion {
  label: string;
  street: string;
  latitude: number;
  longitude: number;
  placeId?: string;
  province: string | null;
  district: string | null;
  ward: string | null;
}
export type AddressDraft = Partial<DeliveryAddress>;
const sameUnit = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && bare(a) === bare(b);
// new: SuperAI's two-level units since 1 July 2025 (province → ward); old: province → district → ward.
type Mode = 'new' | 'old';
const modeOf = (address: AddressDraft): Mode | null =>
  address.communeCode ? (isTwoLevelAddress(address) ? 'new' : 'old') : address.districtName ? 'old' : null;
const CLEAR_AREAS = {
  provinceCode: undefined,
  provinceName: undefined,
  districtCode: undefined,
  districtName: undefined,
  communeCode: undefined,
  communeName: undefined,
};
const matches = (unit: Unit, query: string) => {
  const needle = bare(query);
  return bare(unit.name).includes(needle) || plain(unit.name).includes(plain(query));
};
const findUnit = (units: Unit[], name: string | null | undefined) => {
  if (!name) return undefined;
  const target = bare(name);
  return units.find((unit) => bare(unit.name) === target);
};

// Province codes of each system: two-level "P29", three-level "79". A code of the other system is never sent.
const fitsMode = (mode: Mode, provinceCode: string) => (mode === 'new' ? /^P\d+$/ : /^\d+$/).test(provinceCode);

const DEFAULT_CENTER: [number, number] = [10.7769, 106.7009]; // Ho Chi Minh City

// A leading house number ("12", "12A", "12/3", "45-47", "Số 12" is not one: the customer typed a word first).
const HOUSE_NUMBER = /^\s*(\d[\w/-]*)(?=\s)/;

// On a phone the on-screen keyboard and the sticky order bar leave little room under a field: the focused field moves
// to the top of the screen so its list of choices is visible (scroll-margin in checkout-payment.css keeps it below the
// header).
const makeRoom = (element: HTMLElement) => {
  if (window.matchMedia('(max-width: 767px)').matches) element.scrollIntoView({ block: 'start', behavior: 'smooth' });
};

// A searchable select over SuperAI's areas (province, district or ward), keyboard friendly.
function UnitSelect({
  label,
  units,
  value,
  onChange,
  disabled,
  placeholder,
}: {
  label: string;
  units: Unit[];
  value?: string;
  onChange: (unit: Unit) => void;
  disabled?: boolean;
  placeholder: string;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const selected = units.find((unit) => unit.code === value);
  const filtered = useMemo(
    () => (query ? units.filter((unit) => matches(unit, query)) : units).slice(0, 80),
    [units, query],
  );
  return (
    <label className="mu-field relative">
      {label}
      <input
        value={open ? query : selected?.name || ''}
        placeholder={placeholder}
        disabled={disabled}
        onFocus={(event) => {
          setQuery('');
          setOpen(true);
          makeRoom(event.currentTarget);
        }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && filtered[0]) {
            event.preventDefault();
            onChange(filtered[0]);
            setOpen(false);
          }
        }}
        role="combobox"
        aria-expanded={open}
        autoComplete="off"
      />
      {open && filtered.length > 0 && (
        <ul
          className="absolute left-0 right-0 top-full z-[1000] max-h-64 overflow-auto rounded-md border border-stroke bg-white shadow-lg dark:border-store-card dark:bg-store-panel"
          role="listbox"
        >
          {filtered.map((unit) => (
            <li key={unit.code}>
              <button
                type="button"
                className={`w-full px-3 py-2 text-left text-sm hover:bg-gray-2 dark:hover:bg-store-card ${unit.code === value ? 'font-semibold' : ''}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onChange(unit);
                  setOpen(false);
                }}
              >
                {unit.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </label>
  );
}

// Address entry that matches SuperAI's area lists (the carriers route by them). Two ways to write it:
//   new (default) the units since 1 July 2025: province/city → ward/commune (SuperAI's two-level codes);
//   old           province/city → district → ward/commune.
// "Use my location", the map pin and the street suggestions fill the areas at once, named in the chosen mode. Used for
// the delivery address and the address book. `compact` (checkout) keeps the map folded away unless the address is
// still empty (a first address is easiest to place on the map).
export default function AddressPicker({
  value,
  onChange: onChangeProp,
  idPrefix = 'address',
  compact = false,
}: {
  value: AddressDraft;
  onChange: (value: AddressDraft) => void;
  idPrefix?: string;
  compact?: boolean;
}) {
  // Callers may pass a new function every render; effects use the latest one without re-running.
  const onChangeRef = useRef(onChangeProp);
  onChangeRef.current = onChangeProp;
  // Every change also updates `latest` at once: a lookup that finishes before the parent re-renders (cached area lists
  // resolve within the same tick) must build on the street it just set, not on the value of the last render.
  const onChange = useRef((next: AddressDraft) => {
    latest.current = next;
    onChangeRef.current(next);
  }).current;
  const t = useTranslations('address');
  const [mode, setModeState] = useState<Mode>(() => modeOf(value) ?? 'new');
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const [provinces, setProvinces] = useState<Unit[]>([]);
  const [districts, setDistricts] = useState<Unit[]>([]);
  const [wards, setWards] = useState<Unit[]>([]);
  const [failed, setFailed] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [locating, setLocating] = useState(false);
  const [mapOpen, setMapOpen] = useState(() => !compact || !(value.communeCode || value.street));
  const mapElement = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const latest = useRef(value);
  latest.current = value;
  const typing = useRef(false);
  // Only the newest lookup (location, pin, suggestion) may fill the form: an older answer arriving late is dropped.
  const lookup = useRef(0);
  // SuperAI's lists, fetched once per page and shared by the selects and the name lookups.
  const lists = useRef(new Map<string, Promise<Unit[]>>());
  const list = (path: string, params?: Record<string, string>) => {
    const key = `${path}?${new URLSearchParams(params).toString()}`;
    let rows = lists.current.get(key);
    if (!rows) {
      rows = Api.get(path, { params, silent: true }).then((response) => {
        setFailed(false);
        return (response.data as Unit[]) || [];
      });
      rows.catch(() => lists.current.delete(key));
      lists.current.set(key, rows);
    }
    return rows;
  };
  const provinceList = (level: Mode) => list(level === 'new' ? '/shipping/provinces2' : '/shipping/provinces');

  // A saved address opens in its own mode.
  useEffect(() => {
    const own = modeOf(value);
    if (own && own !== modeRef.current) setModeState(own);
  }, [value.communeCode, value.districtName]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let active = true;
    setProvinces([]);
    void provinceList(mode)
      .then((rows) => active && setProvinces(rows))
      .catch(() => setFailed(true));
    return () => {
      active = false;
    };
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  // The second list: wards of the province (new) or districts of the province (old).
  useEffect(() => {
    let active = true;
    setDistricts([]);
    if (mode === 'new') setWards([]);
    if (!value.provinceCode || !fitsMode(mode, value.provinceCode)) return;
    const rows =
      mode === 'new'
        ? list('/shipping/communes2', { province: value.provinceCode })
        : list('/shipping/districts', { province: value.provinceCode });
    void rows
      .then((units) => active && (mode === 'new' ? setWards(units) : setDistricts(units)))
      .catch(() => setFailed(true));
    return () => {
      active = false;
    };
  }, [mode, value.provinceCode]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (mode === 'new') return;
    let active = true;
    setWards([]);
    if (!value.districtCode) return;
    void list('/shipping/communes', { district: value.districtCode })
      .then((units) => active && setWards(units))
      .catch(() => setFailed(true));
    return () => {
      active = false;
    };
  }, [mode, value.districtCode]); // eslint-disable-line react-hooks/exhaustive-deps

  // Names (from the map, a suggestion or an older saved address) → SuperAI's units in the given mode. Whatever cannot
  // be matched stays empty for the customer to choose.
  const resolveAreas = async (
    level: Mode,
    names: { province: string | null; district: string | null; ward: string | null },
  ): Promise<AddressDraft> => {
    const province = findUnit(await provinceList(level), names.province);
    if (!province) return { ...CLEAR_AREAS };
    const areas: AddressDraft = { ...CLEAR_AREAS, provinceCode: province.code, provinceName: province.name };
    if (level === 'new') {
      const ward = findUnit(await list('/shipping/communes2', { province: province.code }), names.ward);
      return ward ? { ...areas, communeCode: ward.code, communeName: ward.name } : areas;
    }
    const district = findUnit(await list('/shipping/districts', { province: province.code }), names.district);
    if (!district) return areas;
    Object.assign(areas, { districtCode: district.code, districtName: district.name });
    const ward = findUnit(await list('/shipping/communes', { district: district.code }), names.ward);
    return ward ? { ...areas, communeCode: ward.code, communeName: ward.name } : areas;
  };

  // An older saved address with names but no codes: matched once.
  const resolvedNames = useRef('');
  useEffect(() => {
    if (value.provinceCode || !value.provinceName) return;
    const key = [value.provinceName, value.districtName, value.communeName].join('|');
    if (resolvedNames.current === key) return;
    resolvedNames.current = key;
    const level: Mode = value.districtName ? 'old' : 'new';
    const ticket = ++lookup.current;
    void resolveAreas(level, {
      province: value.provinceName,
      district: value.districtName ?? null,
      ward: value.communeName ?? null,
    })
      .then((areas) => {
        if (ticket !== lookup.current || !areas.provinceCode) return;
        setModeState(level);
        onChange({ ...latest.current, ...areas });
      })
      .catch(() => undefined);
  }, [value.communeCode, value.provinceName, value.districtName, value.communeName]); // eslint-disable-line react-hooks/exhaustive-deps

  // A place (location, pin or suggestion): the street and position at once, then the areas named in the current mode.
  const applyPlace = async (
    place: { street?: string; latitude?: number; longitude?: number },
    names: { province: string | null; district: string | null; ward: string | null } | null,
    ticket = ++lookup.current,
  ) => {
    const level = modeRef.current;
    const position = place.latitude && place.longitude ? { latitude: place.latitude, longitude: place.longitude } : {};
    const street = place.street ? { street: place.street } : {};
    onChange({ ...latest.current, ...street, ...position });
    if (!names) return;
    try {
      const areas = await resolveAreas(level, names);
      if (ticket !== lookup.current || level !== modeRef.current || !areas.provinceCode) return;
      onChange({ ...latest.current, ...areas });
    } catch {
      setFailed(true);
    }
  };

  // The map position or the device location, named in the current mode.
  const locate = async (lat: number, lng: number, keepStreet: boolean) => {
    const ticket = ++lookup.current;
    onChange({ ...latest.current, latitude: lat, longitude: lng });
    try {
      const found = (
        await Api.get('/shipping/reverse', {
          params: { lat, lng, level: modeRef.current === 'new' ? '2' : '3' },
          silent: true,
        })
      ).data as Suggestion | null;
      if (!found || ticket !== lookup.current) return;
      await applyPlace(
        {
          street: keepStreet && latest.current.street?.trim() ? undefined : found.street,
          latitude: lat,
          longitude: lng,
        },
        found,
        ticket,
      );
    } catch {
      /* the position is kept; the areas stay as they were */
    }
  };
  const locateRef = useRef(locate);
  locateRef.current = locate;

  // Switching mode names the same place in the other system: from the pin when there is one, otherwise the province
  // by its name (wards and districts differ between the systems and are chosen again).
  const setMode = (next: Mode) => {
    if (next === modeRef.current) return;
    const before = latest.current;
    modeRef.current = next;
    setModeState(next);
    const ticket = ++lookup.current;
    onChange({ ...before, ...CLEAR_AREAS });
    if (before.latitude && before.longitude) void locate(before.latitude, before.longitude, true);
    else if (before.provinceName)
      void resolveAreas(next, { province: before.provinceName, district: null, ward: null })
        .then((areas) => {
          if (ticket === lookup.current && next === modeRef.current && areas.provinceCode)
            onChange({ ...latest.current, ...areas });
        })
        .catch(() => undefined);
  };

  // The other way round: choosing a province, district or ward moves the map and the pin there (closer for a smaller
  // unit), so the customer only has to tap the door. The pin's earlier position no longer fits the new area and is
  // dropped; a tap or drag on the map saves the exact spot again.
  const showOnMap = async (names: (string | null | undefined)[], zoom: number, ticket = ++lookup.current) => {
    if (!map.current) return;
    const level = modeRef.current === 'new' ? '2' : '3';
    try {
      const rows = (
        await Api.get('/shipping/geocode', {
          params: { q: names.filter(Boolean).join(', '), province: latest.current.provinceName || '', level },
          silent: true,
        })
      ).data as Suggestion[] | null;
      // The geocoder answers an area name with loose POI matches (often in another ward or province), so only a row
      // that sits inside the chosen unit may move the map; with none, the map stays where it was.
      const unit = zoom >= 15 ? 'ward' : zoom >= 13 ? 'district' : 'province';
      const province = latest.current.provinceName;
      let place: Suggestion | null | undefined = rows?.find(
        (row) =>
          sameUnit(row[unit], names[0]) && (unit === 'province' || !province || sameUnit(row.province, province)),
      );
      if (place?.placeId && !(place.latitude && place.longitude))
        place = (await Api.get('/shipping/place', { params: { id: place.placeId, level }, silent: true }))
          .data as Suggestion | null;
      if (!place?.latitude || !place.longitude || ticket !== lookup.current || !map.current) return;
      marker.current?.setLngLat([place.longitude, place.latitude]);
      map.current.flyTo({ center: [place.longitude, place.latitude], zoom, speed: 1.4 });
    } catch {
      /* the map stays where it was */
    }
  };

  // Openmap suggestions carry a place id instead of coordinates: resolve it first.
  const chooseSuggestion = async (suggestion: Suggestion) => {
    typing.current = false;
    setSuggestions([]);
    const ticket = ++lookup.current;
    let place = suggestion;
    if (suggestion.placeId && !(suggestion.latitude && suggestion.longitude)) {
      try {
        const found = (
          await Api.get('/shipping/place', {
            params: { id: suggestion.placeId, level: modeRef.current === 'new' ? '2' : '3' },
            silent: true,
          })
        ).data as Suggestion | null;
        if (found) place = { ...found, street: suggestion.street || found.street };
      } catch {
        /* the suggestion's own names are used */
      }
    }
    if (ticket !== lookup.current) return;
    // The map rarely knows every house: for "12 Trần Phú" it offers 122, 126… The customer's own house number wins
    // over the suggestion's; the road, the areas and the pin come from the suggestion.
    const typedNumber = HOUSE_NUMBER.exec(latest.current.street ?? '')?.[1];
    const suggestedNumber = HOUSE_NUMBER.exec(place.street ?? '')?.[1];
    if (typedNumber && suggestedNumber && typedNumber.toLowerCase() !== suggestedNumber.toLowerCase())
      place = { ...place, street: place.street.replace(suggestedNumber, typedNumber) };
    // A suggestion is a concrete place that shows its ward: choosing it sets the street, the pin and the areas (the
    // server only offers places inside the chosen province). One without a ward keeps the ward already chosen.
    await applyPlace(place, place.ward ? place : null, ticket);
  };

  // The map (MapLibre GL): the Openmap.vn style when the shop has a key, otherwise CARTO raster tiles of OpenStreetMap
  // data (tile.openstreetmap.org is blocked by some Vietnamese networks). Created on the client when the map is shown.
  useEffect(() => {
    if (!mapOpen) return;
    let disposed = false;
    void Promise.all([import('maplibre-gl'), Api.get('/shipping/config').catch(() => ({ data: {} }))]).then(
      ([module, config]) => {
        const maplibregl = module.default;
        if (disposed || !mapElement.current || map.current) return;
        const styleUrl = (config.data as { mapStyleUrl?: string | null }).mapStyleUrl;
        const fallback: StyleSpecification = {
          version: 8,
          sources: {
            carto: {
              type: 'raster',
              tiles: ['a', 'b', 'c', 'd'].map(
                (sub) => `https://${sub}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png`,
              ),
              tileSize: 256,
              attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
            },
          },
          layers: [{ id: 'carto', type: 'raster', source: 'carto' }],
        };
        const start: [number, number] =
          latest.current.latitude && latest.current.longitude
            ? [latest.current.longitude, latest.current.latitude]
            : [DEFAULT_CENTER[1], DEFAULT_CENTER[0]];
        const instance = new maplibregl.Map({
          container: mapElement.current,
          style: styleUrl || fallback,
          center: start,
          zoom: latest.current.latitude ? 16 : 11,
          scrollZoom: false,
          attributionControl: { compact: true },
          // The map's own buttons speak the page's language (MapLibre defaults to English).
          locale: {
            'Map.Title': t('mapTitle'),
            'Marker.Title': t('mapPin'),
            'NavigationControl.ZoomIn': t('mapZoomIn'),
            'NavigationControl.ZoomOut': t('mapZoomOut'),
            'NavigationControl.ResetBearing': t('mapResetBearing'),
            'AttributionControl.ToggleAttribution': t('mapAttribution'),
          },
        });
        instance.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
        const element = document.createElement('div');
        element.className = 'address-pin';
        element.innerHTML = '<span></span>';
        const pin = new maplibregl.Marker({ element, draggable: true, anchor: 'bottom' })
          .setLngLat(start)
          .addTo(instance);
        pin.on('dragend', () => {
          const position = pin.getLngLat();
          void locateRef.current(position.lat, position.lng, false);
        });
        instance.on('click', (event) => {
          pin.setLngLat(event.lngLat);
          void locateRef.current(event.lngLat.lat, event.lngLat.lng, false);
        });
        map.current = instance;
        marker.current = pin;
      },
    );
    return () => {
      disposed = true;
      map.current?.remove();
      map.current = null;
      marker.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapOpen]);

  useEffect(() => {
    if (value.latitude && value.longitude && map.current && marker.current) {
      marker.current.setLngLat([value.longitude, value.latitude]);
      map.current.easeTo({ center: [value.longitude, value.latitude], zoom: Math.max(map.current.getZoom(), 16) });
    }
  }, [value.latitude, value.longitude]);

  // Street suggestions while typing, near the chosen areas.
  useEffect(() => {
    if (!typing.current) return;
    const query = value.street?.trim() || '';
    if (query.length < 5) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      const q = [query, value.communeName, value.districtName].filter(Boolean).join(', ');
      void Api.get('/shipping/geocode', {
        params: { q, province: value.provinceName || '', level: mode === 'new' ? '2' : '3' },
        silent: true,
      })
        .then((response) => {
          const rows = ((response.data as Suggestion[]) || []).filter((row) => row.province);
          const ward = latest.current.communeName;
          setSuggestions([
            ...rows.filter((row) => sameUnit(row.ward, ward)),
            ...rows.filter((row) => !sameUnit(row.ward, ward)),
          ]);
        })
        .catch(() => setSuggestions([]));
    }, 700);
    return () => clearTimeout(timer);
  }, [value.street, value.communeName, value.districtName, value.provinceName, mode]);

  const useMyLocation = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        void locate(position.coords.latitude, position.coords.longitude, false);
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  const chooseProvince = (province: Unit) => {
    if (province.code === latest.current.provinceCode) return;
    onChange({
      ...latest.current,
      ...CLEAR_AREAS,
      provinceCode: province.code,
      provinceName: province.name,
      latitude: undefined,
      longitude: undefined,
    });
    void showOnMap([province.name], 11);
  };
  const chooseWard = (ward: Unit) => {
    if (ward.code === latest.current.communeCode) return;
    onChange({
      ...latest.current,
      communeCode: ward.code,
      communeName: ward.name,
      latitude: undefined,
      longitude: undefined,
    });
    void showOnMap([ward.name, latest.current.districtName, latest.current.provinceName], 15);
  };

  return (
    <div className="address-picker">
      {failed && <p className="mu-note text-danger">{t('masterDataUnavailable')}</p>}
      <div className="address-picker-bar">
        <div className="address-mode" role="radiogroup" aria-label={t('modeLabel')}>
          {(['new', 'old'] as const).map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={mode === option}
              className={mode === option ? 'is-active' : ''}
              onClick={() => setMode(option)}
            >
              {t(option === 'new' ? 'modeNew' : 'modeOld')}
            </button>
          ))}
        </div>
        <div className="address-quick">
          <button type="button" className="address-quick-button" onClick={useMyLocation} disabled={locating}>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="3.5" />
              <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
              <circle cx="12" cy="12" r="7.5" />
            </svg>
            {t(locating ? 'locating' : 'useMyLocation')}
          </button>
          <button
            type="button"
            className={`address-quick-button${mapOpen ? ' is-active' : ''}`}
            aria-expanded={mapOpen}
            onClick={() => setMapOpen((open) => !open)}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0113 0c0 5.4-6.5 11-6.5 11z" />
              <circle cx="12" cy="10" r="2.3" />
            </svg>
            {t(mapOpen ? 'hideMap' : 'showMap')}
          </button>
        </div>
      </div>

      {mapOpen && <div ref={mapElement} className="address-map h-64 w-full overflow-hidden" />}

      {mode === 'new' ? (
        <div className="address-grid is-two">
          <UnitSelect
            label={t('province')}
            placeholder={t('provincePlaceholder')}
            units={provinces}
            value={value.provinceCode}
            onChange={chooseProvince}
          />
          <UnitSelect
            label={t('ward')}
            placeholder={t(value.provinceCode ? 'wardPlaceholder' : 'chooseProvinceFirst')}
            units={wards}
            value={value.communeCode}
            disabled={!value.provinceCode}
            onChange={chooseWard}
          />
        </div>
      ) : (
        <div className="address-grid is-three">
          <UnitSelect
            label={t('province')}
            placeholder={t('provincePlaceholder')}
            units={provinces}
            value={value.provinceCode}
            onChange={chooseProvince}
          />
          <UnitSelect
            label={t('district')}
            placeholder={t(value.provinceCode ? 'districtPlaceholder' : 'chooseProvinceFirst')}
            units={districts}
            value={value.districtCode}
            disabled={!value.provinceCode}
            onChange={(district) => {
              onChange({
                ...latest.current,
                districtCode: district.code,
                districtName: district.name,
                communeCode: undefined,
                communeName: undefined,
                latitude: undefined,
                longitude: undefined,
              });
              void showOnMap([district.name, latest.current.provinceName], 13);
            }}
          />
          <UnitSelect
            label={t('ward')}
            placeholder={t(value.districtCode ? 'wardPlaceholder' : 'chooseDistrictFirst')}
            units={wards}
            value={value.communeCode}
            disabled={!value.districtCode}
            onChange={chooseWard}
          />
        </div>
      )}

      <label className="mu-field relative" htmlFor={`${idPrefix}-street`}>
        {t('street')}
        <input
          id={`${idPrefix}-street`}
          value={value.street || ''}
          placeholder={t('streetPlaceholder')}
          aria-describedby={`${idPrefix}-street-hint`}
          autoComplete="street-address"
          onFocus={(event) => makeRoom(event.currentTarget)}
          onChange={(event) => {
            typing.current = true;
            onChange({ ...latest.current, street: event.target.value });
          }}
          onBlur={() => setTimeout(() => setSuggestions([]), 200)}
        />
        {suggestions.length > 0 && (
          <ul className="absolute left-0 right-0 top-full z-[1000] max-h-64 overflow-auto rounded-md border border-stroke bg-white shadow-lg dark:border-store-card dark:bg-store-panel">
            {suggestions.map((suggestion) => (
              <li key={suggestion.placeId || `${suggestion.latitude},${suggestion.longitude}`}>
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left text-sm hover:bg-gray-2 dark:hover:bg-store-card"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => void chooseSuggestion(suggestion)}
                >
                  {/* The street the waybill gets, then where it is (the map's place names stay out of the way). */}
                  <span className="block font-semibold">{suggestion.street}</span>
                  <span className="block text-xs text-body">
                    {[suggestion.ward, suggestion.district, suggestion.province].filter(Boolean).join(', ')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </label>
      <p id={`${idPrefix}-street-hint`} className="sr-only">
        {t(mode === 'new' ? 'streetHintNew' : 'streetHint')}
      </p>
    </div>
  );
}
