import { Badge, Button, DetailPage, formatDateTime, FormPageSection, Icon, Money, StatusBadge } from '@mu/ui';
import { Link, type LoaderFunctionArgs, useLoaderData, useRevalidator } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import {
  ASSEMBLY_STATE_LABELS,
  type Buyback,
  type BuybackIssue,
  BUYBACK_NEXT_STEPS,
  BUYBACK_STATUS_LABELS,
  BUYBACK_STATUS_LOOKS,
  EDITABLE_CASE_STATUSES,
  EVENT_LABELS,
  ISSUE_TYPE_LABELS,
  loadBuyback,
  MANUAL_REVIEW_LABELS,
  TRADE_QUOTE_STATUS_LABELS,
} from '../utils/buyback';
import { BuybackListingSection } from '../components/buyback-listing-section';
import { BuybackStepsSection } from '../components/buyback-steps-section';
import { decideBuybackConditionCase } from '../utils/buyback-writes';
import { ConditionCaseSection } from '../components/condition-case-section';

export const loader = ({ params }: LoaderFunctionArgs) => loadBuyback(Number(params.requestId));

const IssueTags = ({ issues }: { readonly issues: readonly BuybackIssue[] }) =>
  issues.length === 0 ? (
    <p className="text-sm text-muted dark:text-bodydark">Không ghi nhận lỗi.</p>
  ) : (
    <ul className="flex flex-wrap gap-2">
      {issues.map((issue, index) => (
        <li key={`${issue.type}-${index}`}>
          <Badge tone="danger">
            {ISSUE_TYPE_LABELS[issue.type]} × {issue.quantity}
            {issue.description ? ` (${issue.description})` : ''}
          </Badge>
        </li>
      ))}
    </ul>
  );

const EvidenceLinks = ({ files, emptyText }: { readonly files: Buyback['evidence']; readonly emptyText: string }) =>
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

const TradeQuoteSection = ({ value }: { readonly value: Buyback }) => {
  const quote = value.tradeQuote;
  if (!quote) return null;
  const difference = quote.differenceVnd;

  return (
    <FormPageSection
      title={`Đổi hàng · báo giá lần ${quote.revision}`}
      description={TRADE_QUOTE_STATUS_LABELS[quote.status]}
    >
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted dark:text-bodydark">Món cửa hàng đổi lấy</dt>
          <dd className="font-medium">
            <Link to={`/products/${quote.productId}`} className="underline">
              {value.tradeProduct ? `${value.tradeProduct.name} (${value.tradeProduct.sku})` : `#${quote.productId}`}
            </Link>
            {value.tradeProduct ? ` · Tồn ${value.tradeProduct.stock}` : ''}
          </dd>
        </div>
        <div>
          <dt className="text-muted dark:text-bodydark">Giá món cửa hàng</dt>
          <dd className="font-medium">
            <Money amountVnd={quote.itemPriceVnd} size="sm" />
          </dd>
        </div>
        <div>
          <dt className="text-muted dark:text-bodydark">Giá thu được duyệt</dt>
          <dd className="font-medium">
            {quote.buybackVnd !== null ? <Money amountVnd={quote.buybackVnd} size="sm" /> : 'Chờ giá thu cuối'}
          </dd>
        </div>
        <div>
          <dt className="text-muted dark:text-bodydark">Chênh lệch</dt>
          <dd className="font-semibold">
            {difference === null ? (
              'Chưa tính được'
            ) : difference > 0 ? (
              <>
                Khách trả thêm <Money amountVnd={difference} size="sm" />
              </>
            ) : difference < 0 ? (
              <>
                Cửa hàng trả lại <Money amountVnd={Math.abs(difference)} size="sm" />
              </>
            ) : (
              'Ngang giá'
            )}
          </dd>
        </div>
      </dl>
      {difference !== null && difference < 0 && quote.status === 'ready' ? (
        <Alert tone={quote.refundApprovedByUserId !== null ? 'info' : 'warning'}>
          {quote.refundApprovedByUserId !== null
            ? 'Quản trị viên đã duyệt khoản cửa hàng trả lại.'
            : 'Khoản cửa hàng trả lại cần quản trị viên duyệt trước khi khách chấp nhận.'}
        </Alert>
      ) : null}
      {value.differenceTransfer ? (
        <p className="text-sm text-muted dark:text-bodydark">
          Nội dung chuyển khoản hướng dẫn cho khách: <strong>{value.differenceTransfer.memo}</strong> · Số tiền{' '}
          <Money amountVnd={value.differenceTransfer.amountVnd} size="sm" />.
        </p>
      ) : null}
    </FormPageSection>
  );
};

