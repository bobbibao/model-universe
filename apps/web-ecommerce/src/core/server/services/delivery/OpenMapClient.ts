import HttpError from '../../../../shared/server/utils/HttpError';
import type { GeoSuggestion } from './Geocoder';

// Openmap.vn (https://docs.openmap.vn): Vietnamese address search with province → district → ward names
// (`admin_v2=false`), the units SuperAI and the carriers route by. Server-side key OPENMAP_API_KEY for autocomplete,
// place detail and reverse geocoding; the map style
// uses OPENMAP_MAP_KEY (a key restricted to the shop's domain in the Openmap dashboard, since the browser sees it), or
// the same key when no separate one is set.

const env = (name: string) => process.env[name]?.trim() ?? '';
export const openMapKey = () => env('OPENMAP_API_KEY');
export const openMapStyleUrl = () => {
  const key = env('OPENMAP_MAP_KEY') || openMapKey();
  return key ? `https://maptiles.openmap.vn/styles/day-v1/style.json?apikey=${encodeURIComponent(key)}` : null;
};
const BASE = 'https://mapapis.openmap.vn/v1';

// `twoLevel`: names as the units since 1 July 2025 (province → ward, `admin_v2=true`).
const get = async <T>(path: string, params: Record<string, string>, twoLevel = false): Promise<T> => {
  const url = new URL(`${BASE}${path}`);
  for (const [key, value] of Object.entries({ ...params, admin_v2: String(twoLevel), apikey: openMapKey() }))
    url.searchParams.set(key, value);
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!response?.ok) throw HttpError.serviceUnavailable('Address suggestions are temporarily unavailable.');
  return (await response.json()) as T;
};

const WARD = /^(phường|xã|thị trấn|đặc khu)\s/i;
const DISTRICT = /^(quận|huyện|thị xã|thành phố)\s/i;
const PROVINCE = /^(thành phố|tỉnh)\s/i;

// Parts of a street line that belong to the address itself: a house number, a lane, a block or a hamlet.
const ADDRESS_PART =
  /^(\d|số\s|so\s|hẻm|hem\s|ngõ|ngách|kiệt|lô\s|block|tòa|toà|tầng|căn\s|kp\s|khu phố|ấp\s|thôn\s|tổ\s|đường\s|phố\s)/i;

// The geocoder puts the name of a place (a shop, a company, a monument, a neighbourhood) around the street, e.g.
// "Lẩu Băng Chuyền, 12 Nguyễn Huệ" or "17 Phố Trần Nguyên Hãn, French Quarter"; a waybill wants only the street: the
// run of address parts from the first one, else the last part (the road), else the line as it is.
export const streetLine = (street: string) => {
  // Place names are joined to the street with a comma or a dash ("Đại Học Bách Khoa - 268 Lý Thường Kiệt").
  const parts = street
    .split(/,|\s[-–]\s/)
    .map((part) => part.trim())
    .filter(Boolean);
  const start = parts.findIndex((part) => ADDRESS_PART.test(part));
  if (start < 0) return parts.length > 1 ? parts[parts.length - 1] : street.trim();
  let end = start;
  while (end + 1 < parts.length && ADDRESS_PART.test(parts[end + 1])) end++;
  return parts.slice(start, end + 1).join(', ');
};

// "12 Lê Lợi, phường Bến Nghé, quận 1, thành phố Hồ Chí Minh" → street, ward, district, province. The province is the
// last part; the district the one before it; the ward the one before that (each only when its prefix fits).
export const splitAddress = (parts: string[]) => {
  const clean = parts.map((part) => part.trim()).filter(Boolean);
  if (clean.length < 2) return { street: clean.join(', '), ward: null, district: null, province: null };
  let index = clean.length - 1;
  const province = clean[index];
  // Without a recognisable province the line is not an address the carriers can route ("UBND phường X, 32, Nguyễn
  // Huệ"): no area names are guessed from it.
  if (!PROVINCE.test(province))
    return { street: streetLine(clean.join(', ')), ward: null, district: null, province: null };
  index -= 1;
  const district = index >= 0 && DISTRICT.test(clean[index]) ? clean[index--] : null;
  const ward = index >= 0 && WARD.test(clean[index]) ? clean[index--] : null;
  return { street: streetLine(clean.slice(0, index + 1).join(', ')), ward, district, province };
};

interface Prediction {
  description: string;
  place_id: string;
  structured_formatting?: { main_text?: string; secondary_text?: string };
  terms?: { value: string }[];
}
interface GoogleResult {
  formatted_address?: string;
  name?: string;
  geometry?: { location?: { lat: number; lng: number } };
  address_components?: { long_name: string }[];
  place_id?: string;
}

const fromResult = (result: GoogleResult): GeoSuggestion | null => {
  const location = result.geometry?.location;
  if (!location) return null;
  const parts = result.formatted_address
    ? result.formatted_address.split(',')
    : (result.address_components || []).map((part) => part.long_name);
  const { street, ward, district, province } = splitAddress(parts);
  return {
    label: result.formatted_address || result.name || street,
    street: street || result.name || '',
    latitude: location.lat,
    longitude: location.lng,
    province,
    district,
    ward,
  };
};

// Suggestions without coordinates; the chosen one is resolved with `placeDetail`.
export const autocomplete = async (
  query: string,
  near?: { latitude: number; longitude: number } | null,
  twoLevel = false,
) => {
  const data = await get<{ predictions?: Prediction[] }>(
    '/autocomplete',
    { input: query, ...(near ? { location: `${near.latitude},${near.longitude}`, radius: '50' } : {}) },
    twoLevel,
  );
  return (data.predictions || []).slice(0, 6).map((prediction) => {
    const { street, ward, district, province } = splitAddress(prediction.description.split(','));
    return {
      label: prediction.description,
      street: street || prediction.structured_formatting?.main_text || '',
      placeId: prediction.place_id,
      province,
      district,
      ward,
    };
  });
};

export const placeDetail = async (placeId: string, twoLevel = false) => {
  const data = await get<{ result?: GoogleResult }>('/place', { ids: placeId, format: 'google' }, twoLevel);
  return data.result ? fromResult(data.result) : null;
};

export const reverse = async (latitude: number, longitude: number, twoLevel = false) => {
  const data = await get<{ results?: GoogleResult[] }>(
    '/geocode/reverse',
    { latlng: `${latitude},${longitude}` },
    twoLevel,
  );
  const first = data.results?.[0];
  const result = first ? fromResult(first) : null;
  return result ? { ...result, latitude, longitude } : null;
};
