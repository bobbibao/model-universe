import { Button, DetailPage, formatDateTime, FormPageSection, Icon, Money, StatusBadge } from '@mu/ui';
import { Link, type LoaderFunctionArgs, useLoaderData, useRevalidator } from 'react-router';
import { FileLinks } from '../../../components/display/file-links';
import { PersonCard } from '../../../components/display/person-card';
import { Trail } from '../../../components/display/trail';
import { loadPartner, type Partner, PARTNER_EVENT_LABELS, PARTNER_STATUSES } from '../utils/partner';
import { PartnerDecisionSection } from '../components/partner-decision-section';
import { recordId } from '../../../lib/api/record-id';

export const loader = ({ params }: LoaderFunctionArgs) => loadPartner(recordId(params.partnerId));

const Facts = ({ partner }: { readonly partner: Partner }) => {
  const { application } = partner;
  const shopFacts = [
    ['Tên cửa hàng', application.displayName],
    ['Số điện thoại', application.phone],
    ['Địa chỉ lấy hàng', application.pickupAddress],
    ['Kinh nghiệm', application.experience],
  ] as const;
  const identityFacts = [
    ['Tên pháp lý', application.legalName],
    ['Ngân hàng', application.bankName],
    ['Số tài khoản', application.bankAccount],
    ['Chủ tài khoản', application.accountHolder],
    ['Xác minh danh tính', partner.identityVerifiedAt ? formatDateTime(partner.identityVerifiedAt) : 'Chưa xác minh'],
    ['Xác minh tài khoản', partner.bankVerifiedAt ? formatDateTime(partner.bankVerifiedAt) : 'Chưa xác minh'],
  ] as const;

  return (
    <>
      <FormPageSection title="Thông tin cửa hàng">
        <dl className="facts">
          {shopFacts.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-muted dark:text-bodydark">{label}</dt>
              <dd className="font-medium wrap-anywhere whitespace-pre-wrap">{value}</dd>
            </div>
          ))}
        </dl>
      </FormPageSection>

      <FormPageSection title="Định danh và tài khoản nhận tiền">
        <dl className="facts">
          {identityFacts.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-muted dark:text-bodydark">{label}</dt>
              <dd className="font-medium wrap-anywhere">{value}</dd>
            </div>
          ))}
          <div className="min-w-0 sm:col-span-2">
            <dt className="text-muted dark:text-bodydark">Hạn mức tin đăng</dt>
            <dd className="font-medium">
              {partner.maxListings === null ? (
                'Chưa cấp hạn mức'
              ) : (
                <>
                  Tối đa {partner.maxListings} tin
                  {partner.maxListingValueVnd !== null ? (
                    <>
                      {' · '}
                      <Money amountVnd={partner.maxListingValueVnd} size="sm" /> / tin
                    </>
                  ) : null}
                </>
              )}
            </dd>
          </div>
        </dl>
      </FormPageSection>

      {partner.pendingBankChange ? (
        <FormPageSection title="Yêu cầu đổi tài khoản nhận tiền đang chờ">
          <dl className="facts">
            <div>
              <dt className="text-muted dark:text-bodydark">Ngân hàng mới</dt>
              <dd className="font-medium">{partner.pendingBankChange.bank.bankName}</dd>
            </div>
            <div>
              <dt className="text-muted dark:text-bodydark">Số tài khoản mới</dt>
              <dd className="font-medium wrap-anywhere">{partner.pendingBankChange.bank.bankAccount}</dd>
            </div>
            <div>
              <dt className="text-muted dark:text-bodydark">Chủ tài khoản mới</dt>
              <dd className="font-medium">{partner.pendingBankChange.bank.accountHolder}</dd>
            </div>
            <div>
              <dt className="text-muted dark:text-bodydark">Thời điểm gửi</dt>
              <dd className="font-medium">{formatDateTime(partner.pendingBankChange.requestedAt)}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-muted dark:text-bodydark">Lý do</dt>
              <dd className="font-medium wrap-anywhere">{partner.pendingBankChange.reason}</dd>
            </div>
          </dl>
          <FileLinks files={partner.bankEvidence} emptyText="Chưa có chứng từ tài khoản mới." />
        </FormPageSection>
      ) : null}

      <FormPageSection title="Chứng từ hồ sơ">
        <FileLinks files={partner.evidence} emptyText="Chưa có chứng từ tải lên." />
      </FormPageSection>
    </>
  );
};

export const Page = () => {
  const partner = useLoaderData<typeof loader>();
  const { revalidate } = useRevalidator();
  const canOpenListings =
    partner.status === 'verified' || partner.status === 'restricted' || partner.status === 'suspended';

  return (
    <DetailPage
      key={`${partner.id}-${partner.version}`}
      backAction={
        <Button asChild variant="ghost" size="sm">
          <Link to="/partners">
            <Icon name="chevron-left" size={16} />
            Đối tác
          </Link>
        </Button>
      }
      title={partner.application.displayName}
      status={
        <StatusBadge status={PARTNER_STATUSES[partner.status].look} label={PARTNER_STATUSES[partner.status].label} />
      }
      subtitle={`#${partner.id} · Phiên bản ${partner.version} · Tạo lúc ${formatDateTime(partner.createdAt)}`}
      actions={
        canOpenListings ? (
          <Button asChild variant="secondary" size="sm">
            <Link to="/partner-listings">Xem hàng của đối tác</Link>
          </Button>
        ) : undefined
      }
      aside={
        <>
          <PartnerDecisionSection
            key={`${partner.version}-${String(Boolean(partner.pendingBankChange))}`}
            partner={partner}
            onChanged={async () => {
              await revalidate();
            }}
          />
          {partner.account ? (
            <PersonCard
              title="Tài khoản"
              name={partner.account.name}
              to={`/customers/${partner.account.id}`}
              role="Chủ cửa hàng đối tác"
              phone={partner.account.phone}
              email={partner.account.email}
            />
          ) : null}
        </>
      }
      asideAriaLabel="Xử lý hồ sơ đối tác"
    >
      <Facts partner={partner} />
      <FormPageSection title="Lịch sử">
        {partner.events.length === 0 ? (
          <p className="text-sm text-muted dark:text-bodydark">Chưa có lịch sử xử lý nào.</p>
        ) : (
          <Trail
            steps={[...partner.events].reverse().map(({ id, action, details, createdAt }) => ({
              ...{ key: String(id), at: createdAt, title: PARTNER_EVENT_LABELS[action] ?? action },
              note: typeof details.reason === 'string' ? details.reason : undefined,
            }))}
            isNewestLast={false}
          />
        )}
      </FormPageSection>
    </DetailPage>
  );
};
