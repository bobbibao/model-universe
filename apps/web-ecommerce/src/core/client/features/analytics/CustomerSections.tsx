'use client';

// The customers tab beyond the headline figures: who the customers are, where each one stands, who to message now,
// how they came and how they stay, and every account in one sortable list.
import { useMemo, useState } from 'react';
import Link from '@/i18n/navigation';
import { sharePercent, type AnalyticsReport, type CustomerProfile, type CustomerSegment } from '@/shared/analytics';
import { Bars, Card, Donut, Kpi } from './parts';
import { SEGMENTS, segmentLabel, tierLabel, type CustomerInsights } from './customerInsights';

type Format = {
  money: (value: number | null | undefined) => string;
  count: (value: number) => string;
  label: (value: string) => string;
};

const decimal = (value: number | null, digits = 1) =>
  value === null ? '—' : value.toLocaleString('vi-VN', { maximumFractionDigits: digits });

export const shortDate = (value: string | null) =>
  value
    ? new Date(value).toLocaleDateString('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        day: '2-digit',
        month: '2-digit',
        year: '2-digit',
      })
    : '—';

// The last instant of the period: recency is measured from here, as on the server.
export const periodEnd = (report: AnalyticsReport) => `${report.to}T23:59:59.999+07:00`;

// "3 ngày trước", "Hôm nay".
export const ago = (value: string | null, end: string) => {
  if (!value) return '—';
  const days = Math.max(0, Math.floor((Date.parse(end) - Date.parse(value)) / 86_400_000));
  return days === 0 ? 'Hôm nay' : `${days} ngày trước`;
};

function CustomerLink({ item }: { item: CustomerProfile }) {
  return (
    <span className="ana-person">
      <Link href={`/admin/customers/${item.userId}`}>{item.name}</Link>
      <small>{item.phone || item.email}</small>
    </span>
  );
}