export const Page = () => {
  const value = useLoaderData<typeof loader>();
  const { revalidate } = useRevalidator();
  const { asset, customer, estimate, comparison, preliminaryOffer, finalOffer, payout, returnTerms } = value;
  const isCaseEditable = EDITABLE_CASE_STATUSES.has(value.status);

  return (
    <DetailPage
      key={value.id}
      backAction={
        <Button asChild variant="ghost" size="sm">
          <Link to="/buyback">
            <Icon name="chevron-left" size={16} />
            Thu mua & đổi hàng
          </Link>
        </Button>
      }
      title={`${value.code} · ${asset.name}`}
      status={<StatusBadge status={BUYBACK_STATUS_LOOKS[value.status]} label={BUYBACK_STATUS_LABELS[value.status]} />}
      subtitle={`Gửi lúc ${formatDateTime(value.createdAt)} · Phiên bản ${value.version}`}
      aside={<BuybackStepsSection value={value} onChanged={revalidate} />}
      asideAriaLabel="Thao tác xử lý yêu cầu thu mua"
    >
      <Alert tone="info">{BUYBACK_NEXT_STEPS[value.status]}</Alert>

      <FormPageSection title="Khách hàng & thông tin mô hình">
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
            <dd className="font-medium wrap-anywhere">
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
            <dt className="text-muted dark:text-bodydark">Lỗi khách ghi chú</dt>
            <dd className="wrap-anywhere">{asset.defects}</dd>
          </div>
          <div>
            <dt className="text-muted dark:text-bodydark">Lịch sử sửa chữa</dt>
            <dd className="wrap-anywhere">{asset.repairHistory}</dd>
          </div>
          {value.inboundReference ? (
            <div>
              <dt className="text-muted dark:text-bodydark">Vận đơn khách gửi</dt>
              <dd className="font-medium">{value.inboundReference}</dd>
            </div>
          ) : null}
          {value.referenceProduct ? (
            <div className="sm:col-span-2">
              <dt className="text-muted dark:text-bodydark">Mẫu tham chiếu</dt>
              <dd className="font-medium">
                <Link to={`/products/${value.referenceProduct.id}`} className="underline">
                  {value.referenceProduct.name} ({value.referenceProduct.sku})
                </Link>{' '}
                · Giá bán thực S <Money amountVnd={value.referenceProduct.priceVnd} size="sm" />
              </dd>
            </div>
          ) : null}
        </dl>
      </FormPageSection>

      <FormPageSection title="Định giá, báo giá & đối chiếu tình trạng">
        {estimate ? (
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-muted dark:text-bodydark">Giá thu dự kiến (hệ thống)</dt>
              <dd className="font-semibold">
                {estimate.estimateVnd !== null && estimate.manualReview === null ? (
                  <Money amountVnd={estimate.estimateVnd} size="sm" />
                ) : (
                  'Quản trị viên định giá'
                )}
              </dd>
            </div>
            <div>
              <dt className="text-muted dark:text-bodydark">Giá bán thực S tham chiếu</dt>
              <dd className="font-medium">
                {estimate.referencePriceVnd !== null ? <Money amountVnd={estimate.referencePriceVnd} size="sm" /> : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-muted dark:text-bodydark">Khấu trừ cơ bản / lỗi</dt>
              <dd>
                {estimate.baseDeductionVnd !== null ? <Money amountVnd={estimate.baseDeductionVnd} size="sm" /> : '—'} ·{' '}
                <Money amountVnd={estimate.issueDeductionVnd} size="sm" />
              </dd>
            </div>
          </dl>
        ) : null}

        {estimate?.manualReview ? <Alert tone="warning">{MANUAL_REVIEW_LABELS[estimate.manualReview]}</Alert> : null}

        <dl className="grid gap-3 border-t border-ivory-line pt-3 text-sm sm:grid-cols-2 dark:border-strokedark">
          <div>
            <dt className="text-muted dark:text-bodydark">Giá sơ bộ</dt>
            <dd>
              {preliminaryOffer ? (
                <>
                  <Money amountVnd={preliminaryOffer.amountVnd} size="sm" />
                  <span className="block text-xs text-muted dark:text-bodydark">{preliminaryOffer.details}</span>
                </>
              ) : (
                'Chưa báo giá'
              )}
            </dd>
          </div>
          <div>
            <dt className="text-muted dark:text-bodydark">Giá chốt sau kiểm hàng</dt>
            <dd>
              {finalOffer ? (
                <>
                  <Money amountVnd={finalOffer.amountVnd} size="sm" />
                  <span className="block text-xs text-muted dark:text-bodydark">{finalOffer.details}</span>
                </>
              ) : (
                'Chưa báo giá'
              )}
            </dd>
          </div>
        </dl>

        {payout ? (
          <Alert tone="info">
            Đã ghi nhận tất toán <Money amountVnd={payout.amountVnd} size="sm" /> (
            {payout.direction === 'customer_pays' ? 'khách trả chênh lệch' : 'cửa hàng chi trả'}) · Mã{' '}
            <strong>{payout.externalReference}</strong> · {formatDateTime(payout.createdAt)}. {payout.reason}
          </Alert>
        ) : null}

        {returnTerms ? (
          <Alert tone="warning">
            Hoàn trả: {returnTerms.details} · {returnTerms.accepted ? 'Khách đã đồng ý' : 'Chờ khách đồng ý'}
            {returnTerms.tracking ? ` · Vận đơn gửi trả: ${returnTerms.tracking}` : ''}
          </Alert>
        ) : null}

        {value.evidenceRequest ? (
          <Alert tone="warning">Đã yêu cầu khách gửi thêm: {value.evidenceRequest}</Alert>
        ) : null}
        {value.reviewRequest ? <Alert tone="warning">Khách yêu cầu kiểm tra lại: {value.reviewRequest}</Alert> : null}
        {value.inspection ? <Alert tone="info">Ghi chú kiểm hàng: {value.inspection}</Alert> : null}

        <div className="grid gap-4 border-t border-ivory-line pt-3 sm:grid-cols-2 dark:border-strokedark">
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-medium">Lỗi khách khai báo ({value.declaredIssues.length})</h3>
            <IssueTags issues={value.declaredIssues} />
          </div>
          {value.inspectedIssues !== null ? (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-medium">Lỗi cửa hàng kiểm thực tế ({value.inspectedIssues.length})</h3>
              <IssueTags issues={value.inspectedIssues} />
            </div>
          ) : null}
        </div>

        {comparison ? (
          <p className="text-sm text-muted dark:text-bodydark">
            Đối chiếu: phát sinh thêm <strong>{comparison.newIssueCount}</strong> · khai thừa bỏ qua{' '}
            <strong>{comparison.resolvedIssueCount}</strong> · chênh lệch khấu trừ{' '}
            <Money amountVnd={comparison.deductionDifferenceVnd} size="sm" />.
          </p>
        ) : null}
      </FormPageSection>

      <TradeQuoteSection value={value} />

      {value.conditionCase ? (
        <ConditionCaseSection
          conditionCase={value.conditionCase}
          conditionCaseStatus={value.conditionCaseStatus}
          reviewNote={value.conditionCaseReviewNote}
          isEditable={isCaseEditable}
          onDecide={async (decision) => {
            await decideBuybackConditionCase(value.id, {
              expectedVersion: value.version,
              ...(decision.action === 'approve'
                ? {
                    action: 'approve',
                    details: decision.details,
                    ...(decision.modelFamilyId !== undefined && { modelFamilyId: decision.modelFamilyId }),
                    ...(decision.itemTypeKey !== undefined && { itemTypeKey: decision.itemTypeKey }),
                    ...(decision.conditionNodeIds !== undefined && {
                      conditionNodeIds: [...decision.conditionNodeIds],
                    }),
                    ...(decision.baseProductId !== undefined && { baseProductId: decision.baseProductId }),
                    ...(decision.salePriceVnd !== undefined && { salePriceVnd: decision.salePriceVnd }),
                  }
                : { action: decision.action, details: decision.details }),
            });
            await revalidate();
          }}
        />
      ) : null}

      <FormPageSection title="Ảnh và video chứng cứ">
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Khách gửi ({value.evidence.length})</h3>
          <EvidenceLinks files={value.evidence} emptyText="Chưa có tệp nào." />
        </div>
        <div className="flex flex-col gap-2 border-t border-ivory-line pt-3 dark:border-strokedark">
          <h3 className="text-sm font-medium">Cửa hàng kiểm hàng ({value.inspectionEvidence.length})</h3>
          <EvidenceLinks files={value.inspectionEvidence} emptyText="Chưa có ảnh hoặc video kiểm hàng." />
        </div>
      </FormPageSection>

      <BuybackListingSection value={value} onChanged={revalidate} />

      <FormPageSection title="Lịch sử xử lý">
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
