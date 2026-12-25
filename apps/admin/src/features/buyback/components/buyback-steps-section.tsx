import { Button, Checkbox, FormField, FormPageSection, Input, Money, Select, useToast } from '@mu/ui';
import { type ReactNode, useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { ConfirmField, MoneyField, TextAreaField, TextField } from '../../../components/forms/fields';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { useRescueFocus } from '../../../lib/focus/focus-management';
import { problemMessage } from '../../../lib/api/api-problem';
import { EVIDENCE_ACCEPT, isEvidenceFile, uploadPrivateEvidence } from '../../../lib/api/private-upload';
import { useWrite } from '../../../hooks/use-write';
import {
  type Buyback,
  type BuybackIssue,
  isConditionCasePending,
  ISSUE_TYPE_LABELS,
  ISSUE_TYPES,
} from '../utils/buyback';
import { actOnBuyback, settleBuyback } from '../utils/buyback-writes';
import { REFERENCE_HINT, referenceError } from '../../orders/components/verified-money-form';

interface IBuybackStepsSectionProps {
  readonly value: Buyback;
  readonly onChanged: () => Promise<void> | void;
}

interface IStepFormProps extends IBuybackStepsSectionProps {
  readonly onDone: (message: string) => Promise<void>;
}

const Fold = ({
  isFolded,
  label,
  children,
}: {
  readonly isFolded: boolean;
  readonly label: string;
  readonly children: ReactNode;
}) =>
  isFolded ? (
    <details className="rounded-control border border-ivory-line p-3 dark:border-strokedark">
      <summary className="inline-flex min-h-11 w-full cursor-pointer items-center text-sm font-medium">{label}</summary>
      <div className="mt-3">{children}</div>
    </details>
  ) : (
    <>{children}</>
  );

const RequestEvidenceForm = ({ value, onDone }: IStepFormProps) => {
  const form = useRef<HTMLFormElement>(null);
  const [details, setDetails] = useState('');
  const [hasMissing, setHasMissing] = useState(false);
  const { write, isBusy, problem } = useWrite();

  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const trimmed = details.trim();
        if (!trimmed) {
          setHasMissing(true);
          focusFirstError(form);
          return;
        }
        setHasMissing(false);
        void write(async () => {
          await actOnBuyback(value.id, {
            action: 'request_evidence',
            expectedVersion: value.version,
            details: trimmed,
          });
        }).then(({ isDone }) => {
          if (isDone) {
            setDetails('');
            void onDone('Đã gửi yêu cầu bổ sung ảnh/video.');
          }
        });
      }}
    >
      <h3 className="text-sm font-semibold">Yêu cầu khách bổ sung ảnh/video</h3>
      {problem ? <Alert>{problem}</Alert> : null}
      <TextAreaField
        label="Nội dung cần khách gửi thêm"
        isRequired
        maxLength={1500}
        value={details}
        error={hasMissing ? 'Hãy ghi rõ ảnh hoặc video cần khách bổ sung.' : undefined}
        onValueChange={setDetails}
      />
      <Button type="submit" variant="secondary" isLoading={isBusy}>
        Gửi yêu cầu bổ sung
      </Button>
    </form>
  );
};

