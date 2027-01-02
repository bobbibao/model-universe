import { Button, DetailPage, formatDateTime, FormPageSection, Icon, Money, StatusBadge } from '@mu/ui';
import { Link, type LoaderFunctionArgs, useLoaderData, useOutletContext, useRevalidator } from 'react-router';
import { Facts } from '../../../components/display/facts';
import { FileLinks } from '../../../components/display/file-links';
import { PersonCard } from '../../../components/display/person-card';
import { orderCode, orderPath } from '../../orders/utils/order';
import type { IAdminSession } from '../../session/utils/session';
import { GoodsSection } from '../components/goods-section';
import { OfferSection } from '../components/offer-section';
import { DecisionSection } from '../components/decision-section';
import { caseName, loadReturn, type ReturnCase, STAGE_LABELS, STAGE_LOOKS } from '../utils/return';
import { recordId } from '../../../lib/api/record-id';

export const loader = ({ params }: LoaderFunctionArgs) => loadReturn(recordId(params.returnId));

const RequestSection = ({ value }: { readonly value: ReturnCase }) => {
  const { evidence, order, orderId } = value;
  return (
    <FormPageSection title="Đơn hàng và bằng chứng">
      <Facts
        facts={[
          [
            'Đơn hàng',
            <Link to={orderPath(orderId)} className="underline">
              {orderCode(orderId)}
            </Link>,
          ],
          ['Giá trị đơn', <Money amountVnd={order.totalVnd} size="sm" />],
          ['Giao lúc', order.deliveredAt && formatDateTime(order.deliveredAt)],
        ]}
      />
      <FileLinks hasKinds files={evidence} emptyText="Khách chưa gửi ảnh hoặc video." />
    </FormPageSection>
  );
};

export const Page = () => {
  const value = useLoaderData<typeof loader>();
  const { role } = useOutletContext<IAdminSession>();
  const { revalidate } = useRevalidator();
  const isUndecided = value.stage === 'waiting' || value.stage === 'evidence';
  const work = { value, canManage: role === 'ADMIN', onChanged: revalidate };

  return (
    <DetailPage
      key={value.id}
      backAction={
        <Button asChild variant="ghost" size="sm">
          <Link to="/returns">
            <Icon name="chevron-left" size={16} />
            Khiếu nại và đổi trả
          </Link>
        </Button>
      }
      title={value.code === null ? `Yêu cầu #${value.id}` : `Khiếu nại ${caseName(value)}`}
      status={<StatusBadge status={STAGE_LOOKS[value.stage]} label={STAGE_LABELS[value.stage]} />}
      subtitle={`Gửi lúc ${formatDateTime(value.createdAt)}`}
      aside={
        <>
          {isUndecided ? <DecisionSection {...work} /> : <OfferSection {...work} />}
          <PersonCard
            name={value.customer?.name ?? 'Khách không còn tài khoản'}
            to={role === 'ADMIN' && value.customer ? `/customers/${value.customer.id}` : undefined}
            role="Người gửi yêu cầu"
            phone={value.customer?.phone}
            email={value.customer?.email}
            message={value.customerNote}
            messageLabel={value.isOpenedByShop ? 'Khách báo, shop ghi lại' : 'Khách viết'}
          />
        </>
      }
      asideAriaLabel="Xử lý khiếu nại"
    >
      <RequestSection value={value} />
      <GoodsSection {...work} />
    </DetailPage>
  );
};
