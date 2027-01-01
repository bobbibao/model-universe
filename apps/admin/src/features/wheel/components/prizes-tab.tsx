import { Button, ConfirmDialog, DataTable, formatVnd, type IDataTableColumn, StatusBadge, useToast } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { useWrite } from '../../../hooks/use-write';
import {
  averageOf,
  chanceOf,
  KIND_LABELS,
  MAX_ON_WHEEL,
  onWheel,
  prizeText,
  removePrize,
  savePrize,
  shareText,
  type WheelPrize,
} from '../utils/wheel';
import { PrizeForm } from './prize-form';

type Opened =
  { readonly kind: 'form'; readonly prize?: WheelPrize } | { readonly kind: 'remove'; readonly prize: WheelPrize };

interface IPrizesTabProps {
  readonly prizes: readonly WheelPrize[];
  readonly onSaved: () => Promise<void>;
}

/** What is on the wheel, how likely each prize is, and every change of it. */
export const PrizesTab = ({ prizes, onSaved }: IPrizesTabProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const [opened, setOpened] = useState<Opened>();
  const active = onWheel(prizes);
  const average = averageOf(prizes);

  const close = (): void => {
    setOpened(undefined);
  };
  const toggle = async ({ id, ...terms }: WheelPrize): Promise<void> => {
    await write(async () => {
      await savePrize(id, { ...terms, isActive: !terms.isActive });
      await onSaved();
      const done = terms.isActive ? 'Đã gỡ khỏi vòng quay:' : 'Đã đưa lên vòng quay:';
      notify({ tone: 'success', title: `${done} ${terms.label}.` });
    });
  };
  const remove = async ({ id, label }: WheelPrize): Promise<void> => {
    await write(async () => {
      await removePrize(id);
      await onSaved();
      notify({ tone: 'success', title: `Đã xóa giải ${label}.` });
    });
  };

  const columns: readonly IDataTableColumn<WheelPrize>[] = [
    {
      key: 'label',
      header: 'Giải thưởng',
      isEssential: true,
      className: 'min-w-56',
      render: (prize) => (
        <>
          <span className="font-medium">{prize.label}</span>
          <span className="block text-xs text-muted dark:text-bodydark">{prizeText(prize)}</span>
        </>
      ),
    },
    { key: 'kind', header: 'Loại', render: ({ prize }) => KIND_LABELS[prize.kind] },
    {
      key: 'chance',
      header: 'Tỉ lệ trúng',
      isEssential: true,
      className: 'whitespace-nowrap tabular-nums',
      render: (prize) => (
        <>
          <span className="font-medium">{shareText(chanceOf(prize, prizes))}</span>
          <span className="block text-xs text-muted dark:text-bodydark">
            {prize.weight.toLocaleString('vi-VN')} phần
          </span>
        </>
      ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      className: 'whitespace-nowrap',
      render: ({ isActive }) => (
        <StatusBadge status={isActive ? 'active' : 'paused'} label={isActive ? 'Trên vòng quay' : 'Đang tắt'} />
      ),
    },
    {
      key: 'actions',
      header: 'Thao tác',
      isEssential: true,
      render: (prize) => (
        <div className="flex gap-1">
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Sửa giải ${prize.label}`}
            onClick={() => {
              setOpened({ kind: 'form', prize });
            }}
          >
            Sửa
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={isBusy}
            aria-label={`${prize.isActive ? 'Tắt' : 'Bật'} giải ${prize.label}`}
            onClick={() => void toggle(prize)}
          >
            {prize.isActive ? 'Tắt' : 'Bật'}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Xóa giải ${prize.label}`}
            onClick={() => {
              setOpened({ kind: 'remove', prize });
            }}
          >
            Xóa
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {problem ? <Alert>{problem}</Alert> : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted dark:text-bodydark">
          {active.length === 0
            ? 'Vòng quay đang đóng vì chưa có giải nào được bật.'
            : `${active.length}/${MAX_ON_WHEEL} giải trên vòng quay. Trung bình một lượt tặng ${average.points.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} điểm và nhiều nhất ${formatVnd(average.mostVnd)} tiền giảm.`}
        </p>
        <Button
          onClick={() => {
            setOpened({ kind: 'form' });
          }}
        >
          Thêm giải
        </Button>
      </div>
      <DataTable
        columns={columns}
        data={[...prizes]}
        rowKey={({ id }) => id}
        emptyText="Chưa có giải nào. Thêm giải để mở vòng quay."
        storageKey="admin-wheel-prizes"
        labels={{ tableRegion: 'Các giải của vòng quay', recordCount: (count) => `${count} giải` }}
      />
      {opened?.kind === 'form' ? (
        <PrizeForm prize={opened.prize} prizes={prizes} onClose={close} onSaved={onSaved} />
      ) : null}
      {opened?.kind === 'remove' ? (
        <ConfirmDialog
          isOpen
          onOpenChange={close}
          tone="danger"
          title={`Xóa giải ${opened.prize.label}?`}
          description="Tỉ lệ trúng của các giải còn lại tăng theo. Quà khách đã trúng và thống kê giữ nguyên."
          confirmLabel="Xóa giải"
          onConfirm={() => remove(opened.prize)}
        />
      ) : null}
    </div>
  );
};