const PreliminaryOfferForm = ({ value, onDone }: IStepFormProps) => {
  const form = useRef<HTMLFormElement>(null);
  const [amountVnd, setAmountVnd] = useState<number | null>(null);
  const [details, setDetails] = useState('');
  const [hasMissing, setHasMissing] = useState(false);
  const { write, isBusy, problem } = useWrite();
  const isCasePending = isConditionCasePending(value);

  return (
    <Fold isFolded={value.status === 'quoted'} label="Sửa giá sơ bộ">
      <form
        ref={form}
        noValidate
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const trimmed = details.trim();
          if (!trimmed) {
            setHasMissing(true);
            focusFirstError(form);
            return;
          }
          setHasMissing(false);
          void write(async () => {
            await actOnBuyback(value.id, {
              action: 'preliminary_offer',
              expectedVersion: value.version,
              details: trimmed,
              ...(amountVnd !== null && amountVnd > 0 ? { amountVnd } : {}),
            });
          }).then(({ isDone }) => {
            if (isDone) {
              setDetails('');
              setAmountVnd(null);
              void onDone('Đã gửi báo giá sơ bộ cho khách.');
            }
          });
        }}
      >
        <h3 className="text-sm font-semibold">Gửi giá sơ bộ</h3>
        {problem ? <Alert>{problem}</Alert> : null}
        {isCasePending ? (
          <Alert tone="warning">
            Yêu cầu này có tổ hợp tình trạng chưa duyệt. Hãy duyệt tổ hợp và giá S trước khi báo giá.
          </Alert>
        ) : null}
        <MoneyField
          label="Giá thủ công (để trống để dùng công thức máy chủ)"
          hint="Để trống để máy chủ áp dụng công thức khi giá S đã duyệt và không có lỗi."
          valueVnd={amountVnd}
          onValueVndChange={setAmountVnd}
          isDisabled={isCasePending}
        />
        <TextAreaField
          label="Chi tiết báo giá sơ bộ"
          isRequired
          maxLength={1500}
          value={details}
          error={hasMissing ? 'Hãy nhập ghi chú cho báo giá sơ bộ.' : undefined}
          onValueChange={setDetails}
        />
        <Button type="submit" isLoading={isBusy} disabled={isCasePending}>
          Gửi giá sơ bộ
        </Button>
      </form>
    </Fold>
  );
};

const ReceiveUnitForm = ({ value, onDone }: IStepFormProps) => {
  const form = useRef<HTMLFormElement>(null);
  const [details, setDetails] = useState('');
  const [isVerified, setIsVerified] = useState(false);
  const [isChecked, setIsChecked] = useState(false);
  const { write, isBusy, problem } = useWrite();

  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const trimmed = details.trim();
        if (!trimmed || !isVerified) {
          setIsChecked(true);
          focusFirstError(form);
          return;
        }
        setIsChecked(false);
        void write(async () => {
          await actOnBuyback(value.id, {
            action: 'received',
            expectedVersion: value.version,
            details: trimmed,
            handoverVerified: true,
          });
        }).then(({ isDone }) => {
          if (isDone) {
            setDetails('');
            setIsVerified(false);
            void onDone('Đã xác nhận nhận mô hình.');
          }
        });
      }}
    >
      <h3 className="text-sm font-semibold">Xác nhận đã nhận mô hình</h3>
      {problem ? <Alert>{problem}</Alert> : null}
      <TextAreaField
        label="Ghi chú tình trạng kiện khi nhận"
        isRequired
        maxLength={1500}
        value={details}
        error={isChecked && !details.trim() ? 'Hãy ghi nhận tình trạng kiện hàng khi nhận.' : undefined}
        onValueChange={setDetails}
      />
      <ConfirmField
        label="Tôi xác nhận đã nhận đúng mô hình vật lý, không chỉ dựa vào mã vận đơn."
        isChecked={isVerified}
        hasError={isChecked && !isVerified}
        onChange={setIsVerified}
      />
      <Button type="submit" isLoading={isBusy}>
        Xác nhận đã nhận hàng
      </Button>
    </form>
  );
};

