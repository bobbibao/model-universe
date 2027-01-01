import type { IProgressStep } from '../../../components/display/progress';
import type { Pawn } from './pawn';

const LABELS = ['Gửi hồ sơ', 'Khách đồng ý', 'Ký hợp đồng', 'Giải ngân', 'Trả tài sản'] as const;
/** How many of these steps lie behind a contract in each state. */
const DONE: Readonly<Record<Exclude<Pawn['status'], 'cancelled' | 'disposed'>, number>> = {
  ...{ submitted: 1, quoted: 1, accepted: 2, contract_confirmed: 3, in_custody: 3, active: 4, DUE_GRACE: 4 },
  ...{ OVERDUE_REVIEW: 4, repaid: 4, returned: 5 },
};

/** The way of a pledge: from the papers to the day the customer has it back. */
export const pawnStepsOf = ({ status, createdAt, disbursedAt }: Pawn): readonly IProgressStep[] => {
  const sent: IProgressStep = { label: LABELS[0], isDone: true, at: createdAt };
  const paidOut: IProgressStep = { label: LABELS[3], isDone: disbursedAt !== null, at: disbursedAt };
  if (status === 'cancelled') return [sent, { label: 'Đã hủy', isDone: true, isEnd: true }];
  if (status === 'disposed') return [sent, paidOut, { label: 'Đã thanh lý', isDone: true, isEnd: true }];
  return LABELS.map((label, index) => {
    if (index === 0) return sent;
    return index === 3 ? { ...paidOut, isDone: index < DONE[status] } : { label, isDone: index < DONE[status] };
  });
};
