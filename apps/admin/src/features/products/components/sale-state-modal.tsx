import { Button, Modal, useToast } from '@mu/ui';
import { Alert } from '../../../components/feedback/alert';
import { useWrite } from '../../../hooks/use-write';
import type { ProductRow } from '../utils/product';
import { editInBulk } from '../utils/product-bulk';

export type SaleChange = 'stop' | 'resume';

const TEXTS = {
  stop: {
    verb: 'Ngưng bán',
    done: 'Đã ngưng bán',
    effect: 'bị ẩn khỏi cửa hàng và tắt nổi bật. Tồn kho, giá và lịch sử giữ nguyên; bán lại được bất cứ lúc nào.',
  },
  resume: { verb: 'Bán lại', done: 'Đã bán lại', effect: 'hiện lại trên cửa hàng.' },
} as const;

interface ISaleStateModalProps {
  readonly change: SaleChange;
  readonly products: readonly ProductRow[];
  readonly onClose: () => void;
  readonly onSaved: () => Promise<void>;
}

/** Asks once before the chosen products leave the shop or come back to it. */
export const SaleStateModal = ({ change, products, onClose, onSaved }: ISaleStateModalProps) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const { verb, done, effect } = TEXTS[change];
  const isStop = change === 'stop';
  const changing = products.filter(({ isArchived, listingStatus }) =>
    isStop ? !isArchived : isArchived || listingStatus !== 'published',
  ).length;
  const unchanged = products.length - changing;

  const save = async (): Promise<void> => {
    const { isDone } = await write(async () => {
      const { updatedCount } = await editInBulk(products, { isArchived: isStop }, headersFor);
      await onSaved();
      notify({ tone: 'success', title: `${done} ${updatedCount} sản phẩm.` });
    });
    if (isDone) onClose();
  };

  return (
    <Modal
      isOpen
      onOpenChange={() => {
        if (!isBusy) onClose();
      }}
      title={`${verb} sản phẩm đã chọn?`}
      description={
        changing > 0
          ? `${changing} sản phẩm sẽ ${effect}${unchanged > 0 ? ` ${unchanged} sản phẩm còn lại đã ở trạng thái này.` : ''}`
          : 'Các sản phẩm đã chọn đều ở trạng thái này rồi.'
      }
      footer={
        <>
          <Button variant="ghost" disabled={isBusy} onClick={onClose}>
            Hủy
          </Button>
          <Button
            variant={isStop ? 'danger' : 'primary'}
            isLoading={isBusy}
            disabled={changing === 0}
            onClick={() => {
              void save();
            }}
          >
            {verb} {changing} sản phẩm
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <ul className="max-h-60 overflow-y-auto rounded-control bg-fill px-4 py-2 text-sm dark:bg-boxdark-2">
          {products.map(({ id, name }) => (
            <li key={id} className="py-1 wrap-anywhere">
              #{id} · {name}
            </li>
          ))}
        </ul>
        {problem ? <Alert>{problem}</Alert> : null}
      </div>
    </Modal>
  );
};