const FinalOfferForm = ({ value, onDone }: IStepFormProps) => {
  const form = useRef<HTMLFormElement>(null);
  const [inspected, setInspected] = useState<readonly BuybackIssue[]>(
    () => value.inspectedIssues ?? value.declaredIssues,
  );
  const [inspectionIds, setInspectionIds] = useState<readonly number[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProblem, setUploadProblem] = useState<string>();
  const [isConditionConfirmed, setIsConditionConfirmed] = useState(false);
  const [hasSeriousDamage, setHasSeriousDamage] = useState(false);
  const [amountVnd, setAmountVnd] = useState<number | null>(null);
  const [details, setDetails] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const { write, isBusy, problem } = useWrite();

  const hasConditionCase = value.conditionCase !== null;
  const totalMediaCount = inspectionIds.length + value.inspectionEvidence.length;

  const uploadFiles = async (files: FileList | null): Promise<void> => {
    const picked = Array.from(files ?? []).slice(0, 12);
    if (picked.length === 0) return;
    if (picked.some((file) => !isEvidenceFile(file))) {
      setUploadProblem('Chỉ nhận ảnh JPG, PNG, WebP hoặc video MP4, WebM, MOV.');
      return;
    }
    setIsUploading(true);
    setUploadProblem(undefined);
    try {
      const uploaded: number[] = [];
      for (const file of picked) {
        uploaded.push(await uploadPrivateEvidence(file, 'buyback_inspection'));
      }
      setInspectionIds((current) => [...current, ...uploaded]);
    } catch (error) {
      setUploadProblem(problemMessage(error));
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <Fold isFolded={value.status === 'awaiting_acceptance'} label="Sửa giá chốt">
      <form
        ref={form}
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const trimmed = details.trim();
          if (!trimmed || (hasConditionCase && !isConditionConfirmed)) {
            setIsChecked(true);
            focusFirstError(form);
            return;
          }
          setIsChecked(false);
          void write(async () => {
            await actOnBuyback(value.id, {
              action: 'final_offer',
              expectedVersion: value.version,
              details: trimmed,
              inspectedIssues: hasConditionCase ? [] : [...inspected],
              conditionMatchesApproved: hasConditionCase && isConditionConfirmed,
              inspectionEvidenceIds: [...inspectionIds],
              seriousDamage: hasSeriousDamage,
              ...(amountVnd !== null && amountVnd > 0 ? { amountVnd } : {}),
            });
          }).then(({ isDone }) => {
            if (isDone) {
              setDetails('');
              setAmountVnd(null);
              setInspectionIds([]);
              void onDone('Đã gửi giá chốt sau kiểm hàng.');
            }
          });
        }}
      >
        <h3 className="text-sm font-semibold">Gửi giá chốt sau kiểm hàng</h3>
        {uploadProblem ? <Alert>{uploadProblem}</Alert> : null}
        {problem ? <Alert>{problem}</Alert> : null}

        <FormField
          label="Video mở kiện và ảnh kiểm hàng"
          hint={`Đã có ${totalMediaCount} tệp kiểm hàng (bắt buộc trước khi gửi giá chốt).`}
        >
          {(attrs) => (
            <input
              {...attrs}
              type="file"
              multiple
              accept={EVIDENCE_ACCEPT}
              disabled={isUploading || isBusy}
              className="block min-h-11 w-full min-w-0 text-sm file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-control file:border file:border-solid file:border-line-strong file:bg-fill file:px-4 file:font-medium dark:file:border-strokedark dark:file:bg-boxdark-2 dark:file:text-bodydark1"
              onChange={(event) => {
                void uploadFiles(event.target.files).finally(() => {
                  event.target.value = '';
                });
              }}
            />
          )}
        </FormField>

        {hasConditionCase ? (
          <ConfirmField
            label="Hàng kiểm thực tế khớp tổ hợp tình trạng đã duyệt. Nếu khác, hãy duyệt lại tổ hợp trước khi báo giá."
            isChecked={isConditionConfirmed}
            hasError={isChecked && !isConditionConfirmed}
            onChange={setIsConditionConfirmed}
          />
        ) : (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Lỗi thực tế khi kiểm tra</span>
            {inspected.map((issue, index) => (
              <div
                key={`${issue.type}-${index}`}
                className="flex flex-col gap-2 rounded-control border border-ivory-line p-2.5 dark:border-strokedark"
              >
                <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_5rem]">
                  <Select
                    aria-label={`Loại lỗi ${index + 1}`}
                    value={issue.type}
                    options={ISSUE_TYPES.map((type) => ({ value: type, label: ISSUE_TYPE_LABELS[type] }))}
                    onValueChange={(next) => {
                      const picked = ISSUE_TYPES.find((type) => type === next);
                      if (!picked) return;
                      setInspected((rows) => rows.map((row, at) => (at === index ? { ...row, type: picked } : row)));
                    }}
                  />
                  <Input
                    aria-label={`Số lượng lỗi ${index + 1}`}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={50}
                    value={String(issue.quantity)}
                    onChange={(event) => {
                      const qty = Math.max(1, Math.min(50, Math.trunc(Number(event.target.value)) || 1));
                      setInspected((rows) => rows.map((row, at) => (at === index ? { ...row, quantity: qty } : row)));
                    }}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    aria-label={`Mô tả lỗi ${index + 1}`}
                    className="min-w-0 flex-1"
                    maxLength={500}
                    placeholder="Vị trí / mô tả lỗi"
                    value={issue.description}
                    onChange={(event) => {
                      const description = event.target.value;
                      setInspected((rows) => rows.map((row, at) => (at === index ? { ...row, description } : row)));
                    }}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setInspected((rows) => rows.filter((_, at) => at !== index));
                    }}
                  >
                    Bỏ
                  </Button>
                </div>
              </div>
            ))}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setInspected((rows) => [...rows, { type: 'broken_part', quantity: 1, description: '' }]);
              }}
            >
              Thêm lỗi kiểm tra
            </Button>
          </div>
        )}

        <Checkbox
          label="Hư hỏng nghiêm trọng (định giá thủ công)"
          checked={hasSeriousDamage}
          onCheckedChange={(checked) => {
            setHasSeriousDamage(checked === true);
          }}
        />

        <MoneyField
          label="Giá chốt thủ công (để trống để dùng công thức máy chủ)"
          valueVnd={amountVnd}
          onValueVndChange={setAmountVnd}
        />

        <TextAreaField
          label="Ghi chú kiểm hàng và lý do giá chốt"
          isRequired
          maxLength={1500}
          value={details}
          error={isChecked && !details.trim() ? 'Hãy ghi chi tiết kết quả kiểm hàng.' : undefined}
          onValueChange={setDetails}
        />

        <Button type="submit" isLoading={isBusy || isUploading}>
          Gửi giá chốt
        </Button>
      </form>
    </Fold>
  );
};

