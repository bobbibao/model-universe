import type { IProgressStep } from '../../../components/display/progress';
import type { Buyback } from './buyback';

const LABELS = ['Khách gửi', 'Báo giá sơ bộ', 'Kiểm hàng', 'Chốt giá', 'Thanh toán'] as const;
/** How many of these steps lie behind a request in each state. */
const DONE: Readonly<Record<Exclude<Buyback['status'], 'returning' | 'cancelled'>, number>> = {
  ...{ submitted: 1, need_more_evidence: 1, quoted: 2, awaiting_item: 2, inspecting: 2, reinspection_requested: 2 },
  ...{ awaiting_acceptance: 3, awaiting_payout: 4, completed: 5 },
};

/** The way of a model from the customer's shelf to the shop. */
export const buybackStepsOf = ({ status, createdAt }: Buyback): readonly IProgressStep[] => {
  const sent: IProgressStep = { label: LABELS[0], isDone: true, at: createdAt };
  if (status === 'returning') return [sent, { label: 'Hoàn trả cho khách', isDone: false, note: 'Đang hoàn trả' }];
  if (status === 'cancelled') return [sent, { label: 'Đã hủy', isDone: true, isEnd: true }];
  return LABELS.map((label, index) => (index === 0 ? sent : { label, isDone: index < DONE[status] }));
};
