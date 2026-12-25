import { Button, formatDateTime, FormPageSection } from '@mu/ui';
import { Alert } from '../../../components/feedback/alert';
import { carrierLabelsOf, type LabelSize, labelsPath, listPath } from '../utils/delivery-writes';
import { useLabels } from '../hooks/use-labels';

export const LABEL_SIZES: Readonly<Record<LabelSize, string>> = {
  A6: 'A6 (105 × 148 mm)',
  '100x150': 'Nhiệt 100 × 150 mm',
  A4: 'A4 (4 nhãn mỗi trang)',
};

interface IBatch {
  readonly id: number;
  readonly size: LabelSize;
  readonly labelCount: number;
  readonly reprintCount: number;
  readonly createdAt: string;
  readonly createdBy: string | null;
}

/** What was printed lately, to open or download again. */
export const PrintBatches = ({ batches }: { readonly batches: readonly IBatch[] }) => {
  const { showCarrierLabels, isBusy, problem } = useLabels(() => Promise.resolve());
  return (
    <FormPageSection title="Các đợt in gần đây">
      {problem ? <Alert>{problem}</Alert> : null}
      {batches.length === 0 ? <p className="text-sm">Chưa có đợt in nào.</p> : null}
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
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm" variant="secondary">
                <a href={labelsPath(id)} target="_blank" rel="noreferrer" aria-label={`Mở PDF của đợt ${id}`}>
                  Mở PDF
                </a>
              </Button>
              <Button asChild size="sm" variant="secondary">
                <a href={listPath(id)} download aria-label={`Tải danh sách của đợt ${id}`}>
                  Danh sách CSV
                </a>
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Tem của hãng cho đợt ${id}`}
                disabled={isBusy}
                onClick={() => void showCarrierLabels(() => carrierLabelsOf(id))}
              >
                Tem của hãng
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </FormPageSection>
  );
};