const TradeRefundApprovalBox = ({ value, onDone }: IStepFormProps) => {
  const { write, isBusy, problem } = useWrite();
  const quote = value.tradeQuote;
  if (
    value.status !== 'awaiting_acceptance' ||
    quote?.status !== 'ready' ||
    quote.differenceVnd === null ||
    quote.differenceVnd >= 0 ||
    quote.refundApprovedByUserId !== null
  ) {
    return null;
  }

  return (
    <div className="flex flex-col gap-3 rounded-control border border-warning/40 bg-warning/10 p-3">
      <p className="text-sm font-medium">
        Đổi hàng có khoản shop trả lại khách <Money amountVnd={Math.abs(quote.differenceVnd)} size="sm" />. Cần Admin
        duyệt trước khi khách chấp nhận.
      </p>
      {problem ? <Alert>{problem}</Alert> : null}
      <Button
        type="button"
        isLoading={isBusy}
        onClick={() => {
          void write(async () => {
            await actOnBuyback(value.id, { action: 'approve_trade_refund', expectedVersion: value.version });
          }).then(({ isDone }) => {
            if (isDone) void onDone('Đã duyệt khoản shop trả lại.');
          });
        }}
      >
        Duyệt khoản shop trả lại
      </Button>
    </div>
  );
};

const defaultSettlementAmount = (value: Buyback): number | null => {
  if (value.tradeQuote && value.tradeQuote.differenceVnd !== null) {
    return Math.abs(value.tradeQuote.differenceVnd);
  }
  return value.finalOffer?.amountVnd ?? null;
};

