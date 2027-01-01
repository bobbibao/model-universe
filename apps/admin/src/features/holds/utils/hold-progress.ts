import type { IProgressStep } from '../../../components/display/progress';
import type { Hold } from './hold';

/** The way of something the shop keeps for a customer, until they have it. */
export const holdStepsOf = (hold: Hold): readonly IProgressStep[] => {
  const { status, createdAt, startedAt, expiresAt, remainingVnd } = hold;
  const asked: IProgressStep = { label: 'Yêu cầu giữ', isDone: true, at: createdAt };
  const kept: IProgressStep = { label: 'Bắt đầu giữ', isDone: startedAt !== null, at: startedAt };
  const start = startedAt === null ? [asked] : [asked, kept];
  if (status === 'cancelled') return [...start, { label: 'Đã hủy', isDone: true, isEnd: true }];
  if (status === 'expired') return [...start, { label: 'Hết hạn', isDone: true, at: expiresAt, isEnd: true }];
  return [
    asked,
    kept,
    { label: 'Trả đủ tiền', isDone: remainingVnd === 0 },
    { label: 'Nhận hàng', isDone: status === 'completed' },
  ];
};
