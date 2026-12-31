import { Button, formatDateTime, FormPageSection } from '@mu/ui';
import { Alert } from '../../../components/feedback/alert';
import { carrierLabelsOf, type LabelSize, labelsPath, listPath } from '../utils/delivery-writes';
import { useLabels } from '../hooks/use-labels';

export const LABEL_SIZES: Readonly<Record<LabelSize, string>> = {
  A6: 'A6 (105 × 148 mm)',
  '100x150': 'Nhiệt 100 × 150 mm',
  A4: 'A4 (4 nhãn/trang)',
};

interface IBatch {
  readonly id: number;
  readonly size: LabelSize;
  readonly labelCount: number;
  readonly reprintCount: number;
  readonly createdAt: string;
  readonly createdBy: string | null;
}

interface IBatchActionsProps {
  readonly batchId: number;
  readonly isBusy: boolean;
  readonly onPrint: (batchId: number) => void;
  readonly onCarrierLabels: (batchId: number) => void;
}

/** The 5 actions of a print batch: direct print, download PDF, view PDF, CSV list, and carrier labels. */
export const BatchActions = ({ batchId, isBusy, onPrint, onCarrierLabels }: IBatchActionsProps) => (
  <div className="flex flex-wrap gap-2">
    <Button
      size="sm"
      variant="primary"
      aria-label={`In nhãn đợt ${batchId}`}
      disabled={isBusy}
      onClick={() => {
        onPrint(batchId);
      }}
    >
      In nhãn
    </Button>
    <Button asChild size="sm" variant="secondary">
      <a href={labelsPath(batchId)} download aria-label={`Tải PDF của đợt ${batchId}`}>
        Tải PDF
      </a>
    </Button>
    <Button asChild size="sm" variant="secondary">
      <a href={labelsPath(batchId)} target="_blank" rel="noreferrer" aria-label={`Xem PDF của đợt ${batchId}`}>
        Xem PDF
      </a>
    </Button>
    <Button asChild size="sm" variant="secondary">
      <a href={listPath(batchId)} download aria-label={`Tải danh sách của đợt ${batchId}`}>
        Tải danh sách (CSV)
      </a>
    </Button>
    <Button
      size="sm"
      variant="ghost"
      aria-label={`Nhãn gốc nhà vận chuyển cho đợt ${batchId}`}
      disabled={isBusy}
      onClick={() => {
        onCarrierLabels(batchId);
      }}
    >
      Nhãn gốc nhà vận chuyển
    </Button>
  </div>
);

/** What was printed lately, to open or download again. */
export const PrintBatches = ({ batches }: { readonly batches: readonly IBatch[] }) => {
  const { printPdf, showCarrierLabels, isBusy, problem } = useLabels(() => Promise.resolve());
  return (
    <FormPageSection title="Các đợt in gần đây">
      {problem ? <Alert>{problem}</Alert> : null}
      {batches.length === 0 ? (
        <p className="text-sm">Chưa có đợt in nào. Các đợt in phiếu giao hàng gần đây sẽ hiện tại đây.</p>
      ) : null}
      <ul className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
        {batches.map(({ id, size, labelCount, reprintCount, createdAt, createdBy }) => (
          <li key={id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <div>
              <p className="font-medium">
                Đợt #{id} · {labelCount} nhãn
              </p>
              <p className="text-muted dark:text-bodydark">
                {[
                  formatDateTime(createdAt),
                  LABEL_SIZES[size],
                  reprintCount > 0 && `${reprintCount} nhãn in lại`,
                  createdBy,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <BatchActions
              batchId={id}
              isBusy={isBusy}
              onPrint={printPdf}
              onCarrierLabels={(batchId) => void showCarrierLabels(() => carrierLabelsOf(batchId))}
            />
          </li>
        ))}
      </ul>
    </FormPageSection>
  );
};