const SettlementForm = ({ value, onDone }: IStepFormProps) => {
  const form = useRef<HTMLFormElement>(null);
  const [amountVnd, setAmountVnd] = useState<number | null>(() => defaultSettlementAmount(value));
  const [externalReference, setExternalReference] = useState('');
  const [details, setDetails] = useState('');
  const [isMoneyVerified, setIsMoneyVerified] = useState(false);
  const [isChecked, setIsChecked] = useState(false);
  const { write, isBusy, problem } = useWrite();

  const quote = value.tradeQuote;
  const difference = quote?.differenceVnd ?? null;
  const isTrade = quote !== null;
  const isEvenTrade = isTrade && difference === 0;
  const isCustomerPays = isTrade && difference !== null && difference > 0;

  const amountLabel = !isTrade
    ? 'Số tiền shop chuyển khách (VND)'
    : isCustomerPays
      ? 'Khoản chênh lệch khách trả thêm (VND)'
      : isEvenTrade
        ? 'Chênh lệch (VND, ngang giá là 0)'
        : 'Khoản chênh lệch shop trả khách (VND)';
  const referenceLabel = isEvenTrade
    ? 'Mã biên nhận bàn giao'
    : isCustomerPays
      ? 'Mã giao dịch nhận tiền từ khách'
      : 'Mã giao dịch chuyển tiền cho khách';
  const confirmLabel = isEvenTrade
    ? 'Tôi xác nhận hai bên ngang giá, không có khoản tiền nào cần chuyển.'
    : isCustomerPays
      ? 'Tôi đã xác minh shop nhận đủ đúng số tiền này trên sao kê.'
      : 'Tôi đã xác minh đúng số tiền này đã chuyển cho khách.';
  const submitLabel = !isTrade
    ? 'Xác nhận đã thanh toán'
    : isEvenTrade
      ? 'Xác nhận bàn giao đổi hàng'
      : isCustomerPays
        ? 'Xác nhận đã nhận chênh lệch và bàn giao'
        : 'Xác nhận đã trả chênh lệch và bàn giao';

  const isValidAmount = amountVnd !== null && (isEvenTrade ? amountVnd === 0 : amountVnd > 0);
  const refError = referenceError(externalReference);

  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const ref = externalReference.trim();
        const note = details.trim();
        if (!isValidAmount || refError || !note || !isMoneyVerified) {
          setIsChecked(true);
          focusFirstError(form);
          return;
        }
        setIsChecked(false);
        void write(async () => {
          await settleBuyback(value.id, {
            expectedVersion: value.version,
            amountVnd,
            externalReference: ref,
            details: note,
            moneyVerified: true,
          });
        }).then(({ isDone }) => {
          if (isDone) void onDone('Đã ghi nhận tất toán.');
        });
      }}
    >
      <h3 className="text-sm font-semibold">{isTrade ? 'Tất toán chênh lệch & bàn giao' : 'Thanh toán thu mua'}</h3>
      {problem ? <Alert>{problem}</Alert> : null}
      {value.differenceTransfer ? (
        <Alert tone="info">
          Nội dung chuyển khoản của khách: <strong>{value.differenceTransfer.memo}</strong> (đối chiếu sao kê theo mã
          này).
        </Alert>
      ) : null}
      <MoneyField
        label={amountLabel}
        isRequired
        valueVnd={amountVnd}
        error={isChecked && !isValidAmount ? 'Hãy nhập đúng số tiền tất toán.' : undefined}
        onValueVndChange={setAmountVnd}
      />
      <TextField
        label={referenceLabel}
        isRequired
        value={externalReference}
        hint={REFERENCE_HINT}
        error={isChecked ? refError : undefined}
        onValueChange={setExternalReference}
      />
      <TextAreaField
        label="Ghi chú đối soát"
        isRequired
        maxLength={1500}
        value={details}
        error={isChecked && !details.trim() ? 'Hãy ghi nhận thông tin đối soát.' : undefined}
        onValueChange={setDetails}
      />
      <ConfirmField
        label={confirmLabel}
        isChecked={isMoneyVerified}
        hasError={isChecked && !isMoneyVerified}
        onChange={setIsMoneyVerified}
      />
      <Button type="submit" isLoading={isBusy}>
        {submitLabel}
      </Button>
    </form>
  );
};

