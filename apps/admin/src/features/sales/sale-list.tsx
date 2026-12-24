import { Button, ConfirmDialog, formatDateTime, FormPageSection, StatusBadge, useToast } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../components/alert';
import { useWrite } from '../../lib/use-write';
import { briefOf, cancelSale, type SaleCampaign, salePath, STATE_LABELS, stateOf } from './sale';

interface ISaleListProps {
  readonly campaigns: readonly SaleCampaign[];
  readonly onSaved: () => Promise<void>;
}

/** The latest sales, each with its page in the shop. */
export const SaleList = ({ campaigns, onSaved }: ISaleListProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const [stopping, setStopping] = useState<SaleCampaign>();

  const stop = async ({ id, title }: SaleCampaign): Promise<void> => {
    await write(async () => {
      await cancelSale(id);
      await onSaved();
      notify({ tone: 'success', title: `Đã dừng ${title}. Đơn đã đặt giữ nguyên giá.` });
    });
    setStopping(undefined);
  };
  const copyBrief = async (campaign: SaleCampaign): Promise<void> => {
    try {
      await navigator.clipboard.writeText(briefOf(campaign, globalThis.location.origin));
      notify({ tone: 'success', title: 'Đã sao chép thông tin để viết bài.' });
    } catch {
      notify({ tone: 'danger', title: 'Trình duyệt chưa cho phép sao chép.' });
    }
  };

  return (
    <FormPageSection title="Các sự kiện">
      {problem ? <Alert>{problem}</Alert> : null}
      {campaigns.length === 0 ? <p className="text-sm">Chưa có sự kiện nào.</p> : null}
      <ul className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
        {campaigns.map((campaign) => {
          const { id, title, startsAt, endsAt, kind, products } = campaign;
          const state = stateOf(campaign);
          return (
            <li key={id} className="flex flex-wrap items-start justify-between gap-3 py-4">
              <div className="min-w-0 space-y-1">
                <StatusBadge status={STATE_LABELS[state].look} label={STATE_LABELS[state].label} />
                <h3 className="font-semibold wrap-anywhere">{title}</h3>
                <p className="text-muted dark:text-bodydark">
                  {formatDateTime(startsAt)} đến {formatDateTime(endsAt)}
                </p>
                <p className="text-muted dark:text-bodydark">
                  {products.length} sản phẩm · {kind === 'weekly' ? 'tự chọn hàng tuần' : 'cửa hàng chọn'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  aria-label={`Sao chép thông tin viết bài của ${title}`}
                  onClick={() => void copyBrief(campaign)}
                >
                  Sao chép để viết bài
                </Button>
                <Button asChild size="sm" variant="secondary">
                  <a href={salePath(id)} target="_blank" rel="noreferrer" aria-label={`Xem ${title} trên cửa hàng`}>
                    Xem trên cửa hàng
                  </a>
                </Button>
                {state === 'running' || state === 'upcoming' ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-danger"
                    aria-label={`Dừng ${title}`}
                    onClick={() => {
                      setStopping(campaign);
                    }}
                  >
                    Dừng
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      {stopping ? (
        <ConfirmDialog
          isOpen
          onOpenChange={() => {
            if (!isBusy) setStopping(undefined);
          }}
          tone="danger"
          title={`Dừng ${stopping.title}?`}
          description="Sản phẩm trở lại giá thường ngay. Đơn đã đặt giữ nguyên giá, và sự kiện này không chạy lại được."
          confirmLabel="Dừng sự kiện"
          cancelLabel="Để chạy tiếp"
          onConfirm={() => stop(stopping)}
        />
      ) : null}
    </FormPageSection>
  );
};
