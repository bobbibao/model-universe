import { Button } from '@mu/ui';
import { useId, useState } from 'react';
import { TextField } from '../../../components/forms/fields';
import { ActionFields, changesOf, type Edits, type Fields } from './action-fields';
import { ActionView } from './action-view';
import { EDITABLE_FIELDS, type IToolReview, type ToolDecision } from '../utils/copilot';

type Call = IToolReview['action_requests'][number];

interface IAnswer {
  readonly isRejected: boolean;
  readonly edits: Edits;
  readonly note: string;
}
const UNTOUCHED: IAnswer = { isRejected: false, edits: {}, note: '' };

const MEMORY_TOOLS = ['write_file', 'edit_file'];
const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');

/** What the copilot wants to remember, before and after. */
const MemoryNote = ({ name, args }: Call) => (
  <dl className="flex flex-col gap-2 rounded-control bg-fill p-3 text-sm [overflow-wrap:anywhere] dark:bg-boxdark-2">
    <div>
      <dt className="text-xs text-muted dark:text-bodydark">Ghi nhớ trong</dt>
      <dd>{textOf(args.file_path) || textOf(args.path)}</dd>
    </div>
    {name === 'edit_file' ? (
      <div>
        <dt className="text-xs text-muted dark:text-bodydark">Nội dung đang có</dt>
        <dd className="whitespace-pre-wrap">{textOf(args.old_string)}</dd>
      </div>
    ) : null}
    <div>
      <dt className="text-xs text-muted dark:text-bodydark">Nội dung đề xuất</dt>
      <dd className="whitespace-pre-wrap">{textOf(args.content) || textOf(args.new_string)}</dd>
    </div>
  </dl>
);

const fieldsOf = ({ name, args }: Call): Fields =>
  new Map((EDITABLE_FIELDS[name] ?? []).map((field) => [field, args[field]]));

const toDecision = (call: Call, { isRejected, edits, note }: IAnswer): ToolDecision => {
  if (isRejected) return { type: 'reject', ...(note.trim() && { note: note.trim() }) };
  const { args } = changesOf(fieldsOf(call), edits);
  return Object.keys(args).length > 0 ? { type: 'edit', args } : { type: 'approve' };
};

interface IToolReviewCardProps {
  readonly review: IToolReview;
  readonly isBusy: boolean;
  readonly onDecide: (decisions: readonly ToolDecision[]) => void;
}

/** What the copilot is about to change. Nothing happens before each call has its answer. */
export const ToolReviewCard = ({ review, isBusy, onDecide }: IToolReviewCardProps) => {
  const calls = review.action_requests;
  const [answers, setAnswers] = useState<readonly IAnswer[]>(() => calls.map(() => UNTOUCHED));
  const group = useId();
  const hasInvalid = calls.some((call, index) => {
    const { isRejected, edits } = answers[index] ?? UNTOUCHED;
    return !isRejected && changesOf(fieldsOf(call), edits).invalid.length > 0;
  });
  const change = (at: number, next: Partial<IAnswer>): void => {
    setAnswers(answers.map((answer, index) => (index === at ? { ...answer, ...next } : answer)));
  };

  return (
    <section
      aria-label="Cần bạn duyệt"
      className="flex flex-col gap-4 rounded-card border border-warning/40 bg-warning/10 p-4 text-ink dark:text-white"
    >
      <h2 className="font-semibold">Cần bạn duyệt trước khi thực hiện thay đổi</h2>
      <ol className="flex flex-col gap-4">
        {calls.map((call, index) => {
          const { isRejected, edits, note } = answers[index] ?? UNTOUCHED;
          const allowed = review.review_configs[index]?.allowed_decisions ?? [];
          const fields = fieldsOf(call);
          return (
            <li
              // The calls of one review neither move nor change.
              key={`${call.name}-${index}`}
              className="flex flex-col gap-3 rounded-control border border-ivory-line bg-surface p-3 text-sm dark:border-strokedark dark:bg-boxdark"
            >
              {MEMORY_TOOLS.includes(call.name) ? (
                <MemoryNote {...call} />
              ) : (
                <ActionView type={call.name} body={call.args} description={call.description ?? ''} />
              )}
              <div className="flex flex-wrap gap-x-5">
                {[
                  { isRejection: false, label: 'Duyệt', name: 'approve' },
                  { isRejection: true, label: 'Từ chối', name: 'reject' },
                ]
                  .filter(({ name }) => allowed.includes(name))
                  .map(({ isRejection, label }) => (
                    <label key={label} className="flex min-h-11 items-center gap-2">
                      <input
                        type="radio"
                        name={`${group}-${index}`}
                        className="size-4 accent-brand"
                        checked={isRejected === isRejection}
                        onChange={() => {
                          change(index, { isRejected: isRejection });
                        }}
                      />
                      {label}
                    </label>
                  ))}
              </div>
              {isRejected ? (
                <TextField
                  label="Lý do (không bắt buộc)"
                  maxLength={1000}
                  value={note}
                  onValueChange={(next) => {
                    change(index, { note: next });
                  }}
                />
              ) : null}
              {!isRejected && fields.size > 0 && allowed.includes('edit') ? (
                <details>
                  <summary className="cursor-pointer py-2 font-medium">Sửa trước khi duyệt</summary>
                  <div className="mt-2">
                    <ActionFields
                      fields={fields}
                      edits={edits}
                      invalid={changesOf(fields, edits).invalid}
                      onEdit={(next) => {
                        change(index, { edits: next });
                      }}
                    />
                  </div>
                </details>
              ) : null}
            </li>
          );
        })}
      </ol>
      <Button
        className="self-start"
        disabled={hasInvalid}
        isLoading={isBusy}
        onClick={() => {
          onDecide(calls.map((call, index) => toDecision(call, answers[index] ?? UNTOUCHED)));
        }}
      >
        Gửi quyết định
      </Button>
    </section>
  );
};
