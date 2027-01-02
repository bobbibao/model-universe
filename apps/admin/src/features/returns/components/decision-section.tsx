import { Button, ConfirmDialog, formatDateTime, FormPageSection, useToast } from '@mu/ui';
import { useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { TextAreaField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { focusWhenLost, useReturnFocus } from '../../../lib/focus/focus-management';
import type { ReturnCase } from '../utils/return';
import { askForEvidence, confirmComplaint, reviewReturn } from '../utils/return-writes';
import { CaseHistory } from './offer-section';

const NOTE_MAX = 1000;

interface IDecisionSectionProps {
  readonly value: ReturnCase;
  readonly canManage: boolean;
  readonly onChanged: () => Promise<void>;
}

/** Whether the evidence is enough: the shop agrees, asks for more, or refuses. */
export const DecisionSection = ({ value, canManage, onChanged }: IDecisionSectionProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const section = useRef<HTMLElement>(null);
  const [note, setNote] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const { id, stage, evidenceRequest, events } = value;
  const isAwaiting = stage === 'evidence' && evidenceRequest !== null;
  const words = note.trim();

  useReturnFocus(isRejecting, section);

  const run = async (work: () => Promise<void>, done: string): Promise<void> => {
    await write(async () => {
      await work();
      await onChanged();
      focusWhenLost(section);
      setNote('');
      setIsChecked(false);
      notify({ tone: 'success', title: done });
    });
  };
  /** The customer reads the words, so there have to be some. */
  const withWords = (next: () => void): void => {
    setIsChecked(true);
    if (words) next();
    else focusFirstError(section);
  };

  return (
    <FormPageSection
      ref={section}
      title="Kiểm tra bằng chứng"
      description={
        isAwaiting
          ? `Khách có tới ${formatDateTime(evidenceRequest.dueAt)} để gửi thêm.`
          : 'Xem video và ảnh, rồi xác nhận hoặc trả lời khách.'
      }
    >
      {isAwaiting ? (
        <p className="rounded-control bg-fill p-4 text-sm wrap-anywhere whitespace-pre-line dark:bg-boxdark-2">
          Đã hỏi: {evidenceRequest.note}
        </p>
      ) : null}
      {canManage ? (
        <div className="flex flex-col gap-4">
          <div>
            <Button
              className="w-full"
              isLoading={isBusy && !isRejecting}
              onClick={() => {
                void run(() => confirmComplaint(id), `Đã xác nhận. Khách nhận mã KN${id}.`);
              }}
            >
              Xác nhận khiếu nại
            </Button>
            <p className="mt-2 text-sm text-muted dark:text-bodydark">
              Khách nhận mã KN{id}. Bước này chưa hứa khoản tiền nào.
            </p>
          </div>
          <TextAreaField
            label="Lời nhắn cho khách"
            hint="Cần ghi khi hỏi thêm bằng chứng hoặc từ chối."
            rows={3}
            maxLength={NOTE_MAX}
            value={note}
            error={isChecked && !words ? 'Ghi điều khách cần biết.' : undefined}
            onValueChange={setNote}
          />
          <div className="flex flex-wrap gap-3">
            <Button
              variant="secondary"
              disabled={isBusy}
              onClick={() => {
                withWords(() => {
                  void run(() => askForEvidence(id, words), 'Đã hỏi khách. Khách có 24 giờ để gửi.');
                });
              }}
            >
              {isAwaiting ? 'Hỏi lại' : 'Hỏi thêm bằng chứng'}
            </Button>
            {isAwaiting ? null : (
              <Button
                variant="ghost"
                className="text-danger"
                disabled={isBusy}
                onClick={() => {
                  withWords(() => {
                    setIsRejecting(true);
                  });
                }}
              >
                Từ chối khiếu nại
              </Button>
            )}
          </div>
        </div>
      ) : null}
      {problem ? <Alert>{problem}</Alert> : null}
      <CaseHistory events={events} />
      {isRejecting ? (
        <ConfirmDialog
          isOpen
          onOpenChange={setIsRejecting}
          tone="danger"
          title={`Từ chối khiếu nại #${id}?`}
          description="Khách nhận được lý do đã ghi."
          confirmLabel="Từ chối"
          cancelLabel="Quay lại"
          onConfirm={async () => {
            await run(() => reviewReturn(id, { decision: 'REJECTED', note: words }), 'Đã từ chối khiếu nại.');
            setIsRejecting(false);
          }}
        />
      ) : null}
    </FormPageSection>
  );
};
