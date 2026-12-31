import { formatDateTime, formatVnd } from '@mu/ui';
import type { ReactNode } from 'react';
import { roleLabel } from '../utils/agent-labels';
import type { IPlannedAction } from '../utils/proposal';

type Body = IPlannedAction['body'];

const text = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? String(value) : '';
const list = (value: unknown): readonly string[] => (Array.isArray(value) ? value.map(text) : []);
const vnd = (value: unknown): string => formatVnd(Number(value ?? 0));
const because = ({ reason }: Body): string => (reason ? `: ${text(reason)}` : '');

const PLATFORMS: Readonly<Record<string, string>> = {
  meta: 'Facebook/Instagram',
  google: 'Google Tìm kiếm',
  tiktok: 'TikTok',
};
const CHANNELS: Readonly<Record<string, string>> = {
  web: 'Trang bán hàng',
  outlet: 'Kênh bán giảm giá',
};
const STOCK_STATUSES: Readonly<Record<string, string>> = {
  restock: 'nhập lại kho',
  available: 'mở bán',
  quarantine: 'cách ly',
  donation_pending: 'chờ quyên góp',
  recycle: 'tái chế',
};

/** What a customer will read. */
const Preview = ({ title, children }: { readonly title: string; readonly children: ReactNode }) => (
  <span className="mt-2 block rounded-control border border-ivory-line bg-fill p-3 dark:border-strokedark dark:bg-boxdark-2">
    <span className="mb-1 block text-xs font-semibold text-muted dark:text-bodydark">{title}</span>
    {children}
  </span>
);

const Skus = ({ of }: { readonly of: unknown }) => (
  <>
    {list(of).length} mã: <span className="break-all text-muted dark:text-bodydark">{list(of).join(', ')}</span>
  </>
);

const AdCopy = ({ body }: { readonly body: Body }) => (
  <Preview title="Mẫu quảng cáo">
    {body.headline ? <strong className="block">{text(body.headline)}</strong> : null}
    {body.primary_text ? <span className="block">{text(body.primary_text)}</span> : null}
    {list(body.headlines).length > 0 ? <strong className="block">{list(body.headlines).join(' | ')}</strong> : null}
    {list(body.descriptions).map((description) => (
      <span key={description} className="block">
        {description}
      </span>
    ))}
    {body.ad_text ? <span className="block">{text(body.ad_text)}</span> : null}
    {list(body.keywords).length > 0 ? (
      <span className="block text-xs text-muted dark:text-bodydark">Từ khóa: {list(body.keywords).join(', ')}</span>
    ) : null}
  </Preview>
);

const SENTENCES: Readonly<Record<string, (body: Body) => ReactNode>> = {
  apply_discount: (body) => (
    <>
      Giảm <strong>{text(body.percent)}%</strong> trong <strong>{text(body.duration_days)} ngày</strong> cho{' '}
      {body.category ? <strong>cả nhóm {text(body.category)}</strong> : <Skus of={body.skus} />}
    </>
  ),
  switch_channel: (body) => {
    const channel = text(body.to_channel);
    return (
      <>
        Chuyển sang kênh <strong>{CHANNELS[channel] ?? channel}</strong> <Skus of={body.skus} />
      </>
    );
  },
  adjust_inventory: (body) => (
    <>
      {text(body.sku)}: <strong>{STOCK_STATUSES[text(body.new_status)] ?? text(body.new_status)}</strong>
      {because(body)}
    </>
  ),
  create_task: (body) => (
    <>
      Giao việc cho <strong>{roleLabel(text(body.assignee_role))}</strong>: {text(body.title)}
      {body.due_in_days ? ` (hạn ${text(body.due_in_days)} ngày)` : null}
      {body.description ? <span className="block text-muted dark:text-bodydark">{text(body.description)}</span> : null}
    </>
  ),
  update_sop_checklist: (body) => (
    <>
      Bổ sung vào quy trình {text(body.sop_id)}: {list(body.add_items).join('; ')}
    </>
  ),
  create_campaign: (body) => (
    <>
      Tạo chiến dịch <strong>{text(body.name)}</strong> ({text(body.ref)}), {text(body.duration_days)} ngày
      {body.budget_vnd ? `, ngân sách quảng cáo ${vnd(body.budget_vnd)}` : null}
    </>
  ),
  create_coupon: (body) => (
    <>
      Mã <strong>{text(body.code)}</strong>: giảm {text(body.percent)}%
      {body.min_order_vnd ? ` cho đơn từ ${vnd(body.min_order_vnd)}` : null} trong {text(body.duration_days)} ngày
      {body.usage_limit ? `, tối đa ${text(body.usage_limit)} lượt` : null}
    </>
  ),
  end_promotion: (body) => <>Kết thúc khuyến mãi{because(body)}</>,
  create_post: (body) => (
    <>
      Đăng bài trên trang Facebook{body.scheduled_at ? ` lúc ${formatDateTime(text(body.scheduled_at))}` : null}
      <Preview title="Bài đăng">
        <span className="whitespace-pre-line">{text(body.message)}</span>
        {body.link_path ? (
          <span className="mt-1 block text-xs text-muted dark:text-bodydark">{text(body.link_path)}</span>
        ) : null}
      </Preview>
    </>
  ),
  create_ad: (body) => (
    <>
      Quảng cáo <strong>{PLATFORMS[text(body.platform)] ?? text(body.platform)}</strong>: {vnd(body.daily_budget_vnd)}
      /ngày × {text(body.duration_days)} ngày ={' '}
      <strong>{vnd(Number(body.daily_budget_vnd) * Number(body.duration_days))}</strong>
      <AdCopy body={body} />
    </>
  ),
  activate_ad: () => <>Bật quảng cáo sau khi tạo</>,
  pause_ad: (body) => <>Tạm dừng quảng cáo{because(body)}</>,
  set_ad_budget: (body) => <>Đổi ngân sách ngày thành {vnd(body.daily_budget_vnd)}</>,
  set_ad_optimization: () => <>Chuyển quảng cáo sang tối ưu theo đơn hàng</>,
};

/** What an action does, in words. One that has no sentence yet is shown as it is sent. */
export const ActionView = ({ type, body, description }: Pick<IPlannedAction, 'type' | 'body' | 'description'>) => (
  <span className="[overflow-wrap:anywhere]">
    {SENTENCES[type]?.(body) ?? (
      <>
        {description || type} <code className="text-xs text-muted dark:text-bodydark">{JSON.stringify(body)}</code>
      </>
    )}
  </span>
);
