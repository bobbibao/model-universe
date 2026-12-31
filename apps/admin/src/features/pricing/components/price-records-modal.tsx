import { Button, formatDate, formatVnd, Modal, Money, type StatusKey, StatusBadge, useToast } from '@mu/ui';
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { MoneyField, TextAreaField } from '../../../components/forms/fields';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { focusWhenLost } from '../../../lib/focus/focus-management';
import { useWrite } from '../../../hooks/use-write';
import { COST_KEYS, COST_LABELS, type CostKey, type CostRecord, type ProductPrices } from '../utils/price';
import { approveCosts, approveSellingPrice, proposeCosts, withdrawCosts } from '../utils/price-writes';

const REASON_MAX = 1000;
const STATUSES: Readonly<Record<CostRecord['status'], { readonly label: string; readonly look: StatusKey }>> = {
  DRAFT: { label: 'Chờ người thứ hai duyệt', look: 'warning' },
  APPROVED: { label: 'Đã duyệt', look: 'settled' },
  RETIRED: { label: 'Đã thay thế hoặc rút lại', look: 'paused' },
};

type Costs = Readonly<Record<CostKey, number | null>>;

interface IProposalFormProps {
  readonly product: ProductPrices;
  readonly onSaved: () => Promise<void>;
}

const ProposalForm = ({ product, onSaved }: IProposalFormProps) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const form = useRef<HTMLFormElement>(null);
  const [costs, setCosts] = useState<Costs>(() => ({
    ...{ buyInVnd: product.importPriceVnd || null, repairVnd: 0, packagingVnd: 0, handlingVnd: 0 },
    ...{ shippingSubsidyVnd: 0, fixedFeeVnd: 0, expectedReturnVnd: 0 },
  }));
  const [reason, setReason] = useState('');
  const [isChecked, setIsChecked] = useState(false);

  const propose = async (): Promise<void> => {
    setIsChecked(true);
    const { buyInVnd, ...extras } = costs;
    if (!buyInVnd || !reason.trim()) {
      focusFirstError(form);
      return;
    }
    const known = Object.fromEntries(Object.entries(extras).map(([key, amountVnd]) => [key, amountVnd ?? 0]));
    const body = { ...known, buyInVnd, reason: reason.trim() };
    await write(async () => {
      await proposeCosts(product.id, body, headersFor(body));
      await onSaved();
      notify({ tone: 'success', title: 'Đã gửi đề xuất, chờ quản trị viên khác duyệt.' });
      setReason('');
      setIsChecked(false);
    });
  };

  return (
    <form
      ref={form}
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        void propose();
      }}
    >
      <h3 className="font-semibold">Đề xuất giá vốn mới cho một chiếc</h3>
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        {COST_KEYS.map((key) => (
          <MoneyField
            key={key}
            label={COST_LABELS[key]}
            isRequired={key === 'buyInVnd'}
            valueVnd={costs[key]}
            error={isChecked && key === 'buyInVnd' && !costs.buyInVnd ? 'Nhập số tiền lớn hơn 0.' : undefined}
            onValueVndChange={(amountVnd) => {
              setCosts((current) => ({ ...current, [key]: amountVnd }));
            }}
          />
        ))}
      </div>
      <TextAreaField
        label="Lý do"
        isRequired
        rows={2}
        maxLength={REASON_MAX}
        value={reason}
        error={isChecked && !reason.trim() ? 'Hãy ghi lý do.' : undefined}
        onValueChange={setReason}
      />
      {problem ? <Alert>{problem}</Alert> : null}
      <Button type="submit" variant="secondary" isLoading={isBusy}>
        Gửi đề xuất
      </Button>
    </form>
  );
};

interface ICostRecordItemProps {
  readonly record: CostRecord;
  readonly isOwn: boolean;
  readonly isBusy: boolean;
  readonly busyAction: 'approve' | 'withdraw' | undefined;
  readonly onApprove: () => void;
  readonly onWithdraw: () => void;
}

