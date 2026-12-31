import { Badge, Button, ConfirmDialog, FormPageSection, formatVnd } from '@mu/ui';
import { useId, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { MoneyField, TextAreaField, TextField } from '../../../components/forms/fields';
import { ActionFields, changesOf, type Edits, type Fields, fieldLabel, fieldText } from './action-fields';
import { TIERS } from '../utils/agent-labels';
import type { IProposalDecision, IProposalOption, IProposalReview } from '../utils/proposal';

interface IReviewPanelProps {
  readonly review: IProposalReview;
  readonly isBusy?: boolean;
  readonly problem: string | undefined;
  /** The password belongs to an option of high risk. */
  readonly onDecide: (decision: IProposalDecision, password?: string) => Promise<void>;
}

/** The first action that has a field decides what is shown for it. */
const fieldsOf = ({ actions }: IProposalOption): Fields => {
  const fields = new Map<string, unknown>();
  for (const { editable_fields: names, body } of actions)
    for (const name of names) if (!fields.has(name) && name in body) fields.set(name, body[name]);
  return fields;
};

const NO_FIELDS: Fields = new Map();

const Facts = ({ tier, needs_human: needsCare, estimate, brand }: IProposalOption) => {
  const { profit_vnd: profit, spend_vnd: spendVnd = 0, discount_cost_vnd: discountVnd = 0, confidence = 0 } = estimate;
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p>
        <Badge tone={TIERS[tier].tone}>{TIERS[tier].label}</Badge>
      </p>
      {needsCare ? <Alert tone="warning">Nội dung chưa đạt chuẩn thương hiệu, hãy xem kỹ.</Alert> : null}
      {profit ? (
        <p>
          Lợi nhuận gộp tăng thêm dự kiến từ {formatVnd(profit.p10)} đến {formatVnd(profit.p90)}, khả năng nhất{' '}
          {formatVnd(profit.p50)} (độ tin cậy {Math.round(confidence * 100)}%). Chi quảng cáo {formatVnd(spendVnd)}, chi
          phí giảm giá {formatVnd(discountVnd)}.
        </p>
      ) : null}
      {brand?.scores?.length ? (
        <p className="text-muted dark:text-bodydark">
          Đánh giá thương hiệu: {brand.scores.map(({ criterion, score }) => `${criterion} ${score}/5`).join(', ')}
        </p>
      ) : null}
      {brand?.lint?.length ? <p className="text-danger">{brand.lint.join('; ')}</p> : null}
    </div>
  );
};

