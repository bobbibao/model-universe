import { Button, DetailPage, formatDateTime, FormPageSection, Icon, Money, StatusBadge } from '@mu/ui';
import { Link, type LoaderFunctionArgs, useLoaderData, useOutletContext, useRevalidator } from 'react-router';
import { orderCode, orderPath } from '../../orders/utils/order';
import type { IAdminSession } from '../../session/utils/session';
import { GoodsSection } from '../components/goods-section';
import { OfferSection } from '../components/offer-section';
import { loadReturn, type ReturnCase, STATUS_LABELS, STATUS_LOOKS } from '../utils/return';

export const loader = ({ params }: LoaderFunctionArgs) => loadReturn(Number(params.returnId));

const CustomerSection = ({ value }: { readonly value: ReturnCase }) => {
  const { customer, customerNote, evidence, order, orderId } = value;
  return (
    <FormPageSection title="Khách hàng">
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted dark:text-bodydark">Khách</dt>
          <dd className="font-medium wrap-anywhere">
            {customer?.name ?? '—'}
            <span className="block font-normal">{[customer?.phone, customer?.email].filter(Boolean).join(' · ')}</span>
          </dd>
        </div>
        <div>
          <dt className="text-muted dark:text-bodydark">Đơn hàng</dt>
          <dd className="font-medium">
            <Link to={orderPath(orderId)} className="font-medium underline">
              {orderCode(orderId)}
            </Link>{' '}
            · <Money amountVnd={order.totalVnd} size="sm" />
            {order.deliveredAt ? (
              <span className="block font-normal">Giao lúc {formatDateTime(order.deliveredAt)}</span>
            ) : null}
          </dd>
        </div>
      </dl>
      {customerNote ? <p className="text-sm wrap-anywhere">Khách viết: {customerNote}</p> : null}
      <ul className="flex flex-wrap gap-2">
        {evidence.map(({ id, originalName, mimeType }) => (
          <li key={id} className="max-w-full">
            <a
              href={`/api/v1/files/${id}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-control border border-line-strong px-3 text-sm hover:bg-fill dark:border-form-strokedark dark:hover:bg-meta-4"
            >
              <span className="min-w-0 truncate">
                {mimeType.startsWith('video/') ? 'Video' : 'Ảnh'}: {originalName}
              </span>
              <Icon name="external-link" size={14} className="shrink-0" />
            </a>
          </li>
        ))}
      </ul>
    </FormPageSection>
  );
};

export const Page = () => {
  const value = useLoaderData<typeof loader>();
  const { role } = useOutletContext<IAdminSession>();
  const { revalidate } = useRevalidator();
  const work = { value, canManage: role === 'ADMIN', onChanged: revalidate };

  return (
    <DetailPage
      key={value.id}
      backAction={
        <Button asChild variant="ghost" size="sm">
          <Link to="/returns">
            <Icon name="chevron-left" size={16} />
            Trả hàng và hỗ trợ
          </Link>
        </Button>
      }
      title={`Yêu cầu #${value.id}`}
      status={<StatusBadge status={STATUS_LOOKS[value.status]} label={STATUS_LABELS[value.status]} />}
      subtitle={`Gửi lúc ${formatDateTime(value.createdAt)}`}
      aside={<OfferSection {...work} />}
      asideAriaLabel="Phương án xử lý"
    >
      <CustomerSection value={value} />
      <GoodsSection {...work} />
    </DetailPage>
  );
};
