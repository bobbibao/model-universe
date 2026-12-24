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

/** What SuperAI asks for any parcel. Only the new shop has a token here, and it makes up its waybills. */
const PRICES = {
  services: [
    { carrier_id: 1, carrier_name: 'GHN', shipment_fee: 32_000, insurance_fee: 5000 },
    { carrier_id: 2, carrier_name: 'Viettel Post', shipment_fee: 41_000, insurance_fee: 5000 },
  ].map((service) => ({ ...service, estimated_pickup: 'Hôm nay', estimated_delivery: '2 – 3 ngày' })),
};

const WAREHOUSES = {
  warehouses: [
    {
      ...{ code: 'KHO01', name: 'Kho thử', phone: '0900000009', address: '9 Đường Mẫu', status: '1' },
      ...{ commune_name: 'Phường Sài Gòn', district_name: '', province_name: 'Thành phố Hồ Chí Minh' },
    },
  ],
};
const OF_THE_ACCOUNT: Readonly<Record<string, object>> = {
  '/v1/platform/orders/price': PRICES,
  '/v1/platform/warehouses': WAREHOUSES,
};

/** SuperAI's public area lists, what it answers an account, and the map search. */
export const answerCarrier = (url: URL): object | undefined => {
  if (url.pathname === '/map/api/' || url.pathname === '/map/reverse') return { features: [PLACE] };
  const data = OF_THE_ACCOUNT[url.pathname] ?? areas(url);
  return data && { error: false, message: 'ok', data };
};
