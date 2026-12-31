import { Badge, Button, DetailPage, formatDateTime, FormPageSection, Icon, Money, StatusBadge } from '@mu/ui';
import { Link, type LoaderFunctionArgs, useLoaderData, useOutletContext, useRevalidator } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { type IAdminSession, mayManageRefunds, maySettleDisputes } from '../../session/utils/session';
import {
  ASSEMBLY_STATE_LABELS,
  DAY_COUNT_LABELS,
  EVENT_LABELS,
  INTEREST_STOP_LABELS,
  loadPawn,
  type Pawn,
  PAWN_STATUS_LABELS,
  PAWN_STATUS_LOOKS,
  PAYMENT_KIND_LABELS,
  REFUND_STATUS_LABELS,
  ROUNDING_LABELS,
} from '../utils/pawn';
import { PawnConditionCaseSection } from '../components/pawn-condition-case-section';
import { PawnDisposalSection } from '../components/pawn-disposal-section';
import { PawnGovernanceSection } from '../components/pawn-governance-section';
import { PawnStepsSection } from '../components/pawn-steps-section';

export const loader = ({ params }: LoaderFunctionArgs) => loadPawn(Number(params.contractId));

const EvidenceLinks = ({ files, emptyText }: { readonly files: Pawn['evidence']; readonly emptyText: string }) =>
  files.length === 0 ? (
    <p className="text-sm text-muted dark:text-bodydark">{emptyText}</p>
  ) : (
    <ul className="flex flex-wrap gap-2">
      {files.map(({ id, originalName, mimeType }) => (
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
  );

export const Page = () => {
  const value = useLoaderData<typeof loader>();
  const session = useOutletContext<IAdminSession>();
  const { revalidate } = useRevalidator();
  const canFinance = mayManageRefunds(session);
  const canCompliance = maySettleDisputes(session);
  const { asset, customer, terms, balance, simulation, webQuote, extensionRequest } = value;
  const assetEvidence = value.evidence.filter((file) => !value.contractEvidenceIds.includes(file.id));
  const contractEvidence = value.evidence.filter((file) => value.contractEvidenceIds.includes(file.id));
  const isLegalApproved = terms?.policy.legalMode === 'approved';

  return (
    <DetailPage
      key={`${value.id}-${value.version}`}
      backAction={
        <Button asChild variant="ghost" size="sm">
          <Link to="/pawn">
            <Icon name="chevron-left" size={16} />
            Lưu giữ cầm cố
          </Link>
        </Button>
      }
      title={`${value.code} · ${asset.name}`}
      status={
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={PAWN_STATUS_LOOKS[value.status]} label={PAWN_STATUS_LABELS[value.status]} />
          {value.isOverdue ? <Badge tone="danger">Quá hạn</Badge> : null}
          {value.governance.disputed ? <Badge tone="danger">Tranh chấp</Badge> : null}
        </div>
      }
      subtitle={`Tạo lúc ${formatDateTime(value.createdAt)} · Phiên bản ${value.version}`}
      aside={<PawnStepsSection value={value} canFinance={canFinance} onChanged={revalidate} />}
      asideAriaLabel="Thao tác hợp đồng cầm cố"
    >
      <Alert tone={isLegalApproved ? 'info' : 'warning'}>
        <strong>
          {isLegalApproved
            ? 'Cầm cố thực tế · chính sách vận hành đã duyệt'
            : value.disbursedAt
              ? 'Đã giải ngân theo điều khoản khách đã chấp nhận'
              : 'Hồ sơ chưa đủ điều kiện giải ngân'}
        </strong>
        {value.governance.disputed ? <p className="mt-1 font-semibold">Hợp đồng đang có tranh chấp mở.</p> : null}
      </Alert>

      {value.disbursedAt ? (
        <FormPageSection
          title="Số dư hiện tại (tính từ máy chủ)"
          description={`Tính tại ${formatDateTime(balance.asOf)}`}
        >
          <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt className="text-muted dark:text-bodydark">Còn phải trả</dt>
              <dd className="text-lg font-semibold">
                <Money amountVnd={balance.remainingVnd} size="md" />
              </dd>
            </div>
            <div>
              <dt className="text-muted dark:text-bodydark">Gốc còn lại</dt>
              <dd className="font-semibold">
                {balance.principalOutstandingVnd !== undefined ? (
                  <Money amountVnd={balance.principalOutstandingVnd} size="sm" />
                ) : (
                  '—'
                )}
              </dd>
            </div>
            <div>
              <dt className="text-muted dark:text-bodydark">
                Lãi ({balance.days} ngày{balance.capped ? ' · chạm trần' : ''})
              </dt>
              <dd className="font-semibold">
                <Money amountVnd={balance.interestOutstandingVnd ?? balance.interestVnd} size="sm" />
              </dd>
            </div>
            <div>
              <dt className="text-muted dark:text-bodydark">Đã thu</dt>
              <dd>
                <Money amountVnd={balance.collectedVnd} size="sm" />
              </dd>
            </div>
            <div>
              <dt className="text-muted dark:text-bodydark">Tiền gia hạn khả dụng</dt>
              <dd>
                <Money amountVnd={balance.availableCreditVnd ?? 0} size="sm" />
              </dd>
            </div>
            <div>
              <dt className="text-muted dark:text-bodydark">Tiền gia hạn dư chưa dùng</dt>
              <dd>
                <Money amountVnd={balance.surplusCreditVnd ?? 0} size="sm" />
              </dd>
            </div>
          </dl>
          <p className="text-sm text-muted dark:text-bodydark">
            Giải ngân: {formatDateTime(value.disbursedAt)} · Đáo hạn: {value.dueAt ? formatDateTime(value.dueAt) : '—'}
          </p>
          {value.redeemTransfer ? (
            <Alert tone="info">
              Nội dung chuyển khoản chuộc: <strong>{value.redeemTransfer.memo}</strong> · Số tiền{' '}
              <Money amountVnd={value.redeemTransfer.amountVnd} size="sm" />.
            </Alert>
          ) : null}
        </FormPageSection>
      ) : null}

      {extensionRequest ? (
        <FormPageSection title="Yêu cầu gia hạn đang chờ">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted dark:text-bodydark">Hạn mới đề xuất</dt>
              <dd className="font-medium">{formatDateTime(extensionRequest.proposedDueAt)}</dd>
            </div>
            <div>
              <dt className="text-muted dark:text-bodydark">Tiền gia hạn (đã nhận / cần)</dt>
              <dd className="font-medium">
                <Money amountVnd={extensionRequest.creditReceivedVnd} size="sm" /> /{' '}
                {extensionRequest.creditDueVnd !== undefined ? (
                  <Money amountVnd={extensionRequest.creditDueVnd} size="sm" />
                ) : (
                  '—'
                )}
              </dd>
            </div>
            {extensionRequest.projectedDebtVnd !== undefined ? (
              <div>
                <dt className="text-muted dark:text-bodydark">Dư nợ dự kiến / Trần</dt>
                <dd>
                  <Money amountVnd={extensionRequest.projectedDebtVnd} size="sm" /> /{' '}
                  {extensionRequest.ceilingVnd !== undefined ? (
                    <Money amountVnd={extensionRequest.ceilingVnd} size="sm" />
                  ) : (
                    '—'
                  )}
                </dd>
              </div>
            ) : null}
            <div>
              <dt className="text-muted dark:text-bodydark">Lý do khách nêu</dt>
              <dd className="wrap-anywhere">{extensionRequest.reason}</dd>
            </div>
          </dl>
          <p className="text-xs text-muted dark:text-bodydark">
            Nội dung chuyển khoản tiền gia hạn: <strong>CC{value.id} GIA HAN</strong>.
          </p>
        </FormPageSection>
      ) : null}

      <FormPageSection title="Khách hàng & thông tin tài sản">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted dark:text-bodydark">Khách hàng</dt>
            <dd className="font-medium wrap-anywhere">
              {customer?.name ?? `#${value.userId}`}
              <span className="block font-normal">
                {[customer?.phone, customer?.email].filter(Boolean).join(' · ')}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-muted dark:text-bodydark">Mã kit & phiên bản</dt>
            <dd className="font-medium">
              {asset.modelCode} · {asset.version}
            </dd>
          </div>
          <div>
            <dt className="text-muted dark:text-bodydark">Trạng thái lắp ráp</dt>
            <dd>{ASSEMBLY_STATE_LABELS[asset.assemblyState]}</dd>
          </div>
          <div>
            <dt className="text-muted dark:text-bodydark">Tình trạng hộp</dt>
            <dd className="wrap-anywhere">{asset.boxCondition}</dd>
          </div>
          <div>
            <dt className="text-muted dark:text-bodydark">Phụ kiện</dt>
            <dd className="wrap-anywhere">{asset.accessories}</dd>
          </div>
          <div>
            <dt className="text-muted dark:text-bodydark">Lỗi / ghi chú</dt>
            <dd className="wrap-anywhere">{asset.defects}</dd>
          </div>
          <div>
            <dt className="text-muted dark:text-bodydark">Lịch sử sửa chữa</dt>
            <dd className="wrap-anywhere">{asset.repairHistory}</dd>
          </div>
          {value.contractReference ? (
            <div>
              <dt className="text-muted dark:text-bodydark">Mã hợp đồng</dt>
              <dd className="font-medium">{value.contractReference}</dd>
            </div>
          ) : null}
          {value.custodyReference ? (
            <div>
              <dt className="text-muted dark:text-bodydark">Mã lưu giữ</dt>
              <dd className="font-medium">{value.custodyReference}</dd>
            </div>
          ) : null}
        </dl>
      </FormPageSection>

      {webQuote || terms ? (
        <FormPageSection title="Thẩm định & điều khoản hợp đồng">
          {webQuote ? (
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted dark:text-bodydark">Giá bán thực S tham chiếu</dt>
                <dd>
                  {webQuote.referencePriceVnd !== null ? (
                    <Money amountVnd={webQuote.referencePriceVnd} size="sm" />
                  ) : (
                    '—'
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-muted dark:text-bodydark">Mức cầm dự kiến (50% giá bán thực)</dt>
                <dd className="font-semibold">
                  {webQuote.amountVnd !== null ? (
                    <Money amountVnd={webQuote.amountVnd} size="sm" />
                  ) : (
                    'Quản trị viên thẩm định'
                  )}
                </dd>
              </div>
            </dl>
          ) : null}

          {terms ? (
            <div className="flex flex-col gap-3 border-t border-ivory-line pt-3 dark:border-strokedark">
              <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <dt className="text-muted dark:text-bodydark">Giá thẩm định</dt>
                  <dd className="font-medium">
                    <Money amountVnd={terms.appraisalVnd} size="sm" />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted dark:text-bodydark">Tiền cầm (gốc)</dt>
                  <dd className="font-semibold">
                    <Money amountVnd={terms.principalVnd} size="sm" />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted dark:text-bodydark">Thời hạn / Ân hạn</dt>
                  <dd>
                    {terms.termDays} ngày · ân hạn {terms.policy.graceDays} ngày
                  </dd>
                </div>
                <div>
                  <dt className="text-muted dark:text-bodydark">Lãi suất ngày</dt>
                  <dd>{(terms.policy.dailyRateBasisPoints / 100).toLocaleString('vi-VN')}%</dd>
                </div>
                {simulation ? (
                  <div>
                    <dt className="text-muted dark:text-bodydark">Mô phỏng hết kỳ ({simulation.days} ngày)</dt>
                    <dd>
                      Lãi <Money amountVnd={simulation.interestVnd} size="sm" /> · Tổng{' '}
                      <Money amountVnd={simulation.owedVnd} size="sm" />
                    </dd>
                  </div>
                ) : null}
              </dl>
              <p className="text-xs text-muted dark:text-bodydark">
                {DAY_COUNT_LABELS[terms.policy.dayCount]} · {ROUNDING_LABELS[terms.policy.rounding]} ·{' '}
                {INTEREST_STOP_LABELS[terms.policy.interestStopEvent]} ·{' '}
                {terms.disposalAfterGrace ? 'Có thỏa thuận thanh lý sau ân hạn' : 'Không thanh lý tự động sau ân hạn'}
              </p>
              <p className="text-sm whitespace-pre-line">{terms.contractText}</p>
            </div>
          ) : null}
        </FormPageSection>
      ) : null}

      <PawnConditionCaseSection value={value} onChanged={revalidate} />

      <PawnGovernanceSection
        value={value}
        canFinance={canFinance}
        canCompliance={canCompliance}
        onChanged={revalidate}
      />

      <PawnDisposalSection value={value} canFinance={canFinance} onChanged={revalidate} />

      <FormPageSection title="Ảnh tài sản & bản chụp hợp đồng">
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Ảnh tài sản ({assetEvidence.length})</h3>
          <EvidenceLinks files={assetEvidence} emptyText="Chưa có ảnh tài sản." />
        </div>
        {contractEvidence.length > 0 ? (
          <div className="flex flex-col gap-2 border-t border-ivory-line pt-3 dark:border-strokedark">
            <h3 className="text-sm font-medium">Bản chụp hợp đồng đã ký ({contractEvidence.length})</h3>
            <EvidenceLinks files={contractEvidence} emptyText="Chưa có bản chụp hợp đồng." />
          </div>
        ) : null}
      </FormPageSection>

      {value.payments.length > 0 || value.refunds.length > 0 ? (
        <FormPageSection title="Giao dịch tiền & yêu cầu hoàn">
          {value.payments.length > 0 ? (
            <ol className="flex flex-col gap-2 text-sm">
              {value.payments.map((payment) => (
                <li
                  key={payment.id}
                  className="flex flex-wrap items-baseline justify-between gap-2 border-b border-ivory-line pb-2 last:border-0 dark:border-strokedark"
                >
                  <div>
                    <span className="font-medium">{PAYMENT_KIND_LABELS[payment.kind]}</span> ·{' '}
                    <Money amountVnd={payment.amountVnd} size="sm" />
                    <span className="block text-xs text-muted dark:text-bodydark">
                      {payment.externalReference} · {payment.reason}
                    </span>
                  </div>
                  <span className="text-xs text-muted dark:text-bodydark">{formatDateTime(payment.createdAt)}</span>
                </li>
              ))}
            </ol>
          ) : null}
          {value.refunds.length > 0 ? (
            <div className="flex flex-col gap-2 border-t border-ivory-line pt-3 dark:border-strokedark">
              <h3 className="text-sm font-medium">Yêu cầu hoàn tiền liên quan</h3>
              <ul className="flex flex-col gap-2 text-sm">
                {value.refunds.map((refund) => (
                  <li key={refund.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Hoàn #{refund.id} · <Money amountVnd={refund.amountVnd} size="sm" /> ·{' '}
                      {REFUND_STATUS_LABELS[refund.status]}
                    </span>
                    <span className="text-xs text-muted dark:text-bodydark">{formatDateTime(refund.createdAt)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </FormPageSection>
      ) : null}

      <FormPageSection title="Lịch sử hợp đồng">
        {value.events.length === 0 ? (
          <p className="text-sm text-muted dark:text-bodydark">Chưa có sự kiện nào.</p>
        ) : (
          <ol className="flex flex-col gap-2 text-sm">
            {value.events.map((event) => (
              <li
                key={event.id}
                className="flex flex-wrap items-baseline justify-between gap-2 border-b border-ivory-line pb-2 last:border-0 dark:border-strokedark"
              >
                <span className="font-medium">{EVENT_LABELS[event.action] ?? event.action}</span>
                <span className="text-xs text-muted dark:text-bodydark">{formatDateTime(event.createdAt)}</span>
              </li>
            ))}
          </ol>
        )}
      </FormPageSection>
    </DetailPage>
  );
};