const ReturnStepForm = ({ value, onDone }: IStepFormProps) => {
  const form = useRef<HTMLFormElement>(null);
  const [details, setDetails] = useState('');
  const [inboundReference, setInboundReference] = useState('');
  const [isHandoverVerified, setIsHandoverVerified] = useState(false);
  const [isChecked, setIsChecked] = useState(false);
  const { write, isBusy, problem } = useWrite();

  if (value.returnTerms?.accepted) {
    return (
      <form
        ref={form}
        noValidate
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const tracking = inboundReference.trim();
          if (!tracking || !isHandoverVerified) {
            setIsChecked(true);
            focusFirstError(form);
            return;
          }
          setIsChecked(false);
          void write(async () => {
            await actOnBuyback(value.id, {
              action: 'return_dispatched',
              expectedVersion: value.version,
              inboundReference: tracking,
              handoverVerified: true,
            });
          }).then(({ isDone }) => {
            if (isDone) void onDone('Đã xác nhận gửi trả mô hình.');
          });
        }}
      >
        <h3 className="text-sm font-semibold">Xác nhận đã gửi trả mô hình</h3>
        {problem ? <Alert>{problem}</Alert> : null}
        <TextField
          label="Mã vận đơn / biên nhận gửi trả"
          isRequired
          maxLength={255}
          value={inboundReference}
          error={isChecked && !inboundReference.trim() ? 'Hãy nhập mã vận đơn hoặc biên nhận gửi trả.' : undefined}
          onValueChange={setInboundReference}
        />
        <ConfirmField
          label="Tôi xác nhận đã đóng gói và bàn giao mô hình gửi trả lại khách."
          isChecked={isHandoverVerified}
          hasError={isChecked && !isHandoverVerified}
          onChange={setIsHandoverVerified}
        />
        <Button type="submit" isLoading={isBusy}>
          Xác nhận đã gửi trả
        </Button>
      </form>
    );
  }

  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const trimmed = details.trim();
        if (!trimmed) {
          setIsChecked(true);
          focusFirstError(form);
          return;
        }
        setIsChecked(false);
        void write(async () => {
          await actOnBuyback(value.id, {
            action: 'return_offer',
            expectedVersion: value.version,
            details: trimmed,
          });
        }).then(({ isDone }) => {
          if (isDone) {
            setDetails('');
            void onDone('Đã gửi điều kiện hoàn trả cho khách.');
          }
        });
      }}
    >
      <h3 className="text-sm font-semibold">Gửi điều kiện hoàn trả mô hình</h3>
      {problem ? <Alert>{problem}</Alert> : null}
      <TextAreaField
        label="Điều kiện và phí gửi trả"
        isRequired
        maxLength={1500}
        value={details}
        error={isChecked && !details.trim() ? 'Hãy ghi rõ điều kiện hoàn trả.' : undefined}
        onValueChange={setDetails}
      />
      <Button type="submit" isLoading={isBusy}>
        Gửi điều kiện hoàn trả
      </Button>
    </form>
  );
};

export const BuybackStepsSection = ({ value, onChanged }: IBuybackStepsSectionProps) => {
  const { notify } = useToast();
  const section = useRef<HTMLElement>(null);
  const [statusMessage, setStatusMessage] = useState<string>();
  const { status } = value;
  const canRequestEvidence = status === 'submitted' || status === 'need_more_evidence';
  const canPreliminaryOffer = status === 'submitted' || status === 'quoted' || status === 'need_more_evidence';
  const canFinalOffer =
    status === 'inspecting' || status === 'awaiting_acceptance' || status === 'reinspection_requested';

  const armFocus = useRescueFocus(section, `${value.status}:${value.version}`);

  const handleDone = async (message: string): Promise<void> => {
    setStatusMessage(message);
    notify({ tone: 'success', title: message });
    armFocus();
    await onChanged();
  };

  return (
    <FormPageSection ref={section} title="Thao tác xử lý">
      {statusMessage ? (
        <p role="status" className="sr-only">
          {statusMessage}
        </p>
      ) : null}
      <div className="flex flex-col gap-5">
        {canPreliminaryOffer ? <PreliminaryOfferForm value={value} onChanged={onChanged} onDone={handleDone} /> : null}
        {canRequestEvidence ? <RequestEvidenceForm value={value} onChanged={onChanged} onDone={handleDone} /> : null}
        {status === 'awaiting_item' ? (
          <ReceiveUnitForm value={value} onChanged={onChanged} onDone={handleDone} />
        ) : null}
        <TradeRefundApprovalBox value={value} onChanged={onChanged} onDone={handleDone} />
        {canFinalOffer ? <FinalOfferForm value={value} onChanged={onChanged} onDone={handleDone} /> : null}
        {status === 'awaiting_payout' ? (
          <SettlementForm
            key={defaultSettlementAmount(value)}
            value={value}
            onChanged={onChanged}
            onDone={handleDone}
          />
        ) : null}
        {status === 'returning' ? <ReturnStepForm value={value} onChanged={onChanged} onDone={handleDone} /> : null}
        {status === 'completed' ? (
          <p className="text-sm text-muted dark:text-bodydark">
            Đã tất toán. Thực hiện kiểm duyệt QC, nhập kho và đăng bán ở cột bên trái.
          </p>
        ) : null}
        {status === 'cancelled' ? (
          <p className="text-sm text-muted dark:text-bodydark">Yêu cầu đã đóng, không còn thao tác nào.</p>
        ) : null}
      </div>
    </FormPageSection>
  );
};
