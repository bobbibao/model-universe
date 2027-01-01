import type { operations } from '@mu/api-client';

type ConnectionsView = operations['AdminConnectionController_list_v1']['responses'][200]['content']['application/json'];
export type ConnectionSwitch = ConnectionsView['switches'][number];
export type Connection = ConnectionsView['connections'][number];
export type ConnectionRequest =
  operations['AdminConnectionRequestController_get_v1']['responses'][200]['content']['application/json'];
export type Scope = Connection['scopes'][number];

/** What the owner turns on and off, each at once and for everybody. */
export const SWITCHES: Readonly<
  Record<ConnectionSwitch['name'], { readonly label: string; readonly description: string }>
> = {
  admin: {
    label: 'Quản trị viên kết nối ứng dụng',
    description: 'Tắt là mọi ứng dụng của quản trị viên mất quyền ngay.',
  },
  shop: {
    label: 'Khách kết nối ứng dụng của họ',
    description:
      'Khách làm việc với đơn hàng, điểm và tài khoản của chính họ. Họ kết nối ở trang tài khoản. Tắt là mọi khách mất quyền ngay.',
  },
  'shop-bridge': {
    label: 'Khách làm được mọi việc như trên web',
    description: 'Tắt thì ứng dụng của khách chỉ còn tìm hàng, đặt hàng, trả tiền, xem đơn và điểm thưởng.',
  },
};

export const PERSONAL_SCOPE: Scope = 'customers:read';

type ScopeArea = Extract<Scope, `${string}:write`> extends `${infer Area}:write` ? Area : never;

/** What an admin allows, in the words of the consent page and of the list of the connections. */
const AREAS: readonly { readonly area: ScopeArea; readonly label: string; readonly short: string }[] = [
  { area: 'products', label: 'Sản phẩm, tồn kho, giá bán và giá nhập', short: 'sản phẩm' },
  { area: 'orders', label: 'Đơn hàng, giao hàng và trả hàng', short: 'đơn hàng' },
  { area: 'money', label: 'Thu chi, hoàn tiền và báo cáo', short: 'thu chi' },
  { area: 'trade', label: 'Thu mua, cầm cố, giữ hàng và đối tác', short: 'thu mua, cầm cố' },
  { area: 'promotion', label: 'Khuyến mãi, quảng cáo và thị trường', short: 'khuyến mãi' },
  { area: 'ai', label: 'Khu vực AI', short: 'AI' },
  { area: 'shop', label: 'Tài khoản, liên hệ, thông báo, chính sách, nhật ký', short: 'tài khoản, nhật ký' },
];

/** What an application may do now: what the person allowed, without what somebody blocked since. */
export const openScopesOf = ({ scopes, blockedScopes }: Connection): readonly Scope[] =>
  scopes.filter((scope) => !blockedScopes.includes(scope));

/** What of `scopes` is allowed after one of them changes. Changing something needs to see it. */
export const withScope = (
  scopes: readonly Scope[],
  allowed: readonly Scope[],
  scope: Scope,
  isWanted: boolean,
): readonly Scope[] => {
  const [area] = scope.split(':');
  const isAlong = (known: Scope) => known === `${area}:${isWanted ? 'read' : 'write'}`;
  return scopes.filter((known) => (known === scope || isAlong(known) ? isWanted : allowed.includes(known)));
};

/** The areas nobody allowed the application when it was connected. */
export const missingAreasOf = (scopes: readonly Scope[]): readonly string[] =>
  AREAS.flatMap(({ area, short }) => {
    if (scopes.includes(`${area}:write`)) return [];
    return [scopes.includes(`${area}:read`) ? `thay đổi ${short}` : short];
  });

/** The areas an application asks for. */
export const areasOf = (scopes: readonly Scope[]) =>
  AREAS.flatMap(({ area, label }) => {
    const read = scopes.find((scope) => scope === `${area}:read`);
    const write = scopes.find((scope) => scope === `${area}:write`);
    return read || write ? [{ label, read, write }] : [];
  });

/** For the list of the connections: "Xem và thay đổi sản phẩm; xem đơn hàng, dữ liệu cá nhân". */
export const scopesText = (scopes: readonly Scope[]): string => {
  const changing = AREAS.filter(({ area }) => scopes.includes(`${area}:write`));
  const reading = [
    ...AREAS.filter((known) => scopes.includes(`${known.area}:read`) && !changing.includes(known)),
    ...(scopes.includes(PERSONAL_SCOPE) ? [{ short: 'dữ liệu cá nhân' }] : []),
  ];
  const text = [
    ...(changing.length > 0 ? [`xem và thay đổi ${changing.map(({ short }) => short).join(', ')}`] : []),
    ...(reading.length > 0 ? [`xem ${reading.map(({ short }) => short).join(', ')}`] : []),
  ].join('; ');
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
};
