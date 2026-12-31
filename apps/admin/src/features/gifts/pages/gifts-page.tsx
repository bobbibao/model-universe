import { Button, ConfirmDialog, DataTable, type IDataTableColumn, ListPage, StatusBadge, useToast } from '@mu/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { LoadProblem } from '../../../components/feedback/load-problem';
import { useWrite } from '../../../hooks/use-write';
import { ApiProblem, problemMessage } from '../../../lib/api/api-problem';
import { useReturnFocus } from '../../../lib/focus/focus-management';
import { GiftFormSection, type GiftFormStatus } from '../components/gift-form-section';
import { GiftPicture } from '../components/gift-picture';
import { GiftStockModal } from '../components/gift-stock-modal';
import { describeGiftCondition, type Gift, giftProblemOf, giftStatusOf, listGifts, removeGift } from '../utils/gift';

type Opened =
  | { readonly kind: 'form'; readonly gift?: Gift | undefined }
  | { readonly kind: 'stock'; readonly giftId: number }
  | { readonly kind: 'remove'; readonly gift: Gift };

/** Manages free gifts automatically attached to qualifying orders. */
export const Page = () => {
  const { notify } = useToast();
  const { write, problem: writeProblem, clearProblem } = useWrite();
  const pageContainer = useRef<HTMLElement>(null);
  const requestId = useRef(0);

  const [gifts, setGifts] = useState<readonly Gift[]>();
  const [isLoading, setIsLoading] = useState(true);
  const [loadProblem, setLoadProblem] = useState<string>();
  const [isForbidden, setIsForbidden] = useState(false);
  const [opened, setOpened] = useState<Opened>();
  const [pending, setPending] = useState<Opened>();
  const [formStatus, setFormStatus] = useState<GiftFormStatus>('clean');
  const [writeReason, setWriteReason] = useState<string>();
  const isBusy = formStatus === 'saving' || (isLoading && gifts !== undefined);

  useReturnFocus(opened !== undefined, pageContainer);

  const load = useCallback(async (): Promise<void> => {
    const id = ++requestId.current;
    setIsLoading(true);
    try {
      const items = await listGifts();
      if (requestId.current !== id) return;
      setGifts(items);
      setLoadProblem(undefined);
      setIsForbidden(false);
    } catch (error) {
      if (requestId.current !== id) return;
      setGifts(undefined);
      setIsForbidden(error instanceof ApiProblem && error.status === 403);
      setLoadProblem(problemMessage(error) || 'Không tải được danh sách quà tặng.');
    } finally {
      if (requestId.current === id) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    return () => {
      requestId.current += 1;
    };
  }, [load]);

  const show = (next: Opened): void => {
    clearProblem();
    setWriteReason(undefined);
    setFormStatus('clean');
    setOpened(next);
  };

  const open = (next: Opened): void => {
    if (isBusy) return;
    if (opened?.kind === 'form' && next.kind === 'form' && opened.gift?.id === next.gift?.id) return;
    if (formStatus === 'dirty') setPending(next);
    else show(next);
  };

  const close = (): void => {
    setFormStatus('clean');
    setOpened(undefined);
  };

  const remove = async ({ id, name }: Gift): Promise<void> => {
    setWriteReason(undefined);
    const { isDone, reason } = await write(async () => {
      await removeGift(id);
      await load();
    });
    if (!isDone) {
      setWriteReason(reason);
      return;
    }
    notify({ tone: 'success', title: `Đã xóa quà tặng ${name}.` });
  };

  const columns: readonly IDataTableColumn<Gift>[] = [
    {
      key: 'imageUrl',
      header: 'Ảnh',
      isEssential: true,
      className: 'w-14',
      render: ({ imageUrl }) => <GiftPicture imageUrl={imageUrl} />,
    },
    {
      key: 'name',
      header: 'Tên quà tặng',
      isSortable: true,
      isEssential: true,
      className: 'min-w-44 max-w-64',
      render: ({ name }) => (
        <span className="line-clamp-2 font-medium wrap-anywhere" title={name}>
          {name}
        </span>
      ),
    },
    {
      key: 'condition',
      header: 'Điều kiện',
      className: 'min-w-52',
      render: (gift) => <span className="wrap-anywhere">{describeGiftCondition(gift)}</span>,
    },
    {
      key: 'stock',
      header: 'Tồn kho',
      isSortable: true,
      className: 'tabular-nums whitespace-nowrap',
      render: ({ stock }) => stock.toLocaleString('vi-VN'),
    },
    {
      key: 'givenCount',
      header: 'Đã tặng',
      isSortable: true,
      className: 'tabular-nums whitespace-nowrap',
      render: ({ givenCount }) => givenCount.toLocaleString('vi-VN'),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      isEssential: true,
      className: 'whitespace-nowrap',
      render: (gift) => {
        const { status, label } = giftStatusOf(gift);
        return <StatusBadge status={status} label={label} />;
      },
    },
    {
      key: 'actions',
      header: <span className="sr-only">Thao tác</span>,
      isEssential: true,
      className: 'whitespace-nowrap',
      render: (gift) => (
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Sửa ${gift.name}`}
            disabled={isBusy}
            onClick={() => {
              open({ kind: 'form', gift });
            }}
          >
            Sửa
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Đổi tồn kho ${gift.name}`}
            disabled={isBusy}
            onClick={() => {
              open({ kind: 'stock', giftId: gift.id });
            }}
          >
            Tồn kho
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-danger"
            aria-label={`Xóa ${gift.name}`}
            disabled={isBusy}
            onClick={() => {
              open({ kind: 'remove', gift });
            }}
          >
            Xóa
          </Button>
        </div>
      ),
    },
  ];

  const displayWriteProblem = giftProblemOf(writeProblem, writeReason);
  const hasBanner = Boolean(displayWriteProblem ?? loadProblem);

  return (
    <ListPage
      ref={pageContainer}
      title="Quà tặng kèm"
      subtitle="Quà tặng miễn phí tự động kèm theo đơn hàng đủ điều kiện."
      contentClassName="flex flex-col gap-6"
      actions={
        isForbidden ? undefined : (
          <Button
            disabled={isBusy}
            onClick={() => {
              open({ kind: 'form' });
            }}
          >
            Thêm quà tặng
          </Button>
        )
      }
      banner={
        hasBanner ? (
          <div className="space-y-2">
            {displayWriteProblem ? <Alert>{displayWriteProblem}</Alert> : null}
            {loadProblem ? (
              isForbidden ? (
                <Alert>{loadProblem}</Alert>
              ) : (
                <LoadProblem isLoading={isLoading} onRetry={() => void load()}>
                  {loadProblem}
                </LoadProblem>
              )
            ) : null}
          </div>
        ) : undefined
      }
    >
      {opened?.kind === 'form' ? (
        <GiftFormSection
          key={opened.gift?.id ?? 'new'}
          gift={opened.gift}
          onClose={close}
          onSaved={load}
          onStatusChange={setFormStatus}
        />
      ) : null}

      {pending ? (
        <ConfirmDialog
          isOpen
          tone="danger"
          title="Bỏ thay đổi chưa lưu?"
          description="Các thay đổi của quà tặng đang sửa sẽ mất."
          confirmLabel="Bỏ thay đổi"
          cancelLabel="Tiếp tục sửa"
          onOpenChange={(isOpen) => {
            if (!isOpen) setPending(undefined);
          }}
          onConfirm={() => {
            show(pending);
          }}
        />
      ) : null}

      {gifts !== undefined || isLoading ? (
        <DataTable
          columns={columns}
          data={gifts ?? []}
          rowKey={({ id }) => id}
          isLoading={isLoading && gifts === undefined}
          emptyText='Chưa có quà tặng kèm nào. Bấm "Thêm quà tặng" để tạo quà tự động kèm theo đơn hàng.'
          storageKey="admin-gifts"
          labels={{ tableRegion: 'Danh sách quà tặng kèm', recordCount: (count) => `${count} quà tặng` }}
        />
      ) : null}

      {opened?.kind === 'stock' ? (
        <GiftStockModal
          gift={gifts?.find(({ id }) => id === opened.giftId)}
          isRefreshing={isLoading}
          onClose={close}
          onRefresh={load}
        />
      ) : null}

      {opened?.kind === 'remove' ? (
        <ConfirmDialog
          isOpen
          onOpenChange={(isOpen) => {
            if (!isOpen) close();
          }}
          tone="danger"
          title={`Xóa quà tặng ${opened.gift.name}?`}
          description="Các đơn hàng đã nhận quà này vẫn giữ nguyên quà tặng."
          confirmLabel="Xóa quà tặng"
          onConfirm={() => remove(opened.gift)}
        />
      ) : null}
    </ListPage>
  );
};
