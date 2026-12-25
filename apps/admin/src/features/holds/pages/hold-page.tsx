import { Button, DetailPage, formatDateTime, FormPageSection, Icon, Money, StatusBadge } from '@mu/ui';
import { Link, type LoaderFunctionArgs, useLoaderData, useOutletContext, useRevalidator } from 'react-router';
import { RefundRequestForm } from '../../refunds/components/refund-request-form';
import { RefundSection } from '../../refunds/components/refund-section';
import { type IAdminSession, mayManageRefunds, maySettleDisputes } from '../../session/utils/session';
import { DisputeSection } from '../components/dispute-section';
import {
  EVENT_LABELS,
  type Hold,
  HOLD_STATUSES,
  holdsStrayMoney,
  isEnded,
  LEGACY_RULES,
  loadHold,
  refundableVndOf,
} from '../utils/hold';
import { HoldMoneySection } from '../components/hold-money-section';
import { HoldProcessSection } from '../components/hold-process-section';

export const loader = ({ params }: LoaderFunctionArgs) => loadHold(Number(params.holdId));

const Facts = ({ hold, canViewCustomer }: { readonly hold: Hold; readonly canViewCustomer: boolean }) => {
  const { customer, recipient } = hold;
  const customerContact = [customer?.phone, customer?.email].filter(Boolean).join(' · ');
  const customerValue = customer ? (
    canViewCustomer ? (
      <>
        <Link to={`/customers/${hold.customerUserId}`} className="underline">
          {customer.name}
        </Link>
        {customerContact ? ` · ${customerContact}` : ''}
      </>
    ) : (
      [customer.name, customer.phone, customer.email].filter(Boolean).join(' · ')
    )
  ) : null;
  const facts = [
    ['Khách hàng', customerValue],
    ['Bắt đầu giữ', hold.startedAt && formatDateTime(hold.startedAt)],
    ['Giữ đến', hold.expiresAt && formatDateTime(hold.expiresAt)],
    ['Đã gia hạn', hold.extensionDays > 0 && `${hold.extensionDays} ngày`],
    ['Hàng trong kho', hold.isStockHeld ? 'Đang được giữ riêng' : 'Không giữ'],
    ['Mã giảm giá', hold.couponCode],
    ['Nhận hàng', hold.deliveryMethod && (hold.deliveryMethod === 'pickup' ? 'Tại cửa hàng' : 'Giao tận nơi')],
    ['Người nhận', recipient && `${recipient.recipientName} · ${recipient.phone}`],
    [
      'Địa chỉ',
      recipient && [recipient.address, recipient.ward, recipient.district, recipient.city].filter(Boolean).join(', '),
    ],
    ['Lời nhắn', recipient?.note],
  ] as const;

  return (
    <FormPageSection title="Hàng và khách">
      <p className="text-sm font-medium wrap-anywhere">
        <Link to={`/products/${hold.productId}`} className="underline">
          {hold.productName}
        </Link>{' '}
        × {hold.quantity} · <Money amountVnd={hold.unitPriceVnd} size="sm" />
      </p>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        {facts
          .filter(([, value]) => Boolean(value))
          .map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-muted dark:text-bodydark">{label}</dt>
              <dd className="font-medium wrap-anywhere">{value}</dd>
            </div>
          ))}
      </dl>
    </FormPageSection>
  );
};

const History = ({ events }: Pick<Hold, 'events'>) => (
  <FormPageSection title="Lịch sử">
    <ol className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
      {events.map(({ id, action, reason, createdAt }) => (
        <li key={id} className="space-y-0.5 py-3 first:pt-0 last:pb-0">
          <p className="font-medium">{EVENT_LABELS[action] ?? action}</p>
          <p className="text-muted dark:text-bodydark">{formatDateTime(createdAt)}</p>
          {reason ? <p className="wrap-anywhere text-muted dark:text-bodydark">{reason}</p> : null}
        </li>
      ))}
    </ol>
  </FormPageSection>
);

export const Page = () => {
  const hold = useLoaderData<typeof loader>();
  const session = useOutletContext<IAdminSession>();
  const { revalidate } = useRevalidator();
  const work = { hold, onChanged: revalidate };
  const isLegacy = hold.ruleVersion === LEGACY_RULES;
  const canHandleMoney = mayManageRefunds(session);
  const { money } = hold;
  const refundableVnd = money ? refundableVndOf(money) : 0;

  return (
    <DetailPage
      key={hold.id}
      backAction={
        <Button asChild variant="ghost" size="sm">
          <Link to="/reservations">
            <Icon name="chevron-left" size={16} />
            Giữ hàng
          </Link>
        </Button>
      }
      title={`Giữ hàng H${hold.id}`}
      status={<StatusBadge status={HOLD_STATUSES[hold.status].look} label={HOLD_STATUSES[hold.status].label} />}
      subtitle={`Tạo lúc ${formatDateTime(hold.createdAt)}${isLegacy ? ' · theo quy định cũ' : ''}`}
      actions={<Money amountVnd={hold.totalVnd} size="lg" className="block md:text-right" />}
      aside={
        <>
          <HoldProcessSection {...work} canManage={session.role === 'ADMIN'} />
          {money ? <HoldMoneySection {...work} money={money} canRecord={canHandleMoney} /> : null}
          <DisputeSection {...work} canDispute={canHandleMoney} canSettle={maySettleDisputes(session)} />
          {canHandleMoney && money && isEnded(hold) && money.unresolvedDepositVnd > 0 ? (
            <RefundSection
              key={`${hold.isDisputed} ${money.unresolvedDepositVnd}`}
              kind="hold"
              id={hold.id}
              refundableVnd={refundableVnd}
              canManage
              onRequested={revalidate}
            />
          ) : null}
          {canHandleMoney && !isEnded(hold) && holdsStrayMoney(hold) && refundableVnd > 0 ? (
            <FormPageSection title="Hoàn tiền cho khách">
              <RefundRequestForm
                key={refundableVnd}
                record={{ kind: 'hold', id: hold.id }}
                amountVnd={refundableVnd}
                onRequested={revalidate}
              />
            </FormPageSection>
          ) : null}
        </>
      }
      asideAriaLabel="Xử lý giữ hàng"
    >
      <Facts hold={hold} canViewCustomer={session.role === 'ADMIN'} />
      <History events={hold.events} />
    </DetailPage>
  );
};
