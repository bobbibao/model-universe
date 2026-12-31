import { Badge, Button, DetailPage, formatDateTime, FormPageSection, formatVnd, useToast } from '@mu/ui';
import { type ReactNode, useState } from 'react';
import { Link, type LoaderFunctionArgs, useLoaderData, useOutletContext, useRevalidator } from 'react-router';
import type { IAdminSession } from '../../session/utils/session';
import { Alert } from '../../../components/feedback/alert';
import { assertDone } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import { ActionView } from '../components/action-view';
import { kindLabel, OUTCOMES, severityOf, STAGES, TIERS, VERDICTS } from '../utils/agent-labels';
import {
  decide,
  type IEstimate,
  type IProposalDecision,
  type IProposalOption,
  type IProposalValues,
  loadProposal,
} from '../utils/proposal';
import { ReviewPanel } from '../components/review-panel';

export const loader = ({ params }: LoaderFunctionArgs) => loadProposal(params.proposalId ?? '');

const DECISIONS: Readonly<Record<string, string>> = {
  approve: 'Duyệt',
  edit: 'Sửa rồi duyệt',
  reject: 'Từ chối',
  respond: 'Yêu cầu phân tích thêm',
};

const percentText = (value: number): string =>
  `${value > 0 ? '+' : ''}${value.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`;

const EstimateLine = ({ recovery_vnd: recoveryVnd, cost_vnd: costVnd, waste_reduction_vnd: savedVnd }: IEstimate) =>
  recoveryVnd === undefined ? null : (
    <p className="text-muted dark:text-bodydark">
      Thu hồi ước tính {formatVnd(recoveryVnd)} · Chi phí {formatVnd(costVnd ?? 0)} · Giảm lãng phí{' '}
      {formatVnd(savedVnd ?? 0)}
    </p>
  );

const Options = ({
  options,
  recommended,
}: {
  readonly options: readonly IProposalOption[];
  readonly recommended: string | undefined;
}) => (
  <FormPageSection title="Các phương án">
    <ul className="flex flex-col gap-5 text-sm">
      {options.map(({ option_id: id, title, tier, rationale, estimate, actions }) => (
        <li key={id} className="flex flex-col gap-2">
          <h3 className="flex flex-wrap items-center gap-2 font-semibold">
            {title}
            {id === recommended ? <Badge tone="success">AI đề xuất</Badge> : null}
            <Badge tone={TIERS[tier].tone}>{TIERS[tier].label}</Badge>
          </h3>
          {rationale ? <p>{rationale}</p> : null}
          <EstimateLine {...estimate} />
          {actions.length > 0 ? (
            <ol className="flex list-decimal flex-col gap-1 pl-5">
              {actions.map((action) => (
                <li key={action.action_id}>
                  <ActionView {...action} />
                </li>
              ))}
            </ol>
          ) : null}
        </li>
      ))}
    </ul>
  </FormPageSection>
);

const Steps = ({ steps = [], approved = [], followup_due_at: measuredAt, stage }: IProposalValues) => (
  <FormPageSection title="Thao tác đã thực hiện">
    <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm">
      {steps.map((step) => {
        const action = approved.find(({ action_id: id }) => id === step.action_id);
        const done = step.reverted ? 'đã hoàn tác' : 'thành công';
        return (
          <li key={step.idempotency_key}>
            {action ? <ActionView {...action} /> : step.type}{' '}
            <span className={step.ok ? 'text-success' : 'text-danger'}>
              ({step.ok ? done : `lỗi ${step.status_code ?? ''}`.trim()})
            </span>
            {!step.ok && step.detail ? <span className="block text-xs">{step.detail}</span> : null}
          </li>
        );
      })}
    </ol>
    {measuredAt && stage === 'measuring' ? (
      <p className="mt-3 text-sm text-muted dark:text-bodydark">Đo lường vào {formatDateTime(measuredAt)}</p>
    ) : null}
  </FormPageSection>
);

const Result = ({ verdict, summary, deltas }: NonNullable<IProposalValues['measurement']>) => (
  <FormPageSection title="Kết quả đo lường">
    <div className="flex flex-col gap-2 text-sm">
      <p>
        <strong>{VERDICTS[verdict]}</strong> · {summary}
      </p>
      <ul>
        {deltas.map(({ name, improvement_pct: percent }) => (
          <li key={name}>
            {name}: {percentText(percent)}
          </li>
        ))}
      </ul>
    </div>
  </FormPageSection>
);

const Fact = ({ name, children }: { readonly name: string; readonly children: ReactNode }) => (
  <div>
    <dt className="text-muted dark:text-bodydark">{name}</dt>
    <dd>{children}</dd>
  </div>
);

