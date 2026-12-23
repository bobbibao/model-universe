interface IArea {
  readonly code: string;
  readonly name: string;
}

const PROVINCES: readonly IArea[] = [
  { code: '79', name: 'Thành phố Hồ Chí Minh' },
  { code: '01', name: 'Thành phố Hà Nội' },
];
const DISTRICTS: Readonly<Record<string, readonly IArea[]>> = {
  '79': [
    { code: '760', name: 'Quận 1' },
    { code: '764', name: 'Quận Gò Vấp' },
  ],
  '01': [{ code: '001', name: 'Quận Ba Đình' }],
};
const COMMUNES: Readonly<Record<string, readonly IArea[]>> = {
  '760': [{ code: '26734', name: 'Phường Bến Thành' }],
  '764': [{ code: '26875', name: 'Phường 6' }],
  '001': [{ code: '00001', name: 'Phường Phúc Xá' }],
};
/** The two-level units used since 1 July 2025. */
const PROVINCES_2025: readonly IArea[] = [
  { code: 'P79', name: 'Thành phố Hồ Chí Minh' },
  { code: 'P01', name: 'Thành phố Hà Nội' },
];
const COMMUNES_2025: Readonly<Record<string, readonly IArea[]>> = {
  P79: [
    { code: 'P79C26734', name: 'Phường Sài Gòn' },
    { code: 'P79C26875', name: 'Phường An Hội Đông' },
  ],
  P01: [{ code: 'P01C00001', name: 'Phường Ba Đình' }],
};

const areas = (url: URL): readonly object[] | undefined => {
  const query = (name: string) => url.searchParams.get(name) ?? '';
  switch (url.pathname.replace('/v1/platform/areas/', '')) {
    case 'province':
      return PROVINCES;
    case 'district':
      return DISTRICTS[query('province')] ?? [];
    case 'commune':
      return COMMUNES[query('district')] ?? [];
    case 'provinces':
      return PROVINCES_2025;
    case 'communes':
      return (COMMUNES_2025[query('province_code')] ?? []).map(({ code, name }) => ({
        commune_code: code,
        commune_name: name,
      }));
    default:
      return undefined;
  }
};

const PLACE = {
  properties: {
    name: 'Chợ Bến Thành',
    housenumber: '12',
    street: 'Lê Lợi',
    locality: 'Phường Bến Thành',
    district: 'Quận 1',
    city: 'Thành phố Hồ Chí Minh',
  },
  geometry: { coordinates: [106.7004, 10.7731] },
};

/** SuperAI's public area lists and the map search. The shop has no carrier token here, so it simulates waybills. */
export const answerCarrier = (url: URL): object | undefined => {
  if (url.pathname === '/map/api/' || url.pathname === '/map/reverse') return { features: [PLACE] };
  const data = areas(url);
  return data && { error: false, message: 'ok', data };
};
