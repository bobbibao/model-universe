import { Button, DetailPage, formatDateTime, FormPageSection, formatVnd, Icon, Money, StatusBadge } from '@mu/ui';
import { Link, type LoaderFunctionArgs, useLoaderData, useOutletContext, useRevalidator } from 'react-router';
import { type Fact, Facts } from '../../../components/display/facts';
import { MoneyLead } from '../../../components/display/money-lead';
import { PersonCard } from '../../../components/display/person-card';
import { Progress } from '../../../components/display/progress';
import { Trail } from '../../../components/display/trail';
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
import { holdStepsOf } from '../utils/hold-progress';
import { HoldMoneySection } from '../components/hold-money-section';
import { HoldProcessSection } from '../components/hold-process-section';
import { wishText } from '../../orders/utils/visit';
import { recordId } from '../../../lib/api/record-id';

export const loader = ({ params }: LoaderFunctionArgs) => loadHold(recordId(params.holdId));

const Goods = ({ hold }: { readonly hold: Hold }) => {
  const { recipient } = hold;
  const facts: readonly Fact[] = [
    ['Bắt đầu giữ', hold.startedAt && formatDateTime(hold.startedAt)],
    ['Giữ đến', hold.expiresAt && formatDateTime(hold.expiresAt)],
    ['Đã gia hạn', hold.extensionDays > 0 && `${hold.extensionDays} ngày`],
    ['Hàng trong kho', hold.isStockHeld ? 'Đang được giữ riêng' : 'Không giữ'],
    ['Mã ưu đãi', hold.couponCode],
    ['Nhận hàng', hold.deliveryMethod && (hold.deliveryMethod === 'pickup' ? 'Tại cửa hàng' : 'Giao tận nơi')],
    ['Khách hẹn đến', recipient?.meeting && wishText(recipient.meeting)],
    ['Người nhận', recipient && `${recipient.recipientName} · ${recipient.phone}`],
    [
      'Địa chỉ',
      recipient && [recipient.address, recipient.ward, recipient.district, recipient.city].filter(Boolean).join(', '),
    ],
    ['Lời nhắn', recipient?.note],
  ];

  return (
    <FormPageSection title="Hàng đang giữ">
      <div className="flex items-center justify-between gap-4 rounded-2xl bg-mist-veil px-4 py-3.5">
        <div className="min-w-0">
          <Link to={`/products/${hold.productId}`} className="text-sm font-semibold wrap-anywhere hover:underline">
            {hold.productName}
          </Link>
          <p className="mt-1 text-sm text-mist-muted tabular-nums">
            {formatVnd(hold.unitPriceVnd)} × {hold.quantity}
          </p>
        </div>
        <Money amountVnd={hold.unitPriceVnd * hold.quantity} className="shrink-0 font-semibold" />
      </div>
      <Facts facts={facts} />
    </FormPageSection>
  );
};

const History = ({ events }: Pick<Hold, 'events'>) => (
  <FormPageSection title="Lịch sử">
    <Trail
      steps={events.map(({ id, action, reason, createdAt }) => ({
        ...{ key: String(id), at: createdAt, title: EVENT_LABELS[action] ?? action, note: reason },
      }))}
    />
  </FormPageSection>
);

export const Page = () => {
  const hold = useLoaderData<typeof loader>();
  const session = useOutletContext<IAdminSession>();
  const { revalidate } = useRevalidator();
  const work = { hold, onChanged: revalidate };
  const isLegacy = hold.ruleVersion === LEGACY_RULES;
  const canHandleMoney = mayManageRefunds(session);
  const { money, customer } = hold;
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
      meta={<Progress label="Tiến độ giữ hàng" steps={holdStepsOf(hold)} />}
      asideClassName="lg:static"
      aside={
        <>
          <MoneyLead
            name="Số tiền giữ hàng"
            label="Tổng tiền"
            amountVnd={hold.totalVnd}
            sharePercent={hold.totalVnd === 0 ? 100 : (hold.paidVnd / hold.totalVnd) * 100}
            parts={[
              { label: 'Đã trả', value: formatVnd(hold.paidVnd) },
              { label: 'Còn lại', value: formatVnd(hold.remainingVnd) },
            ]}
          />
          <HoldProcessSection {...work} canManage={session.role === 'ADMIN'} />
          {customer ? (
            <PersonCard
              name={customer.name}
              to={session.role === 'ADMIN' ? `/customers/${hold.customerUserId}` : undefined}
              role="Người giữ hàng"
              phone={customer.phone}
              email={customer.email}
            />
          ) : null}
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
      <Goods hold={hold} />
      {money ? <HoldMoneySection {...work} money={money} canRecord={canHandleMoney} /> : null}
      <History events={hold.events} />
    </DetailPage>
  );
};