// Figures about the whole customer base, the segments and the lists of people to act on. Shown under the period KPIs.
export function CustomerSummary({
  report,
  crm,
  money,
  count,
}: { report: AnalyticsReport; crm: CustomerInsights } & Format) {
  const end = periodEnd(report);
  const points = report.customers.points;
  const actions = [
    crm.interested.length && {
      tone: 'warn',
      title: `${count(crm.interested.length)} khách đang quan tâm, chưa mua`,
      text: 'Đã xem, thêm giỏ hoặc thả tim gần đây. Nhắn tư vấn hoặc gửi mã ưu đãi cho mẫu họ xem.',
    },
    crm.slipping.length && {
      tone: 'warn',
      title: `${count(crm.slipping.length)} khách có nguy cơ rời`,
      text: `Đã mua nhưng hơn 90 ngày chưa quay lại, tổng đã chi ${money(crm.slipping.reduce((a, b) => a + b.spentVnd, 0))}.`,
    },
    report.customers.checkouts.abandoned && {
      tone: 'warn',
      title: `${count(report.customers.checkouts.abandoned)} khách bỏ dở thanh toán`,
      text: `Giỏ ${money(report.customers.checkouts.abandonedVnd)} chưa trả. Xem bảng "Thanh toán bỏ dở" bên dưới.`,
    },
    crm.canRedeem.length && {
      tone: 'info',
      title: `${count(crm.canRedeem.length)} khách đủ điểm đổi voucher`,
      text: `${count(points.outstanding)} điểm chưa dùng. Nhắc khách đổi điểm để kéo đơn tiếp theo.`,
    },
    crm.neverBought && {
      tone: 'info',
      title: `${count(crm.neverBought)} tài khoản chưa từng mua`,
      text: `Thời gian từ lúc tạo tài khoản tới đơn đầu: trung vị ${decimal(crm.daysToFirstOrder)} ngày.`,
    },
  ].filter(Boolean) as { tone: string; title: string; text: string }[];

  return (
    <>
      <section className="ana-kpis is-compact" aria-label="Toàn bộ khách hàng">
        <Kpi
          label="Tổng tài khoản"
          value={count(crm.accounts)}
          sub={`${count(crm.activeInPeriod)} khách hoạt động trong thời gian đã chọn`}
          hint="Tài khoản khách tạo tới ngày cuối đã chọn"
        />
        <Kpi
          label="Đã từng mua"
          value={count(crm.buyers)}
          sub={`${sharePercent(crm.buyers, crm.accounts).toLocaleString('vi-VN')}% tài khoản`}
        />
        <Kpi
          label="Mua từ 2 lần"
          value={`${sharePercent(crm.repeatBuyers, crm.buyers).toLocaleString('vi-VN')}%`}
          sub={`${count(crm.repeatBuyers)} khách · TB ${decimal(crm.ordersPerBuyer)} đơn/khách`}
        />
        <Kpi
          label="Giá trị trọn đời TB"
          value={money(crm.clvVnd)}
          sub={
            crm.daysBetweenOrders === null
              ? 'Chưa có khách mua lại'
              : `Mua lại sau TB ${decimal(crm.daysBetweenOrders)} ngày`
          }
          hint="Tổng đã chi của khách đã mua chia cho số khách đó"
        />
      </section>

      {actions.length > 0 && (
        <section className="ana-insights" aria-label="Việc nên làm với khách">
          {actions.map((item) => (
            <article key={item.title} className={`is-${item.tone}`}>
              <strong>{item.title}</strong>
              <p>{item.text}</p>
            </article>
          ))}
        </section>
      )}

      <section className="ana-grid-2">
        <Card
          title="Phân khúc khách hàng"
          note="Theo lần mua gần nhất và lần ghé shop gần nhất, tính tới ngày cuối đã chọn"
        >
          <ul className="ana-segments">
            {SEGMENTS.map((segment) => {
              const slice = crm.segments.find((item) => item.label === segment.label);
              return (
                <li key={segment.id} data-segment={segment.id}>
                  <span>
                    <b>{segment.label}</b>
                    <small>{segment.hint}</small>
                  </span>
                  <strong>{count(slice?.value ?? 0)}</strong>
                  <small>{slice?.amountVnd ? money(slice.amountVnd) : '—'}</small>
                </li>
              );
            })}
          </ul>
        </Card>
        <Card
          title="Hạng thành viên"
          note={`${count(points.earned)} điểm được cộng, ${count(points.used)} điểm đã dùng trong thời gian đã chọn · ${count(points.outstanding)} điểm khách đang giữ`}
        >
          <Bars slices={crm.tiers} format={count} unit="khách" />
        </Card>
      </section>

      <Card
        title="Khách đang quan tâm nhưng chưa mua"
        note="Có xem, thêm giỏ hoặc thả tim trong thời gian đã chọn mà chưa đặt đơn nào. Ưu tiên người thêm giỏ nhiều."
      >
        {crm.interested.length ? (
          <div className="ana-table-wrap">
            <table className="ana-table">
              <thead>
                <tr>
                  <th>Khách</th>
                  <th>Mẫu đang để ý</th>
                  <th>Lượt xem</th>
                  <th>Thêm giỏ</th>
                  <th>Thả tim</th>
                  <th>Báo có hàng</th>
                  <th>Đã mua trước đây</th>
                  <th>Lần cuối ghé</th>
                </tr>
              </thead>
              <tbody>
                {crm.interested.slice(0, 20).map((item) => (
                  <tr key={item.userId}>
                    <td>
                      <CustomerLink item={item} />
                    </td>
                    <td className="ana-cell-wrap">{item.interests || '—'}</td>
                    <td>{count(item.views)}</td>
                    <td>{count(item.cartAdds)}</td>
                    <td>{count(item.wishlist)}</td>
                    <td>{count(item.restockAlerts)}</td>
                    <td>{item.orders ? `${count(item.orders)} đơn · ${money(item.spentVnd)}` : 'Chưa'}</td>
                    <td>{ago(item.lastSeenAt, end)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="ana-muted">Không có khách nào xem mà chưa mua trong thời gian này.</p>
        )}
      </Card>

      <section className="ana-grid-2">
        <Card title="Khách có nguy cơ rời" note="Đã mua nhưng hơn 90 ngày chưa quay lại, chi nhiều nhất trước">
          {crm.slipping.length ? (
            <div className="ana-table-wrap">
              <table className="ana-table">
                <thead>
                  <tr>
                    <th>Khách</th>
                    <th>Đơn</th>
                    <th>Đã chi</th>
                    <th>Đơn gần nhất</th>
                  </tr>
                </thead>
                <tbody>
                  {crm.slipping.slice(0, 15).map((item) => (
                    <tr key={item.userId}>
                      <td>
                        <CustomerLink item={item} />
                      </td>
                      <td>{count(item.orders)}</td>
                      <td>{money(item.spentVnd)}</td>
                      <td>{item.daysSinceOrder === null ? '—' : `${count(item.daysSinceOrder)} ngày`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="ana-muted">Chưa có khách nào quá 90 ngày chưa mua lại.</p>
          )}
        </Card>
        <Card title="Khách đủ điểm đổi voucher" note="Điểm có thể dùng ngay, nhiều nhất trước">
          {crm.canRedeem.length ? (
            <ol className="ana-rank">
              {crm.canRedeem.slice(0, 10).map((item, index) => (
                <li key={item.userId}>
                  <span className="ana-rank-no">{index + 1}</span>
                  <Link href={`/admin/customers/${item.userId}`}>{item.name}</Link>
                  <small>{tierLabel(item.tier)}</small>
                  <b>{count(item.pointsAvailable)} điểm</b>
                </li>
              ))}
            </ol>
          ) : (
            <p className="ana-muted">Chưa có khách nào đủ điểm đổi voucher.</p>
          )}
        </Card>
      </section>
    </>
  );
}

// How the customers came, what they are worth and how each signup month did, then every account.
export function CustomerDeepDive({
  report,
  crm,
  money,
  count,
  label,
}: { report: AnalyticsReport; crm: CustomerInsights } & Format) {
  return (
    <>
      <section className="ana-grid-2">
        <Card title="Khách theo tổng đã chi" note="Khách đã mua, theo tổng tiền hàng từ trước tới ngày cuối đã chọn">
          <Bars slices={crm.spendBands} format={count} unit="khách" />
        </Card>
        <Card title="Số đơn mỗi khách" note="Bao nhiêu khách mua 1 lần, bao nhiêu khách quay lại">
          <Bars slices={crm.orderCounts} format={count} unit="khách" />
        </Card>
      </section>
      <section className="ana-grid-2">
        <Card title="Cách tạo tài khoản">
          <Donut slices={crm.signups} money={money} unit="khách" />
        </Card>
        <Card title="Nguồn của đơn đầu tiên" note="Khách đã mua đến từ đâu ở lần mua đầu">
          <Donut
            slices={crm.firstSources.map((slice) => ({ ...slice, label: label(slice.label) }))}
            money={money}
            unit="khách"
          />
        </Card>
      </section>
      <section className="ana-grid-2">
        <Card title="Khách theo tỉnh/thành" note="Theo đơn gần nhất, hoặc địa chỉ đã lưu nếu chưa mua">
          <Bars slices={crm.provinces} format={count} unit="khách" />
        </Card>
        <Card
          title="Giới tính và liên hệ"
          note={`${count(crm.withPhone)}/${count(crm.accounts)} khách có số điện thoại · TB ${decimal(crm.viewsPerActive)} lượt xem mỗi khách hoạt động`}
        >
          <Donut slices={crm.genders} money={money} unit="khách" />
        </Card>
      </section>
      <Card
        title="Khách theo tháng tạo tài khoản"
        note="Mỗi nhóm tháng: bao nhiêu người đã mua, mua lại và đã chi bao nhiêu"
      >
        {report.customers.cohorts.length ? (
          <div className="ana-table-wrap">
            <table className="ana-table">
              <thead>
                <tr>
                  <th>Tháng</th>
                  <th>Tài khoản</th>
                  <th>Đã mua</th>
                  <th>Tỉ lệ mua</th>
                  <th>Mua lại</th>
                  <th>Đã chi</th>
                  <th>Chi TB / tài khoản</th>
                </tr>
              </thead>
              <tbody>
                {report.customers.cohorts.map((row) => (
                  <tr key={row.month}>
                    <td>
                      T{Number(row.month.slice(5))}/{row.month.slice(0, 4)}
                    </td>
                    <td>{count(row.accounts)}</td>
                    <td>{count(row.buyers)}</td>
                    <td>{sharePercent(row.buyers, row.accounts).toLocaleString('vi-VN')}%</td>
                    <td>{count(row.repeat)}</td>
                    <td>{money(row.spentVnd)}</td>
                    <td>{money(row.accounts ? row.spentVnd / row.accounts : 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="ana-muted">Chưa có tài khoản khách.</p>
        )}
      </Card>
      <CustomerDirectory report={report} money={money} count={count} label={label} />
    </>
  );
}

type SortKey =
  | 'name'
  | 'segment'
  | 'tier'
  | 'orders'
  | 'spentVnd'
  | 'aovVnd'
  | 'periodSpentVnd'
  | 'daysSinceOrder'
  | 'views'
  | 'cartAdds'
  | 'wishlist'
  | 'pointsAvailable'
  | 'lastSeenAt'
  | 'joinedAt';

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'name', label: 'Khách' },
  { key: 'segment', label: 'Phân khúc' },
  { key: 'tier', label: 'Hạng' },
  { key: 'orders', label: 'Đơn' },
  { key: 'spentVnd', label: 'Đã chi' },
  { key: 'aovVnd', label: 'TB/đơn' },
  { key: 'periodSpentVnd', label: 'Chi trong thời gian đã chọn' },
  { key: 'daysSinceOrder', label: 'Đơn gần nhất' },
  { key: 'views', label: 'Xem' },
  { key: 'cartAdds', label: 'Thêm giỏ' },
  { key: 'wishlist', label: 'Thả tim' },
  { key: 'pointsAvailable', label: 'Điểm' },
  { key: 'lastSeenAt', label: 'Lần cuối ghé' },
  { key: 'joinedAt', label: 'Tạo tài khoản' },
];

const TIER_ORDER = ['MEMBER', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND'];
const SEGMENT_ORDER: CustomerSegment[] = ['new', 'active', 'atRisk', 'lapsed', 'browsing', 'dormant'];

function sortValue(item: CustomerProfile, key: SortKey): number | string {
  switch (key) {
    case 'name':
      return item.name.toLocaleLowerCase('vi');
    case 'segment':
      return SEGMENT_ORDER.indexOf(item.segment);
    case 'tier':
      return TIER_ORDER.indexOf(item.tier);
    case 'daysSinceOrder':
      return item.daysSinceOrder ?? Number.MAX_SAFE_INTEGER;
    case 'lastSeenAt':
    case 'joinedAt':
      return item[key] ? Date.parse(item[key]!) : 0;
    default:
      return item[key] ?? -1;
  }
}

// Every customer account, filterable by segment and searchable by name, email or phone.
function CustomerDirectory({ report, money, count }: { report: AnalyticsReport } & Format) {
  const [segment, setSegment] = useState<CustomerSegment | 'all'>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'spentVnd', desc: true });
  const end = periodEnd(report);
  const rows = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('vi');
    return report.customers.profiles
      .filter((item) => segment === 'all' || item.segment === segment)
      .filter(
        (item) =>
          !needle ||
          [item.name, item.email, item.phone ?? ''].some((value) => value.toLocaleLowerCase('vi').includes(needle)),
      )
      .sort((a, b) => {
        const x = sortValue(a, sort.key);
        const y = sortValue(b, sort.key);
        const order = typeof x === 'string' ? x.localeCompare(String(y), 'vi') : x - (y as number);
        return sort.desc ? -order : order;
      });
  }, [report, segment, query, sort]);
  const toggle = (key: SortKey) =>
    setSort((current) => ({
      key,
      desc: current.key === key ? !current.desc : key !== 'name' && key !== 'daysSinceOrder',
    }));

  return (
    <Card
      title="Danh sách khách hàng"
      note={`${count(rows.length)}/${count(report.customers.profiles.length)} khách · Bấm tên cột để sắp xếp. Lượt xem, thêm giỏ và cột chi trong thời gian đã chọn chỉ tính những ngày đang xem.`}
    >
      <div className="ana-directory-tools">
        <div className="ana-chips" role="group" aria-label="Lọc theo phân khúc">
          <button type="button" className={segment === 'all' ? 'is-active' : ''} onClick={() => setSegment('all')}>
            Tất cả
          </button>
          {SEGMENTS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={segment === item.id ? 'is-active' : ''}
              onClick={() => setSegment(item.id)}
              title={item.hint}
            >
              {item.label}
            </button>
          ))}
        </div>
        <input
          type="search"
          className="ana-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Tìm tên, email, số điện thoại"
          aria-label="Tìm khách"
        />
      </div>
      {rows.length ? (
        <div className="ana-table-wrap is-tall">
          <table className="ana-table">
            <thead>
              <tr>
                {COLUMNS.map((column) => (
                  <th
                    key={column.key}
                    aria-sort={sort.key === column.key ? (sort.desc ? 'descending' : 'ascending') : undefined}
                  >
                    <button type="button" className="ana-sort" onClick={() => toggle(column.key)}>
                      {column.label}
                      {sort.key === column.key && <span aria-hidden="true">{sort.desc ? ' ↓' : ' ↑'}</span>}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((item) => (
                <tr key={item.userId}>
                  <td>
                    <CustomerLink item={item} />
                  </td>
                  <td>
                    <span className="ana-tag" data-segment={item.segment}>
                      {segmentLabel(item.segment)}
                    </span>
                  </td>
                  <td>{tierLabel(item.tier)}</td>
                  <td>
                    {count(item.orders)}
                    {item.cancelled > 0 && <small className="ana-sub"> · huỷ {count(item.cancelled)}</small>}
                  </td>
                  <td>{money(item.spentVnd)}</td>
                  <td>{money(item.aovVnd)}</td>
                  <td>{item.periodOrders ? `${money(item.periodSpentVnd)} (${count(item.periodOrders)})` : '—'}</td>
                  <td>{item.daysSinceOrder === null ? '—' : ago(item.lastOrderAt, end)}</td>
                  <td>{count(item.views)}</td>
                  <td>{count(item.cartAdds)}</td>
                  <td>{count(item.wishlist)}</td>
                  <td>{count(item.pointsAvailable)}</td>
                  <td>{ago(item.lastSeenAt, end)}</td>
                  <td>{shortDate(item.joinedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="ana-muted">Không có khách nào khớp.</p>
      )}
    </Card>
  );
}
