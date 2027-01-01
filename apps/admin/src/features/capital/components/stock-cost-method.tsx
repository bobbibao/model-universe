import { saleStockCostMethod } from '@mu/domain';
import { Button, formatDateTime, FormPageSection, Modal, useToast } from '@mu/ui';
import { useState } from 'react';
import { useRevalidator } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { useWrite } from '../../../hooks/use-write';
import { approvePolicy, type Policy } from '../../policies/utils/policy';

const METHODS = {
  FIFO: 'Nhập trước, xuất trước',
  HIFO: 'Giá vốn cao nhất, xuất trước',
} as const;

export const StockCostMethod = ({ policy }: { readonly policy: Policy | undefined }) => {
  const current = saleStockCostMethod(policy?.settings.method);
  const next = current === 'FIFO' ? 'HIFO' : 'FIFO';
  const [isOpen, setOpen] = useState(false);
  const { write, problem, isBusy, clearProblem } = useWrite();
  const { revalidate } = useRevalidator();
  const { notify } = useToast();

  const change = async () => {
    const { isDone } = await write(() =>
      approvePolicy('stock-cost', {
        settings: { method: next },
        expectedVersion: policy?.version ?? 0,
        reason: `Đổi cách chọn lô từ ${current} sang ${next}`,
        isConfirmed: true,
      }),
    );
    if (!isDone) return;
    setOpen(false);
    await revalidate();
    notify({ tone: 'success', title: `Đã chuyển sang ${next}` });
  };

  return (
    <FormPageSection
      title="Giá vốn khi bán hàng"
      actions={
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            clearProblem();
            setOpen(true);
          }}
        >
          Đổi phương pháp
        </Button>
      }
    >
      <div className="space-y-1">
        <p className="text-lg font-semibold">
          {current} · {METHODS[current]}
        </p>
        <p className="text-xs text-muted dark:text-bodydark">
          {policy ? `Áp dụng từ ${formatDateTime(policy.createdAt)}` : 'Mặc định của cửa hàng'}
        </p>
      </div>
      <p className="text-sm">
        Mỗi mã hàng có các lô riêng. Giá vốn của đơn bằng tổng giá mua của những chiếc đã xuất từ từng lô.
      </p>
      <p className="text-xs text-muted dark:text-bodydark">
        Đơn đã giữ hàng vẫn dùng lô cũ. Giá vốn nhập tay khi đối soát được ưu tiên.
      </p>
      {isOpen ? (
        <Modal
          isOpen
          title={`Chuyển từ ${current} sang ${next}?`}
          onOpenChange={() => {
            if (!isBusy) setOpen(false);
          }}
          footer={
            <>
              <Button
                variant="secondary"
                disabled={isBusy}
                onClick={() => {
                  setOpen(false);
                }}
              >
                Giữ {current}
              </Button>
              <Button isLoading={isBusy} onClick={() => void change()}>
                Áp dụng {next}
              </Button>
            </>
          }
        >
          <div className="space-y-4 text-sm">
            <p>
              Từ lần giữ hàng hoặc bán tiếp theo, cửa hàng sẽ ưu tiên{' '}
              {next === 'HIFO'
                ? 'lô có giá vốn cao nhất. Nếu bằng giá, lô cũ hơn được chọn trước. Lô chưa rõ giá được chọn sau cùng.'
                : 'lô nhập sớm nhất, dù giá mua cao hay thấp.'}
            </p>
            <div className="space-y-2 rounded-lg bg-black/5 p-4 dark:bg-white/5">
              <p className="font-medium">Ví dụ bán một chiếc giá 1.200.000 ₫</p>
              <p>Lô cũ giá 800.000 ₫, lô mới giá 1.000.000 ₫.</p>
              <dl className="divide-y divide-ivory-line tabular-nums dark:divide-strokedark">
                <div className="flex justify-between py-2">
                  <dt>FIFO · Lô cũ</dt>
                  <dd>Lãi gộp 400.000 ₫</dd>
                </div>
                <div className="flex justify-between pt-2">
                  <dt>HIFO · Lô mới</dt>
                  <dd>Lãi gộp 200.000 ₫</dd>
                </div>
              </dl>
            </div>
            <p>Doanh thu không đổi. Đơn đã phân lô và lợi nhuận đã chốt được giữ nguyên.</p>
            {problem ? <Alert>{problem}</Alert> : null}
          </div>
        </Modal>
      ) : null}
    </FormPageSection>
  );
};
