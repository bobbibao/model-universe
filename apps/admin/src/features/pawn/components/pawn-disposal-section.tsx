import { Button, formatDateTime, formatVnd, FormField, FormPageSection, Money, useToast } from '@mu/ui';
import { useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { ConfirmField, MoneyField, SelectField, TextAreaField, TextField } from '../../../components/forms/fields';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { problemMessage } from '../../../lib/api/api-problem';
import { isPicture, PICTURE_ACCEPT, uploadPrivatePicture } from '../../../lib/api/private-upload';
import { useWrite } from '../../../hooks/use-write';
import { DISPOSAL_ENTRY_LABELS, type Pawn } from '../utils/pawn';
import { executePawnDisposal, offerPawnDisposal, recordPawnDisposalPayment } from '../utils/pawn-writes';
import { REFERENCE_HINT, referenceError } from '../../orders/components/verified-money-form';

interface IPawnDisposalSectionProps {
  readonly value: Pawn;
  readonly canFinance: boolean;
  readonly onChanged: () => Promise<void> | void;
}

interface ICostDraft {
  readonly id: string;
  readonly description: string;
  readonly amountVnd: number | null;
  readonly evidenceId: number | null;
  readonly fileName: string;
}

const DEFAULT_AMENDMENT_TEXT =
  'Tiền hàng thực nhận không bao gồm vận chuyển và thuế. Các chi phí có chứng từ trong phụ lục cần khách đồng ý rõ ràng. Tiền bán trả chi phí trước, tiếp đến gốc rồi lãi theo hợp đồng gốc. Tiền dư thuộc về khách; phần thiếu vẫn là dư nợ. Hai bên ký phụ lục hiện tại trước khi thực hiện đối soát.';

export const PawnDisposalSection = ({ value, canFinance, onChanged }: IPawnDisposalSectionProps) => {
  const { notify } = useToast();
  const disposal = value.disposal;
  const statement = value.disposalStatement;

  const offerForm = useRef<HTMLFormElement>(null);
  const executeForm = useRef<HTMLFormElement>(null);
  const repayForm = useRef<HTMLFormElement>(null);
  const surplusForm = useRef<HTMLFormElement>(null);

  const [orderItemId, setOrderItemId] = useState('');
  const [costs, setCosts] = useState<readonly ICostDraft[]>([]);
  const [agreementText, setAgreementText] = useState(DEFAULT_AMENDMENT_TEXT);
  const [isUploadingCost, setIsUploadingCost] = useState(false);
  const [uploadProblem, setUploadProblem] = useState<string>();
  const [isOfferChecked, setIsOfferChecked] = useState(false);

  const [amendmentReference, setAmendmentReference] = useState('');
  const [isSignaturesVerified, setIsSignaturesVerified] = useState(false);
  const [isExecuteChecked, setIsExecuteChecked] = useState(false);

  const [repayAmountVnd, setRepayAmountVnd] = useState<number | null>(disposal?.remainingVnd ?? null);
  const [repayReference, setRepayReference] = useState('');
  const [repayDetails, setRepayDetails] = useState('');
  const [isRepayVerified, setIsRepayVerified] = useState(false);
  const [isRepayChecked, setIsRepayChecked] = useState(false);

  const signedAccount =
    statement?.payoutAccount ??
    disposal?.entries.findLast((entry) => entry.statement?.payoutAccount !== null)?.statement?.payoutAccount ??
    null;

  const [surplusAmountVnd, setSurplusAmountVnd] = useState<number | null>(disposal?.surplusVnd ?? null);
  const [surplusBank, setSurplusBank] = useState(signedAccount?.bankName ?? '');
  const [surplusNumber, setSurplusNumber] = useState(signedAccount?.accountNumber ?? '');
  const [surplusHolder, setSurplusHolder] = useState(signedAccount?.holderName ?? '');
  const [surplusReason, setSurplusReason] = useState('');
  const [isSurplusChecked, setIsSurplusChecked] = useState(false);

  const offerWrite = useWrite();
  const executeWrite = useWrite();
  const repayWrite = useWrite();
  const surplusWrite = useWrite();

  if (value.status !== 'disposed' || !disposal) return null;

  const uploadCostEvidence = async (costId: string, file: File | undefined): Promise<void> => {
    if (!file || isUploadingCost) return;
    if (!isPicture(file)) {
      setUploadProblem('Chỉ nhận ảnh JPG, PNG hoặc WebP cho chứng từ chi phí.');
      return;
    }
    setIsUploadingCost(true);
    setUploadProblem(undefined);
    try {
      const id = await uploadPrivatePicture(file, 'pawn_settlement');
      setCosts((rows) =>
        rows.map((row) => (row.id === costId ? { ...row, evidenceId: id, fileName: file.name } : row)),
      );
    } catch (error) {
      setUploadProblem(problemMessage(error));
    } finally {
      setIsUploadingCost(false);
    }
  };

  const canOffer = statement?.status !== 'accepted';
  const canRepay =
    canFinance &&
    !statement &&
    !disposal.reconciliationRequired &&
    disposal.entries.length > 0 &&
    disposal.remainingVnd > 0;
  const canRequestSurplus = canFinance && !statement && !disposal.reconciliationRequired && disposal.surplusVnd > 0;

  return (
    <FormPageSection
      title="Đối soát sau thanh lý"
      description="Tiền bán trả chi phí có chứng từ đã đồng ý, tiếp đến gốc rồi lãi. Phần dư trả khách; phần thiếu vẫn là dư nợ."
    >
      <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <dt className="text-muted dark:text-bodydark">Tiền bán đã đối soát</dt>
          <dd className="font-semibold">
            <Money amountVnd={disposal.proceedsVnd} size="sm" />
          </dd>
        </div>
        <div>
          <dt className="text-muted dark:text-bodydark">Chi phí có chứng từ</dt>
          <dd className="font-semibold">
            <Money amountVnd={disposal.costsVnd} size="sm" />
          </dd>
        </div>
        <div>
          <dt className="text-muted dark:text-bodydark">Gốc đã thu hồi</dt>
          <dd className="font-semibold">
            <Money amountVnd={disposal.principalAppliedVnd} size="sm" />
          </dd>
        </div>
        <div>
          <dt className="text-muted dark:text-bodydark">Lãi đã thu hồi</dt>
          <dd className="font-semibold">
            <Money amountVnd={disposal.interestAppliedVnd} size="sm" />
          </dd>
        </div>
        <div>
          <dt className="text-muted dark:text-bodydark">Dư nợ còn lại</dt>
          <dd className="font-semibold">
            <Money amountVnd={disposal.remainingVnd} size="sm" />
          </dd>
        </div>
        <div>
          <dt className="text-muted dark:text-bodydark">Tiền dư còn phải trả / Đã trả</dt>
          <dd className="font-semibold">
            <Money amountVnd={disposal.surplusVnd} size="sm" /> /{' '}
            <Money amountVnd={disposal.surplusPaidVnd} size="sm" />
          </dd>
        </div>
      </dl>

      {value.disposalSettledAt ? (
        <p className="text-sm text-muted dark:text-bodydark">
          Lãi dừng sau khi trả đủ vào {formatDateTime(value.disposalSettledAt)}.
        </p>
      ) : null}

      {disposal.reconciliationRequired ? (
        <Alert tone="warning">
          Khoản thu của đơn bán hoặc yêu cầu hỗ trợ đã thay đổi. Tạm dừng thao tác tiền cho đến khi phụ lục mới được ký
          và đối soát.
        </Alert>
      ) : null}

      {canOffer ? (
        <form
          ref={offerForm}
          noValidate
          className="flex flex-col gap-3 border-t border-ivory-line pt-4 dark:border-strokedark"
          onSubmit={(event) => {
            event.preventDefault();
            if (isUploadingCost || disposal.sales.length === 0) return;
            const pickedId = Number(orderItemId);
            const trimmedAgreement = agreementText.trim();
            const hasIncompleteCost = costs.some(
              (cost) =>
                !cost.description.trim() || cost.amountVnd === null || cost.amountVnd <= 0 || cost.evidenceId === null,
            );
            if (!pickedId || !trimmedAgreement || hasIncompleteCost) {
              setIsOfferChecked(true);
              focusFirstError(offerForm);
              return;
            }
            setIsOfferChecked(false);
            void offerWrite.write(async () => {
              await offerPawnDisposal(value.id, {
                expectedVersion: value.version,
                orderItemId: pickedId,
                costs: costs.map((cost) => ({
                  description: cost.description.trim(),
                  amountVnd: cost.amountVnd ?? 1,
                  evidenceId: cost.evidenceId ?? 1,
                })),
                agreementText: trimmedAgreement,
              });
              setCosts([]);
              notify({ tone: 'success', title: 'Đã lập phụ lục thanh lý.' });
              await onChanged();
            });
          }}
        >
          <h3 className="text-sm font-semibold">Lập phụ lục thanh lý</h3>
          {uploadProblem ? <Alert>{uploadProblem}</Alert> : null}
          {offerWrite.problem ? <Alert>{offerWrite.problem}</Alert> : null}
          {disposal.sales.length === 0 ? (
            <p className="text-sm text-muted dark:text-bodydark">
              Chưa có đơn bán nguồn đã giao, thu đủ tiền và giải quyết xong khiếu nại.
            </p>
          ) : (
            <SelectField
              label="Đơn bán nguồn đã xác nhận thu"
              isRequired
              placeholder="Chọn đơn bán nguồn"
              value={orderItemId}
              error={isOfferChecked && !orderItemId ? 'Hãy chọn đơn bán nguồn.' : undefined}
              options={disposal.sales.map((sale) => ({
                value: String(sale.orderItemId),
                label: `Đơn #${sale.orderId} · thực nhận ${formatVnd(sale.netProceedsVnd)}${sale.recorded ? ' · Điều chỉnh khoản thu' : ''}`,
              }))}
              onValueChange={setOrderItemId}
            />
          )}

          {costs.map((cost, index) => (
            <fieldset
              key={cost.id}
              className="flex flex-col gap-3 rounded-control border border-ivory-line p-3 dark:border-strokedark"
            >
              <legend className="px-1 text-xs font-semibold">Chi phí có chứng từ #{index + 1}</legend>
              <TextField
                label="Nội dung chi phí"
                isRequired
                maxLength={255}
                value={cost.description}
                error={isOfferChecked && !cost.description.trim() ? 'Hãy nhập nội dung chi phí.' : undefined}
                onValueChange={(description) => {
                  setCosts((rows) => rows.map((row) => (row.id === cost.id ? { ...row, description } : row)));
                }}
              />
              <MoneyField
                label="Chi phí thực tế (VND)"
                isRequired
                valueVnd={cost.amountVnd}
                error={
                  isOfferChecked && (cost.amountVnd === null || cost.amountVnd <= 0)
                    ? 'Hãy nhập số tiền chi phí.'
                    : undefined
                }
                onValueVndChange={(amountVnd) => {
                  setCosts((rows) => rows.map((row) => (row.id === cost.id ? { ...row, amountVnd } : row)));
                }}
              />
              <FormField
                label="Chứng từ chi phí gốc"
                isRequired
                hint={cost.fileName || 'Tải ảnh chứng từ chi phí (JPG, PNG, WebP).'}
                error={isOfferChecked && cost.evidenceId === null ? 'Hãy tải chứng từ chi phí.' : undefined}
              >
                {(attrs) => (
                  <input
                    {...attrs}
                    type="file"
                    accept={PICTURE_ACCEPT}
                    disabled={isUploadingCost || offerWrite.isBusy}
                    className="block w-full text-sm"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      void uploadCostEvidence(cost.id, file).finally(() => {
                        event.target.value = '';
                      });
                    }}
                  />
                )}
              </FormField>
              <div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setCosts((rows) => rows.filter((row) => row.id !== cost.id));
                  }}
                >
                  Bỏ chi phí này
                </Button>
              </div>
            </fieldset>
          ))}

          <div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={costs.length >= 12 || offerWrite.isBusy}
              onClick={() => {
                setCosts((rows) => [
                  ...rows,
                  { id: crypto.randomUUID(), description: '', amountVnd: null, evidenceId: null, fileName: '' },
                ]);
              }}
            >
              Thêm chi phí có chứng từ
            </Button>
          </div>

          <TextAreaField
            label="Nội dung phụ lục và điều khoản đối soát"
            isRequired
            rows={5}
            maxLength={5000}
            value={agreementText}
            error={isOfferChecked && !agreementText.trim() ? 'Hãy nhập nội dung phụ lục.' : undefined}
            onValueChange={setAgreementText}
          />

          <div>
            <Button
              type="submit"
              isLoading={offerWrite.isBusy || isUploadingCost}
              disabled={disposal.sales.length === 0}
            >
              Lập phụ lục thanh lý
            </Button>
          </div>
        </form>
      ) : null}

      {statement ? (
        <div className="flex flex-col gap-3 rounded-control border border-ivory-line p-4 dark:border-strokedark">
          <h3 className="text-sm font-semibold">
            {statement.status === 'accepted'
              ? 'Phụ lục đã ký, chờ kiểm tra và đối soát'
              : 'Phụ lục thanh lý đang đề xuất'}
          </h3>
          <p className="text-sm">
            Đơn #{statement.orderId} · tiền hàng thực nhận <Money amountVnd={statement.netProceedsVnd} size="sm" /> ·
            tính tại {formatDateTime(statement.asOf)}
          </p>
          <p className="text-sm whitespace-pre-line">{statement.agreementText}</p>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted dark:text-bodydark">Gốc phân bổ</dt>
              <dd>
                <Money amountVnd={statement.principalAppliedVnd} size="sm" />
              </dd>
            </div>
            <div>
              <dt className="text-muted dark:text-bodydark">Lãi phân bổ</dt>
              <dd>
                <Money amountVnd={statement.interestAppliedVnd} size="sm" />
              </dd>
            </div>
            <div>
              <dt className="text-muted dark:text-bodydark">Dư nợ sau phụ lục</dt>
              <dd>
                <Money amountVnd={statement.remainingVnd} size="sm" />
              </dd>
            </div>
            <div>
              <dt className="text-muted dark:text-bodydark">Tiền dư trả khách</dt>
              <dd>
                <Money amountVnd={statement.surplusVnd} size="sm" />
              </dd>
            </div>
          </dl>
          {statement.payoutAccount ? (
            <p className="text-sm text-muted dark:text-bodydark">
              Tài khoản nhận tiền dư: {statement.payoutAccount.bankName} · {statement.payoutAccount.accountNumber} ·{' '}
              {statement.payoutAccount.holderName}
            </p>
          ) : null}
          {statement.signatureEvidenceIds.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {statement.signatureEvidenceIds.map((id) => (
                <a
                  key={id}
                  href={`/api/v1/files/${id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm font-medium underline"
                >
                  Bản chụp phụ lục đã ký #{id}
                </a>
              ))}
            </div>
          ) : null}

          {statement.status === 'accepted' ? (
            <form
              ref={executeForm}
              noValidate
              className="flex flex-col gap-3 border-t border-ivory-line pt-3 dark:border-strokedark"
              onSubmit={(event) => {
                event.preventDefault();
                const ref = amendmentReference.trim();
                if (!ref || !isSignaturesVerified) {
                  setIsExecuteChecked(true);
                  focusFirstError(executeForm);
                  return;
                }
                setIsExecuteChecked(false);
                void executeWrite.write(async () => {
                  await executePawnDisposal(value.id, {
                    expectedVersion: value.version,
                    amendmentReference: ref,
                    bilateralSignatureVerified: true,
                  });
                  setAmendmentReference('');
                  setIsSignaturesVerified(false);
                  notify({ tone: 'success', title: 'Đã kiểm tra chữ ký và đối soát tiền bán.' });
                  await onChanged();
                });
              }}
            >
              {executeWrite.problem ? <Alert>{executeWrite.problem}</Alert> : null}
              <TextField
                label="Mã phụ lục đã ký thực tế"
                isRequired
                maxLength={255}
                value={amendmentReference}
                error={isExecuteChecked && !amendmentReference.trim() ? 'Hãy nhập mã phụ lục đã ký.' : undefined}
                onValueChange={setAmendmentReference}
              />
              <ConfirmField
                label="Tôi đã kiểm tra chữ ký hai bên trên đúng phụ lục hiện tại và các chứng từ gốc."
                isChecked={isSignaturesVerified}
                hasError={isExecuteChecked && !isSignaturesVerified}
                onChange={setIsSignaturesVerified}
              />
              <div>
                <Button type="submit" isLoading={executeWrite.isBusy}>
                  Kiểm tra chữ ký và đối soát tiền bán
                </Button>
              </div>
            </form>
          ) : null}
        </div>
      ) : null}

      {canRepay ? (
        <form
          ref={repayForm}
          noValidate
          className="flex flex-col gap-3 border-t border-ivory-line pt-4 dark:border-strokedark"
          onSubmit={(event) => {
            event.preventDefault();
            const ref = repayReference.trim();
            const note = repayDetails.trim();
            if (
              repayAmountVnd === null ||
              repayAmountVnd <= 0 ||
              referenceError(repayReference) ||
              !note ||
              !isRepayVerified
            ) {
              setIsRepayChecked(true);
              focusFirstError(repayForm);
              return;
            }
            setIsRepayChecked(false);
            const body = {
              kind: 'repayment' as const,
              expectedVersion: value.version,
              amountVnd: repayAmountVnd,
              externalReference: ref,
              details: note,
              moneyVerified: true as const,
            };
            void repayWrite.write(async () => {
              await recordPawnDisposalPayment(value.id, body, repayWrite.headersFor(body));
              setRepayReference('');
              setRepayDetails('');
              setIsRepayVerified(false);
              notify({ tone: 'success', title: 'Đã ghi nhận trả dư nợ thanh lý.' });
              await onChanged();
            });
          }}
        >
          <h3 className="text-sm font-semibold">Xác nhận trả dư nợ thanh lý</h3>
          {repayWrite.problem ? <Alert>{repayWrite.problem}</Alert> : null}
          <MoneyField
            label="Số tiền khách trả dư nợ (VND)"
            isRequired
            valueVnd={repayAmountVnd}
            error={
              isRepayChecked && (repayAmountVnd === null || repayAmountVnd <= 0)
                ? 'Hãy nhập số tiền thực nhận.'
                : undefined
            }
            onValueVndChange={setRepayAmountVnd}
          />
          <TextField
            label="Mã giao dịch ngân hàng trả dư nợ"
            isRequired
            value={repayReference}
            hint={REFERENCE_HINT}
            error={isRepayChecked ? referenceError(repayReference) : undefined}
            onValueChange={setRepayReference}
          />
          <TextAreaField
            label="Chi tiết kiểm tra giao dịch trả dư nợ"
            isRequired
            maxLength={1500}
            value={repayDetails}
            error={isRepayChecked && !repayDetails.trim() ? 'Hãy ghi nhận thông tin đối chiếu.' : undefined}
            onValueChange={setRepayDetails}
          />
          <ConfirmField
            label="Tôi đã kiểm tra giao dịch ngân hàng trả dư nợ này hoàn tất."
            isChecked={isRepayVerified}
            hasError={isRepayChecked && !isRepayVerified}
            onChange={setIsRepayVerified}
          />
          <div>
            <Button type="submit" isLoading={repayWrite.isBusy}>
              Xác nhận trả dư nợ thanh lý
            </Button>
          </div>
        </form>
      ) : null}

      {canRequestSurplus ? (
        <form
          ref={surplusForm}
          noValidate
          className="flex flex-col gap-3 border-t border-ivory-line pt-4 dark:border-strokedark"
          onSubmit={(event) => {
            event.preventDefault();
            const bank = surplusBank.trim();
            const number = surplusNumber.trim();
            const holder = surplusHolder.trim();
            const reason = surplusReason.trim();
            if (surplusAmountVnd === null || surplusAmountVnd <= 0 || !bank || !number || !holder || !reason) {
              setIsSurplusChecked(true);
              focusFirstError(surplusForm);
              return;
            }
            setIsSurplusChecked(false);
            const body = {
              kind: 'surplus' as const,
              amountVnd: surplusAmountVnd,
              reason,
              account: { bank, number, holder },
            };
            void surplusWrite.write(async () => {
              await recordPawnDisposalPayment(value.id, body, surplusWrite.headersFor(body));
              setSurplusReason('');
              notify({ tone: 'success', title: 'Đã lập yêu cầu trả tiền dư thanh lý.' });
              await onChanged();
            });
          }}
        >
          <h3 className="text-sm font-semibold">Lập yêu cầu trả tiền dư thanh lý</h3>
          <p className="text-sm text-muted dark:text-bodydark">
            Tiền dư còn phải trả: <Money amountVnd={disposal.surplusVnd} size="sm" />. Dùng đúng tài khoản khách đã ký
            trong phụ lục.
          </p>
          {surplusWrite.problem ? <Alert>{surplusWrite.problem}</Alert> : null}
          <MoneyField
            label="Số tiền dư hoàn trả (VND)"
            isRequired
            valueVnd={surplusAmountVnd}
            error={
              isSurplusChecked && (surplusAmountVnd === null || surplusAmountVnd <= 0)
                ? 'Hãy nhập số tiền dư hoàn trả.'
                : undefined
            }
            onValueVndChange={setSurplusAmountVnd}
          />
          <TextField
            label="Ngân hàng nhận tiền dư"
            isRequired
            maxLength={255}
            value={surplusBank}
            error={isSurplusChecked && !surplusBank.trim() ? 'Hãy nhập tên ngân hàng.' : undefined}
            onValueChange={setSurplusBank}
          />
          <TextField
            label="Số tài khoản nhận tiền dư"
            isRequired
            maxLength={128}
            value={surplusNumber}
            error={isSurplusChecked && !surplusNumber.trim() ? 'Hãy nhập số tài khoản.' : undefined}
            onValueChange={setSurplusNumber}
          />
          <TextField
            label="Chủ tài khoản nhận tiền dư"
            isRequired
            maxLength={255}
            value={surplusHolder}
            error={isSurplusChecked && !surplusHolder.trim() ? 'Hãy nhập tên chủ tài khoản.' : undefined}
            onValueChange={setSurplusHolder}
          />
          <TextAreaField
            label="Lý do và căn cứ trả tiền dư"
            isRequired
            maxLength={1000}
            value={surplusReason}
            error={isSurplusChecked && !surplusReason.trim() ? 'Hãy nhập lý do trả tiền dư.' : undefined}
            onValueChange={setSurplusReason}
          />
          <div>
            <Button type="submit" isLoading={surplusWrite.isBusy}>
              Lập yêu cầu trả tiền dư
            </Button>
          </div>
        </form>
      ) : null}

      {!canFinance &&
      !statement &&
      !disposal.reconciliationRequired &&
      (disposal.remainingVnd > 0 || disposal.surplusVnd > 0) ? (
        <Alert tone="info">Ghi nhận thu dư nợ hoặc trả tiền dư thanh lý cần quyền tài chính.</Alert>
      ) : null}

      {disposal.entries.length > 0 ? (
        <div className="flex flex-col gap-2 border-t border-ivory-line pt-4 dark:border-strokedark">
          <h3 className="text-sm font-semibold">Sổ đối soát đã lưu</h3>
          <ol className="flex flex-col gap-2 text-sm">
            {disposal.entries.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-baseline justify-between gap-2 border-b border-ivory-line pb-2 last:border-0 dark:border-strokedark"
              >
                <div>
                  <span className="font-medium">{DISPOSAL_ENTRY_LABELS[entry.kind]}</span> ·{' '}
                  <Money amountVnd={entry.amountVnd} size="sm" />
                  {entry.externalReference ? (
                    <span className="block text-xs text-muted dark:text-bodydark">{entry.externalReference}</span>
                  ) : null}
                </div>
                <span className="text-xs text-muted dark:text-bodydark">{formatDateTime(entry.createdAt)}</span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </FormPageSection>
  );
};