export const Page = () => {
  const { proposal, review, history } = useLoaderData<typeof loader>();
  const { role } = useOutletContext<IAdminSession>();
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const [live, setLive] = useState<IProposalValues>();
  const values = { ...proposal.values, ...live };
  const { opportunity, decision, measurement, outcome, lessons = [], steps = [] } = values;
  const analysis = review ?? values.proposal;
  const options = review?.options ?? values.options?.filter(({ violations = [] }) => violations.length === 0) ?? [];
  const isWaiting = proposal.status === 'interrupted';
  const stage = isWaiting && !live ? 'reviewing' : values.stage;
  const kind = proposal.kind ?? opportunity?.kind;

  const answer = async (said: IProposalDecision, password?: string): Promise<void> => {
    await write(async () => {
      if (password !== undefined) assertDone(await shopApi.POST('/api/v1/admin/auth/step-up', { body: { password } }));
      try {
        const isHandled = await decide(proposal.id, said, setLive);
        await revalidate();
        notify(
          isHandled
            ? { tone: 'success', title: 'Đã ghi nhận quyết định.' }
            : {
                tone: 'danger',
                title: 'AI gặp lỗi khi xử lý quyết định. Hãy tải lại trang để kiểm tra trạng thái rồi thử lại.',
              },
        );
      } finally {
        setLive(undefined);
      }
    });
  };

  return (
    <DetailPage
      title={proposal.title ?? kindLabel(kind)}
      subtitle={opportunity ? `Phát hiện lúc ${formatDateTime(opportunity.detected_at)}` : undefined}
      status={
        <span className="flex flex-wrap gap-2">
          {stage ? <Badge tone={STAGES[stage].tone}>{STAGES[stage].label}</Badge> : null}
          <Badge tone={severityOf(proposal.severity).tone}>{severityOf(proposal.severity).label}</Badge>
        </span>
      }
      actions={
        <Button asChild variant="ghost">
          <Link to="/ai/inbox">Về hộp phê duyệt</Link>
        </Button>
      }
      asideAriaLabel="Quyết định và tóm tắt"
      aside={
        <div className="flex flex-col gap-6">
          {review && isWaiting && role === 'ADMIN' ? (
            <ReviewPanel key={proposal.updatedAt} review={review} isBusy={isBusy} problem={problem} onDecide={answer} />
          ) : null}
          {isWaiting && role !== 'ADMIN' ? <Alert tone="info">Đề xuất này chờ quản trị viên duyệt.</Alert> : null}
          <FormPageSection title="Tóm tắt">
            <dl className="flex flex-col gap-3 text-sm">
              <Fact name="Loại vấn đề">{kindLabel(kind)}</Fact>
              {decision ? (
                <Fact name="Quyết định">
                  {DECISIONS[decision.type] ?? decision.type} ·{' '}
                  {decision.mode === 'auto' ? 'tự động theo chính sách' : 'người duyệt'}
                  {decision.note ? <span className="block">“{decision.note}”</span> : null}
                </Fact>
              ) : null}
              {outcome ? <Fact name="Kết quả">{OUTCOMES[outcome]}</Fact> : null}
              {review?.expires_at ? <Fact name="Hết hạn duyệt">{formatDateTime(review.expires_at)}</Fact> : null}
            </dl>
          </FormPageSection>
          {history.length > 0 ? (
            <FormPageSection title="Lịch sử">
              <ol className="flex flex-col gap-1 text-sm">
                {history.map(({ stage: reached, at }) => (
                  <li key={`${reached}-${at}`}>
                    <span className="text-muted dark:text-bodydark">{formatDateTime(at)}</span> ·{' '}
                    {STAGES[reached].label}
                  </li>
                ))}
              </ol>
            </FormPageSection>
          ) : null}
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        {proposal.status === 'error' ? <Alert tone="warning">AI gặp lỗi và sẽ thử lại ở lượt sau.</Alert> : null}
        {opportunity ? (
          <FormPageSection title="Vấn đề phát hiện">
            <div className="flex flex-col gap-2 text-sm">
              <p>{opportunity.summary}</p>
              <p className="break-all text-muted dark:text-bodydark">
                SKU liên quan: {opportunity.skus.join(', ') || '—'}
              </p>
            </div>
          </FormPageSection>
        ) : null}
        {analysis ? (
          <FormPageSection title="Phân tích">
            <div className="flex flex-col gap-3 text-sm">
              <p className="whitespace-pre-line">{analysis.summary}</p>
              {analysis.causes.length > 0 ? (
                <ul className="list-disc pl-5">
                  {analysis.causes.map(({ text, confidence }) => (
                    <li key={text}>
                      {text}{' '}
                      <span className="text-muted dark:text-bodydark">
                        (độ tin cậy {Math.round(confidence * 100)}%)
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
              {analysis.sop_refs.length > 0 ? <p>Quy trình tham chiếu: {analysis.sop_refs.join(', ')}</p> : null}
            </div>
          </FormPageSection>
        ) : null}
        {options.length > 0 ? (
          <Options options={options} recommended={review?.recommended_option_id ?? values.recommended_option_id} />
        ) : null}
        {steps.length > 0 ? <Steps {...values} /> : null}
        {measurement ? <Result {...measurement} /> : null}
        {lessons.length > 0 ? (
          <FormPageSection title="Bài học">
            <ul className="list-disc pl-5 text-sm">
              {lessons.map((lesson) => (
                <li key={lesson}>{lesson}</li>
              ))}
            </ul>
          </FormPageSection>
        ) : null}
      </div>
    </DetailPage>
  );
};
