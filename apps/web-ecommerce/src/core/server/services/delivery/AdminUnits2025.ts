import { LRUCache } from 'lru-cache';
import HttpError from '../../../../shared/server/utils/HttpError';
import { sameAreaName } from '../../../../shared/area-names';

// The administrative units in force since 1 July 2025 (34 provinces, communes without districts) and their link to
// the units before it, from the public Vietnam Provinces API (https://provinces.open-api.vn, GSO codes). Customers may
// write the new address; SuperAI and the carriers still route by the legacy province → district → ward, so the
// checkout converts one into the other with these links. Read-only public data, cached a day per process.
// PROVINCES_API_URL points at another instance of the same API.

export interface Unit2025 {
  code: string;
  name: string;
}

// A ward before 1 July 2025, named as SuperAI's lists name it.
export interface LegacyWard {
  provinceName: string;
  districtName: string;
  wardName: string;
}

const base = () => (process.env.PROVINCES_API_URL?.trim() || 'https://provinces.open-api.vn/api').replace(/\/+$/, '');
const DAY_MS = 86_400_000;
const cache = new LRUCache<string, object>({ max: 5000, ttl: DAY_MS });

const get = async <T extends object>(path: string): Promise<T> => {
  const hit = cache.get(path);
  if (hit) return hit as T;
  const response = await fetch(`${base()}${path}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!response?.ok) throw HttpError.serviceUnavailable('The 2025 address lists are temporarily unavailable.');
  const data = (await response.json()) as T;
  cache.set(path, data);
  return data;
};

interface Division {
  code: number;
  name: string;
  province_code?: number;
  district_code?: number;
  districts?: Division[];
  wards?: Division[];
}

const units = (rows: Division[] | undefined): Unit2025[] =>
  (rows || [])
    .map((row) => ({ code: String(row.code), name: String(row.name).trim() }))
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'));

const CODE = /^\d{1,6}$/;
const code = (value: string) => {
  if (!CODE.test(value)) throw HttpError.badRequest('Invalid area code.');
  return value;
};

export const provinces2025 = async () => units(await get<Division[]>('/v2/p/'));

export const wards2025 = async (provinceCode: string) =>
  units((await get<Division>(`/v2/p/${code(provinceCode)}?depth=2`)).wards);

// The legacy wards a 2025 ward was formed from (usually one to four), with their district and province names.
export const legacyWards = async (wardCode: string): Promise<LegacyWard[]> => {
  const rows = await get<Division[]>(`/v2/w/${code(wardCode)}/to-legacies/`);
  return Promise.all(
    rows.map(async (row) => {
      const [district, province] = await Promise.all([
        get<Division>(`/v1/d/${row.district_code}`),
        get<Division>(`/v1/p/${row.province_code}`),
      ]);
      return { provinceName: province.name, districtName: district.name, wardName: row.name };
    }),
  );
};

// The 2025 province and ward of a legacy address (names as SuperAI or the map give them), or null when unknown.
export const fromLegacy = async (
  provinceName: string,
  districtName: string,
  wardName: string,
): Promise<{ province: Unit2025; ward: Unit2025 } | null> => {
  const province = (await get<Division[]>('/v1/p/')).find((row) => sameAreaName(row.name, provinceName));
  if (!province) return null;
  const district = (await get<Division>(`/v1/p/${province.code}?depth=2`)).districts?.find((row) =>
    sameAreaName(row.name, districtName),
  );
  if (!district) return null;
  const ward = (await get<Division>(`/v1/d/${district.code}?depth=2`)).wards?.find((row) =>
    sameAreaName(row.name, wardName),
  );
  if (!ward) return null;
  const found = (await get<{ ward: Division }[]>(`/v2/w/from-legacy/?legacy_code=${ward.code}`))[0]?.ward;
  if (!found) return null;
  const newProvince = (await provinces2025()).find((row) => row.code === String(found.province_code));
  return newProvince ? { province: newProvince, ward: { code: String(found.code), name: found.name } } : null;
};
