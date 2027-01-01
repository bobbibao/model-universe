import { Button, Checkbox, FormPageSection, useToast } from '@mu/ui';
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { ConfirmField, TextAreaField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import type { ProductRow } from '../../products/utils/product';
import { ProductPicker } from '../../products/components/product-picker';
import {
  type Buyback,
  LISTING_CHECK_LABELS,
  LISTING_CHECKS,
  type ListingCheck,
  REVIEW_VOID_LABELS,
  SYSTEM_QC_CHECKS,
} from '../utils/buyback';
import { publishBuybackListing, reviewBuybackListing, takeBuybackIntoStock } from '../utils/buyback-writes';

interface IBuybackListingSectionProps {
  readonly value: Buyback;
  readonly onChanged: () => Promise<void> | void;
}

const initialChecks = (value: Buyback): Readonly<Record<ListingCheck, boolean>> =>
  Object.fromEntries(LISTING_CHECKS.map((check) => [check, value.review?.checks[check] ?? false]));

export const BuybackListingSection = ({ value, onChanged }: IBuybackListingSectionProps) => {
  const { notify } = useToast();
  const qcForm = useRef<HTMLFormElement>(null);
  const intakeForm = useRef<HTMLFormElement>(null);
  const [pickedProduct, setPickedProduct] = useState<ProductRow | null>(null);
  const [checks, setChecks] = useState<Readonly<Record<ListingCheck, boolean>>>(() => initialChecks(value));
  const [qcNotes, setQcNotes] = useState('');
  const [intakeNotes, setIntakeNotes] = useState('');
  const [isActualPhotosVerified, setIsActualPhotosVerified] = useState(false);
  const [hasMissingQc, setHasMissingQc] = useState(false);
  const [hasMissingIntake, setHasMissingIntake] = useState(false);
  const qcWrite = useWrite();
  const intakeWrite = useWrite();
  const publishWrite = useWrite();

  if (value.status !== 'completed') return null;

  const { review, listing } = value;
  const isPassed = review?.result === 'passed' && review.invalidatedAt === null;
  const productId = listing?.id ?? pickedProduct?.id ?? review?.productId ?? null;
  const isPublished = listing !== null && !listing.isArchived;

  return (
    <FormPageSection title="Kiểm duyệt trước đăng bán, nhập kho & đăng bán">
      {review ? (
        <Alert tone={isPassed ? 'info' : 'warning'}>
          <p className="font-medium">
            {review.invalidatedAt
              ? (REVIEW_VOID_LABELS[review.invalidatedReason ?? 'superseded'] ??
                'Lần kiểm duyệt trước không còn hiệu lực.')
              : review.result === 'passed'
                ? 'Kiểm duyệt đạt: có thể nhập kho thành tin nháp.'
                : 'Kiểm duyệt chưa đạt.'}
          </p>
          {review.failed.length > 0 ? (
            <p className="mt-1">
              Chưa đạt: {review.failed.map((code) => LISTING_CHECK_LABELS[code as ListingCheck] ?? code).join(' · ')}
            </p>
          ) : null}
          {review.notes ? <p className="mt-1 whitespace-pre-line">{review.notes}</p> : null}
        </Alert>
      ) : null}

      {listing ? (
        <p className="text-sm">
          Sản phẩm đã nhập kho:{' '}
          <Link to={`/products/${listing.id}`} className="font-medium underline">
            {listing.sku} (#{listing.id})
          </Link>{' '}
          · Tồn {listing.stock} · {listing.isArchived ? 'Đang ẩn (tin nháp)' : 'Đã đăng bán'}
        </p>
      ) : null}

      {!isPublished ? (
        <form
          ref={qcForm}
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const trimmed = qcNotes.trim();
            if (productId === null || !trimmed) {
              setHasMissingQc(true);
              focusFirstError(qcForm);
              return;
            }
            setHasMissingQc(false);
            void qcWrite
              .write(async () => {
                await reviewBuybackListing(value.id, {
                  expectedVersion: value.version,
                  productId,
                  details: trimmed,
                  checks: { ...checks },
                });
              })
              .then(({ isDone }) => {
                if (isDone) {
                  setQcNotes('');
                  notify({ tone: 'success', title: 'Đã lưu kết quả kiểm duyệt.' });
                  void onChanged();
                }
              });
          }}
        >
          {qcWrite.problem ? <Alert>{qcWrite.problem}</Alert> : null}
          {!listing ? (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-muted dark:text-bodydark">
                Chọn sản phẩm đích trong kho hoặc{' '}
                <Link to="/products/create" className="font-medium underline">
                  tạo sản phẩm nháp mới
                </Link>
                .
              </p>
              <ProductPicker label="Sản phẩm để kiểm duyệt" onPick={setPickedProduct} />
              {pickedProduct ? (
                <p className="text-sm font-medium">
                  Đang chọn: {pickedProduct.name} ({pickedProduct.sku})
                </p>
              ) : productId !== null ? (
                <p className="text-sm text-muted dark:text-bodydark">
                  Đang dùng sản phẩm #{productId} từ lần kiểm duyệt trước.
                </p>
              ) : null}
            </div>
          ) : null}

          <ul className="flex flex-col gap-2">
            {LISTING_CHECKS.map((check, index) => {
              const isSystem = SYSTEM_QC_CHECKS.has(check);
              return (
                <li key={check}>
                  <Checkbox
                    label={
                      <span>
                        <strong>Mục {index + 1}:</strong> {LISTING_CHECK_LABELS[check]}
                        {isSystem ? ' (hệ thống tự kiểm)' : ''}
                      </span>
                    }
                    checked={isSystem ? (review?.checks[check] ?? false) : checks[check]}
                    disabled={isSystem}
                    onCheckedChange={(checked) => {
                      if (isSystem) return;
                      setChecks((current) => ({ ...current, [check]: checked === true }));
                    }}
                  />
                </li>
              );
            })}
          </ul>

          <TextAreaField
            label="Ghi chú, bằng chứng và ngoại lệ kiểm duyệt"
            isRequired
            maxLength={1500}
            value={qcNotes}
            error={hasMissingQc && !qcNotes.trim() ? 'Hãy nhập ghi chú kiểm duyệt.' : undefined}
            onValueChange={setQcNotes}
          />
          {hasMissingQc && productId === null ? (
            <Alert>Hãy chọn sản phẩm trước khi lưu kết quả kiểm duyệt.</Alert>
          ) : null}

          <div>
            <Button type="submit" isLoading={qcWrite.isBusy} disabled={productId === null}>
              Lưu kết quả kiểm duyệt
            </Button>
          </div>
        </form>
      ) : null}

      {!listing && review && isPassed ? (
        <form
          ref={intakeForm}
          noValidate
          className="flex flex-col gap-3 border-t border-ivory-line pt-4 dark:border-strokedark"
          onSubmit={(event) => {
            event.preventDefault();
            const trimmed = intakeNotes.trim();
            if (!trimmed || !isActualPhotosVerified) {
              setHasMissingIntake(true);
              focusFirstError(intakeForm);
              return;
            }
            setHasMissingIntake(false);
            void intakeWrite
              .write(async () => {
                await takeBuybackIntoStock(value.id, {
                  expectedVersion: value.version,
                  productId: review.productId,
                  details: trimmed,
                  actualPhotosVerified: true,
                });
              })
              .then(({ isDone }) => {
                if (isDone) {
                  setIntakeNotes('');
                  setIsActualPhotosVerified(false);
                  notify({ tone: 'success', title: 'Đã nhập kho thành tin nháp.' });
                  void onChanged();
                }
              });
          }}
        >
          <h3 className="text-sm font-semibold">Nhập kho (tin nháp)</h3>
          <p className="text-sm text-muted dark:text-bodydark">
            Chiếc này vào kho với số lượng 1, giá vốn bằng giá thu đã chi, tin đăng vẫn ẩn cho đến khi đăng bán.
          </p>
          {intakeWrite.problem ? <Alert>{intakeWrite.problem}</Alert> : null}
          <TextAreaField
            label="Ghi chú nhập kho"
            isRequired
            maxLength={1500}
            value={intakeNotes}
            error={hasMissingIntake && !intakeNotes.trim() ? 'Hãy nhập ghi chú nhập kho.' : undefined}
            onValueChange={setIntakeNotes}
          />
          <ConfirmField
            label="Tôi xác nhận sản phẩm đã gắn ảnh thật của đúng chiếc mô hình này."
            isChecked={isActualPhotosVerified}
            hasError={hasMissingIntake && !isActualPhotosVerified}
            onChange={setIsActualPhotosVerified}
          />
          <div>
            <Button type="submit" isLoading={intakeWrite.isBusy}>
              Nhập kho (tin nháp)
            </Button>
          </div>
        </form>
      ) : null}

      {listing?.isArchived ? (
        <div className="flex flex-col gap-3 border-t border-ivory-line pt-4 dark:border-strokedark">
          <h3 className="text-sm font-semibold">Đăng bán</h3>
          <p className="text-sm text-muted dark:text-bodydark">
            Kiểm cuối: kiểm duyệt còn hiệu lực, giá S đã duyệt, đúng 1 chiếc trong kho và ít nhất 3 ảnh thật.
          </p>
          {publishWrite.problem ? <Alert>{publishWrite.problem}</Alert> : null}
          <div>
            <Button
              type="button"
              isLoading={publishWrite.isBusy}
              disabled={!isPassed}
              onClick={() => {
                void publishWrite
                  .write(async () => {
                    await publishBuybackListing(value.id, value.version);
                  })
                  .then(({ isDone }) => {
                    if (isDone) {
                      notify({ tone: 'success', title: 'Đã đăng bán trên cửa hàng.' });
                      void onChanged();
                    }
                  });
              }}
            >
              Đăng bán
            </Button>
          </div>
        </div>
      ) : null}

      {isPublished ? <Alert tone="info">Đã đăng bán trên cửa hàng.</Alert> : null}
    </FormPageSection>
  );
};
