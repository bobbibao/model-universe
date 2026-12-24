import { FormPageSection, useToast } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../components/alert';
import { TextField } from '../../components/fields';
import { useWrite } from '../../lib/use-write';
import type { Hold } from './hold';
import { Folded } from './hold-process-section';
import { disputeHold, resolveDispute } from './hold-writes';
import { ReasonForm } from './reason-form';

const LEGAL_MIN = 8;
const LEGAL_MAX = 255;

interface IWorkProps {
  readonly hold: Hold;
  readonly onChanged: () => Promise<void>;
}

const DisputeForm = ({ hold, onChanged }: IWorkProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();

  const dispute = async (reason: string): Promise<void> => {
    await write(async () => {
      await disputeHold(hold.id, reason);
      await onChanged();
      notify({ tone: 'success', title: 'Đã đánh dấu tranh chấp.' });
    });
  };

  return (
    <ReasonForm
      submitLabel="Đánh dấu tranh chấp"
      isBusy={isBusy}
      problem={problem}
      onSubmit={(reason) => void dispute(reason)}
    />
  );
};

const ResolveForm = ({ hold, onChanged }: IWorkProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const [reference, setReference] = useState('');
  const legalReference = reference.trim();
  const isTooShort = legalReference.length < LEGAL_MIN;

  const resolve = async (reason: string): Promise<void> => {
    if (isTooShort) return;
    await write(async () => {
      await resolveDispute(hold.id, { legalReference, reason });
      await onChanged();
      notify({ tone: 'success', title: 'Đã ghi quyết định xử lý.' });
    });
  };

  return (
    <ReasonForm
      submitLabel="Ghi quyết định, kết thúc tranh chấp"
      isBusy={isBusy}
      problem={problem}
      onSubmit={(reason) => void resolve(reason)}
    >
      {(isChecked) => (
        <TextField
          label="Căn cứ giải quyết"
          hint={`Từ ${LEGAL_MIN} ký tự, ví dụ số biên bản hoặc thư thỏa thuận`}
          isRequired
          autoComplete="off"
          maxLength={LEGAL_MAX}
          value={reference}
          error={isChecked && isTooShort ? `Ghi ít nhất ${LEGAL_MIN} ký tự.` : undefined}
          onValueChange={setReference}
        />
      )}
    </ReasonForm>
  );
};

interface IDisputeSectionProps extends IWorkProps {
  readonly canDispute: boolean;
  readonly canSettle: boolean;
}

/** Whoever handles the money opens a dispute, and somebody trusted with compliance settles it. */
export const DisputeSection = ({ canDispute, canSettle, ...work }: IDisputeSectionProps) => {
  const { isDisputed, isPaymentReversed } = work.hold;
  const isUnderReview = isDisputed || isPaymentReversed || work.hold.needsReconciliation;
  if (!isUnderReview && !canDispute) return null;

  return (
    <FormPageSection title="Đối soát và tranh chấp">
      {isUnderReview ? (
        <Alert tone="warning">
          {isDisputed
            ? 'Đang có tranh chấp nên không giao, không nhận thêm và không hoàn tiền.'
            : isPaymentReversed
              ? 'Ngân hàng đã lấy lại một khoản tiền. Hãy đối chiếu với sao kê.'
              : 'Có khoản tiền vào chưa khớp. Hãy đối chiếu với sao kê trước khi xử lý tiếp.'}
        </Alert>
      ) : null}
      {isDisputed && canSettle ? <ResolveForm {...work} /> : null}
      {isDisputed && !canSettle ? (
        <p className="text-sm text-muted dark:text-bodydark">Cần người có quyền tuân thủ ghi quyết định xử lý.</p>
      ) : null}
      {!isDisputed && canDispute ? (
        <Folded title="Đánh dấu tranh chấp">
          <DisputeForm {...work} />
        </Folded>
      ) : null}
    </FormPageSection>
  );
};