/** The answer to a proposal. What an approval covers is signed by the server from the proposal it has, not from here. */
export const ReviewPanel = ({ review, isBusy = false, problem, onDecide }: IReviewPanelProps) => {
  const [optionId, setOptionId] = useState(review.recommended_option_id);
  const [edits, setEdits] = useState<Edits>({});
  const [note, setNote] = useState('');
  const [password, setPassword] = useState('');
  const [totalVnd, setTotalVnd] = useState<number | null>(null);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState<IProposalDecision>();
  const group = useId();

  const option = review.options.find(({ option_id: id }) => id === optionId) ?? review.options[0];
  const isHighRisk = option?.tier === 'high';
  // What is signed for a high risk is what everybody saw.
  const fields = option && !isHighRisk ? fieldsOf(option) : NO_FIELDS;
  const { args, invalid } = changesOf(fields, edits);
  const isEdited = Object.keys(args).length > 0;

  const choose = (id: string): void => {
    setOptionId(id);
    setEdits({});
    setTotalVnd(null);
    setError(undefined);
  };

  const ask = (type: 'approve' | 'reject' | 'respond'): void => {
    const said = note.trim();
    if (type !== 'approve') {
      setError(said ? undefined : 'Hãy ghi lý do hoặc điều cần phân tích thêm vào ô ghi chú.');
      if (said) setPending({ type, note: said });
      return;
    }
    if (!option || invalid.length > 0) return;
    if (isHighRisk && (!password || totalVnd !== option.total_vnd)) {
      setError('Phương án rủi ro cao: hãy nhập lại mật khẩu và gõ đúng tổng số tiền.');
      return;
    }
    setError(undefined);
    setPending({
      type: isEdited ? 'edit' : 'approve',
      option_id: option.option_id,
      ...(isEdited && { args }),
      ...(said && { note: said }),
      ...(isHighRisk && option.total_vnd !== undefined && { confirm_total_vnd: option.total_vnd }),
    });
  };

  return (
    <FormPageSection title="Cần bạn quyết định">
      <div className="flex flex-col gap-5">
        {review.error ? <Alert>{review.error}</Alert> : null}
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-sm font-medium">Chọn phương án</legend>
          {review.options.map(({ option_id: id, title }) => (
            <label key={id} className="flex min-h-11 items-center gap-3 text-sm">
              <input
                type="radio"
                name={group}
                className="size-4 shrink-0 accent-brand"
                checked={id === option?.option_id}
                onChange={() => {
                  choose(id);
                }}
              />
              <span>
                {title} {id === review.recommended_option_id ? <Badge tone="success">AI đề xuất</Badge> : null}
              </span>
            </label>
          ))}
        </fieldset>
        {option ? <Facts {...option} /> : null}
        {fields.size > 0 ? <ActionFields fields={fields} edits={edits} invalid={invalid} onEdit={setEdits} /> : null}
        {isHighRisk ? (
          <>
            <MoneyField
              label={`Gõ tổng số tiền ${formatVnd(option.total_vnd ?? 0)}`}
              isRequired
              valueVnd={totalVnd}
              onValueVndChange={setTotalVnd}
            />
            <TextField
              label="Nhập lại mật khẩu"
              type="password"
              autoComplete="current-password"
              isRequired
              value={password}
              onValueChange={setPassword}
            />
          </>
        ) : null}
        <TextAreaField
          label="Ghi chú"
          hint="Bắt buộc khi từ chối hoặc yêu cầu phân tích thêm."
          rows={3}
          maxLength={1000}
          value={note}
          onValueChange={setNote}
        />
        {(error ?? problem) ? <Alert>{error ?? problem}</Alert> : null}
        <div className="flex flex-wrap gap-3">
          <Button
            disabled={isBusy}
            onClick={() => {
              ask('approve');
            }}
          >
            Duyệt phương án
          </Button>
          <Button
            variant="secondary"
            className="text-danger"
            disabled={isBusy}
            onClick={() => {
              ask('reject');
            }}
          >
            Từ chối
          </Button>
          {review.allowed_decisions.includes('respond') ? (
            <Button
              variant="ghost"
              disabled={isBusy}
              onClick={() => {
                ask('respond');
              }}
            >
              Yêu cầu phân tích thêm
            </Button>
          ) : null}
        </div>
      </div>
      {pending ? (
        <ConfirmDialog
          isOpen
          onOpenChange={() => {
            setPending(undefined);
          }}
          tone={pending.type === 'reject' ? 'danger' : 'brand'}
          title={
            {
              approve: 'Duyệt phương án này?',
              edit: 'Duyệt với các điều chỉnh?',
              reject: 'Từ chối đề xuất?',
              respond: 'Gửi yêu cầu cho AI?',
            }[pending.type]
          }
          description={
            pending.option_id
              ? `${option?.title ?? ''}. AI thực hiện ngay sau khi bạn duyệt.`
              : `"${pending.note ?? ''}"`
          }
          confirmLabel={{ approve: 'Duyệt', edit: 'Duyệt', reject: 'Từ chối', respond: 'Gửi' }[pending.type]}
          onConfirm={async () => {
            await onDecide(pending, isHighRisk && pending.option_id ? password : undefined);
            setPassword('');
          }}
        >
          {pending.args ? (
            <ul className="list-disc pl-5 text-sm">
              {Object.entries(pending.args).map(([field, value]) => (
                <li key={field}>
                  {fieldLabel(field)}: {fieldText(fields.get(field))} → <strong>{fieldText(value)}</strong>
                </li>
              ))}
            </ul>
          ) : null}
        </ConfirmDialog>
      ) : null}
    </FormPageSection>
  );
};