const CostRecordItem = ({ record, isOwn, isBusy, busyAction, onApprove, onWithdraw }: ICostRecordItemProps) => {
  const { version, status, reason, createdAt } = record;
  const parts = COST_KEYS.filter((key) => record[key] > 0);
  return (
    <li className="space-y-2 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">
          Bản {version} · {formatDate(createdAt)}
        </span>
        <StatusBadge status={STATUSES[status].look} label={STATUSES[status].label} />
      </div>
      <p className="text-muted dark:text-bodydark">
        {parts.map((key) => `${COST_LABELS[key]} ${formatVnd(record[key])}`).join(' · ')}
      </p>
      <p className="wrap-anywhere">{reason}</p>
      {status === 'DRAFT' ? (
        <div className="flex flex-wrap items-center gap-2">
          {isOwn ? (
            <span className="text-muted dark:text-bodydark">Đề xuất của bạn, cần quản trị viên khác duyệt.</span>
          ) : (
            <Button
              size="sm"
              isLoading={busyAction === 'approve'}
              disabled={isBusy}
              aria-label={`Duyệt giá vốn bản ${version}`}
              onClick={onApprove}
            >
              Duyệt
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            isLoading={busyAction === 'withdraw'}
            disabled={isBusy}
            aria-label={`Rút lại giá vốn bản ${version}`}
            onClick={onWithdraw}
          >
            Rút lại
          </Button>
        </div>
      ) : null}
    </li>
  );
};

interface IPriceRecordsModalProps {
  readonly product: ProductPrices;
  readonly userId: number;
  readonly onClose: () => void;
  readonly onSaved: () => Promise<void>;
}

/** The selling price S and the costs of one product, with what waits for an approval. */
export const PriceRecordsModal = ({ product, userId, onClose, onSaved }: IPriceRecordsModalProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const body = useRef<HTMLDivElement>(null);
  const [busyKey, setBusyKey] = useState<string>();
  const { sellingPriceVnd, sellingPriceApprovedAt, listPriceVnd, buybackPriceVnd, importPriceVnd, costs } = product;

  const act = async (key: string, action: () => Promise<void>, title: string): Promise<void> => {
    setBusyKey(key);
    try {
      await write(async () => {
        await action();
        await onSaved();
        focusWhenLost(body);
        notify({ tone: 'success', title });
      });
    } finally {
      setBusyKey(undefined);
    }
  };

  const facts = [
    { label: 'Giá web R', amountVnd: listPriceVnd },
    { label: 'Giá bán thực S', amountVnd: sellingPriceVnd },
    { label: 'Giá thu', amountVnd: buybackPriceVnd },
    { label: 'Giá nhập', amountVnd: importPriceVnd },
    { label: 'Giá vốn để kiểm tra mã ưu đãi', amountVnd: product.unitCostVnd },
  ];
  return (
    <Modal
      isOpen
      size="lg"
      onOpenChange={(isOpen) => {
        if (!isOpen && !isBusy) onClose();
      }}
      title={product.name}
      description={product.sku}
    >
      <div ref={body} className="space-y-6 text-sm">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {facts.map(({ label, amountVnd }) => (
            <div key={label}>
              <dt className="text-muted dark:text-bodydark">{label}</dt>
              <dd>{amountVnd ? <Money amountVnd={amountVnd} size="sm" /> : '—'}</dd>
            </div>
          ))}
        </dl>
        {product.isMismatched ? (
          <Alert tone="warning">
            Giá web không còn theo S. Hãy{' '}
            <Link to={`/products/${product.id}`} className="font-medium underline">
              mở sản phẩm
            </Link>{' '}
            và lưu lại để tính lại giá.
          </Alert>
        ) : null}
        {sellingPriceVnd === null ? (
          <p>Sản phẩm chưa có giá bán thực S. Hãy nhập S ở trang sửa sản phẩm.</p>
        ) : sellingPriceApprovedAt ? (
          <p>Giá S đã duyệt ngày {formatDate(sellingPriceApprovedAt)}.</p>
        ) : (
          <div className="space-y-2">
            <p>Giá S chưa duyệt nên cửa hàng chưa báo giá thu mô hình này.</p>
            <Button
              isLoading={busyKey === 'selling-price'}
              disabled={isBusy}
              onClick={() =>
                void act('selling-price', () => approveSellingPrice(product.id), 'Đã duyệt giá bán thực S.')
              }
            >
              Duyệt S {formatVnd(sellingPriceVnd)}
            </Button>
          </div>
        )}
        {problem ? <Alert>{problem}</Alert> : null}
        <section aria-label="Hồ sơ giá vốn">
          <h3 className="font-semibold">Hồ sơ giá vốn</h3>
          {costs.length === 0 ? <p>Chưa có. Mã ưu đãi đang được kiểm tra theo giá nhập.</p> : null}
          <ul className="divide-y divide-ivory-line dark:divide-strokedark">
            {costs.map((record) => (
              <CostRecordItem
                key={record.id}
                record={record}
                isOwn={record.proposedByUserId === userId}
                isBusy={isBusy}
                busyAction={
                  busyKey === `approve-${record.id}`
                    ? 'approve'
                    : busyKey === `withdraw-${record.id}`
                      ? 'withdraw'
                      : undefined
                }
                onApprove={() =>
                  void act(
                    `approve-${record.id}`,
                    () => approveCosts(record.id),
                    `Đã duyệt giá vốn bản ${record.version}.`,
                  )
                }
                onWithdraw={() =>
                  void act(
                    `withdraw-${record.id}`,
                    () => withdrawCosts(record.id),
                    `Đã rút lại giá vốn bản ${record.version}.`,
                  )
                }
              />
            ))}
          </ul>
        </section>
        <ProposalForm key={costs.length} product={product} onSaved={onSaved} />
      </div>
    </Modal>
  );
};
