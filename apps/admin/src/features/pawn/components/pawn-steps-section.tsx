import { BANKS } from '@mu/domain';
import { Button, FormField, FormPageSection, Input, Money, useToast } from '@mu/ui';
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { ConfirmField, MoneyField, SelectField, TextAreaField, TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import type { ProductRow } from '../../products/utils/product';
import { ProductPicker } from '../../products/components/product-picker';
import { isConditionCasePending, type Pawn } from '../utils/pawn';
import { REFERENCE_HINT, referenceError } from '../../orders/components/verified-money-form';
import {
  actOnPawn,
  publishPawnListing,
  recordPawnDisbursement,
  recordPawnExtensionCredit,
  recordPawnRedemption,
  requestPawnCreditRefund,
  takePawnIntoStock,
} from '../utils/pawn-writes';

interface IPawnStepsSectionProps {
  readonly value: Pawn;
  readonly canFinance: boolean;
  readonly onChanged: () => Promise<void> | void;
}

const BANK_OPTIONS = BANKS.map(({ bin, name }) => ({ value: bin, label: name }));
const ACCOUNT_NUMBER = /^\d{4,34}$/;
const DAY_MS = 86_400_000;

const QuoteForm = ({ value, onChanged }: Omit<IPawnStepsSectionProps, 'canFinance'>) => {
  const form = useRef<HTMLFormElement>(null);
  const { terms, webQuote } = value;
  const [appraisalVnd, setAppraisalVnd] = useState<number | null>(
    terms?.appraisalVnd ?? webQuote?.referencePriceVnd ?? null,
  );
  const [principalVnd, setPrincipalVnd] = useState<number | null>(terms?.principalVnd ?? webQuote?.amountVnd ?? null);
  const [termDays, setTermDays] = useState(terms ? String(terms.termDays) : '30');
  const [disposalChoice, setDisposalChoice] = useState<'yes' | 'no' | ''>(
    terms ? (terms.disposalAfterGrace ? 'yes' : 'no') : '',
  );
  const [details, setDetails] = useState(terms?.contractText ?? '');
  const [isChecked, setIsChecked] = useState(false);
  const { write, isBusy, problem } = useWrite();
  const isCasePending = isConditionCasePending(value);
  const trimmedDays = termDays.trim();
  const parsedDays = /^\d+$/.test(trimmedDays) ? Number(trimmedDays) : Number.NaN;
  const daysError = (() => {
    if (trimmedDays === '') return 'Từ 1 đến 365 ngày.';
    const numeric = Number(trimmedDays);
    if (!Number.isFinite(numeric) || numeric < 1 || numeric > 365) return 'Từ 1 đến 365 ngày.';
    if (!Number.isInteger(numeric) || !/^\d+$/.test(trimmedDays)) return 'Nhập số nguyên từ 1 đến 365 ngày.';
    return undefined;
  })();

  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (isCasePending) return;
        const trimmed = details.trim();
        if (
          appraisalVnd === null ||
          appraisalVnd <= 0 ||
          principalVnd === null ||
          principalVnd <= 0 ||
          daysError !== undefined ||
          !disposalChoice ||
          !trimmed
        ) {
          setIsChecked(true);
          focusFirstError(form);
          return;
        }
        setIsChecked(false);
        void write(async () => {
          await actOnPawn(value.id, {
            action: 'quote',
            expectedVersion: value.version,
            appraisalVnd,
            principalVnd,
            termDays: parsedDays,
            disposalAfterGrace: disposalChoice === 'yes',
            details: trimmed,
          });
          await onChanged();
        });
      }}
    >
      <h3 className="text-sm font-semibold">Gửi / cập nhật điều khoản cầm cố</h3>
      {problem ? <Alert>{problem}</Alert> : null}
      {isCasePending ? (
        <Alert tone="warning">Hãy duyệt tổ hợp tình trạng và giá bán thực S trước khi gửi điều khoản.</Alert>
      ) : null}
      <MoneyField
        label="Giá thẩm định tài sản (VND)"
        isRequired
        valueVnd={appraisalVnd}
        error={isChecked && (appraisalVnd === null || appraisalVnd <= 0) ? 'Hãy nhập giá thẩm định.' : undefined}
        onValueVndChange={setAppraisalVnd}
        isDisabled={isCasePending}
      />
      <MoneyField
        label="Số tiền cầm đề xuất (VND)"
        hint="Trong khoảng 50% đến 80% giá thẩm định."
        isRequired
        valueVnd={principalVnd}
        error={isChecked && (principalVnd === null || principalVnd <= 0) ? 'Hãy nhập số tiền cầm.' : undefined}
        onValueVndChange={setPrincipalVnd}
        isDisabled={isCasePending}
      />
      <FormField label="Thời hạn cầm (ngày)" isRequired error={isChecked ? daysError : undefined}>
        {(attrs) => (
          <Input
            {...attrs}
            type="number"
            inputMode="numeric"
            min={1}
            max={365}
            step={1}
            value={termDays}
            disabled={isCasePending}
            onChange={(event) => {
              setTermDays(event.target.value);
            }}
          />
        )}
      </FormField>
      <SelectField
        label="Thỏa thuận xử lý tài sản sau ân hạn"
        isRequired
        placeholder="Chọn thỏa thuận"
        value={disposalChoice}
        error={isChecked && !disposalChoice ? 'Hãy chọn thỏa thuận xử lý sau ân hạn.' : undefined}
        options={[
          { value: 'yes', label: 'Khách đồng ý cho phép thanh lý sau ân hạn theo quy trình' },
          { value: 'no', label: 'Không thanh lý tự động sau ân hạn' },
        ]}
        onValueChange={setDisposalChoice}
        isDisabled={isCasePending}
      />
      <TextAreaField
        label="Nội dung hợp đồng / điều khoản"
        isRequired
        maxLength={5000}
        value={details}
        error={isChecked && !details.trim() ? 'Hãy nhập điều khoản hợp đồng.' : undefined}
        onValueChange={setDetails}
      />
      <Button type="submit" isLoading={isBusy} disabled={isCasePending}>
        Gửi điều khoản cầm cố
      </Button>
    </form>
  );
};

const ConfirmContractForm = ({ value, onChanged }: Omit<IPawnStepsSectionProps, 'canFinance'>) => {
  const form = useRef<HTMLFormElement>(null);
  const [contractReference, setContractReference] = useState('');
  const [isSigned, setIsSigned] = useState(false);
  const [isChecked, setIsChecked] = useState(false);
  const { write, isBusy, problem } = useWrite();

  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const ref = contractReference.trim();
        if (!ref || !isSigned) {
          setIsChecked(true);
          focusFirstError(form);
          return;
        }
        setIsChecked(false);
        void write(async () => {
          await actOnPawn(value.id, {
            action: 'confirm_contract',
            expectedVersion: value.version,
            contractReference: ref,
            bilateralSignatureVerified: true,
          });
          await onChanged();
        });
      }}
    >
      <h3 className="text-sm font-semibold">Xác nhận hợp đồng đã ký</h3>
      {problem ? <Alert>{problem}</Alert> : null}
      <TextField
        label="Số / mã hợp đồng đã ký"
        isRequired
        maxLength={255}
        value={contractReference}
        error={isChecked && !contractReference.trim() ? 'Hãy nhập mã hợp đồng.' : undefined}
        onValueChange={setContractReference}
      />
      <ConfirmField
        label="Tôi xác nhận đã kiểm tra bản hợp đồng hai bên đã ký."
        isChecked={isSigned}
        hasError={isChecked && !isSigned}
        onChange={setIsSigned}
      />
      <Button type="submit" isLoading={isBusy}>
        Xác nhận hợp đồng
      </Button>
    </form>
  );
};

const ReceiveAssetForm = ({ value, onChanged }: Omit<IPawnStepsSectionProps, 'canFinance'>) => {
  const form = useRef<HTMLFormElement>(null);
  const [custodyReference, setCustodyReference] = useState('');
  const [details, setDetails] = useState('');
  const [isHandoverVerified, setIsHandoverVerified] = useState(false);
  const [isConditionMatched, setIsConditionMatched] = useState(false);
  const [isChecked, setIsChecked] = useState(false);
  const { write, isBusy, problem } = useWrite();
  const hasVerifiedDocuments = Boolean(value.governance.identityVerified && value.governance.ownershipVerified);

  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!hasVerifiedDocuments) return;
        const custody = custodyReference.trim();
        const note = details.trim();
        if (!custody || !note || !isHandoverVerified || !isConditionMatched) {
          setIsChecked(true);
          focusFirstError(form);
          return;
        }
        setIsChecked(false);
        void write(async () => {
          await actOnPawn(value.id, {
            action: 'receive_asset',
            expectedVersion: value.version,
            custodyReference: custody,
            details: note,
            handoverVerified: true,
            conditionMatchesAgreement: true,
          });
          await onChanged();
        });
      }}
    >
      <h3 className="text-sm font-semibold">Nhận & lưu giữ tài sản</h3>
      {problem ? <Alert>{problem}</Alert> : null}
      {!hasVerifiedDocuments ? (
        <Alert tone="warning">
          Hãy hoàn tất mục “Kiểm tra giấy tờ & quyền sở hữu” ở phần Kiểm soát trước khi nhận lưu giữ tài sản.
        </Alert>
      ) : null}
      <TextField
        label="Mã biên nhận lưu giữ"
        isRequired
        maxLength={255}
        value={custodyReference}
        error={isChecked && !custodyReference.trim() ? 'Hãy nhập mã biên nhận lưu giữ.' : undefined}
        onValueChange={setCustodyReference}
      />
      <TextAreaField
        label="Ghi chú kiểm tra khi nhận tài sản"
        isRequired
        maxLength={1500}
        value={details}
        error={isChecked && !details.trim() ? 'Hãy ghi chú tình trạng thực tế khi nhận.' : undefined}
        onValueChange={setDetails}
      />
      <ConfirmField
        label="Tôi xác nhận đã bàn giao và niêm phong tài sản thực tế."
        isChecked={isHandoverVerified}
        hasError={isChecked && !isHandoverVerified}
        onChange={setIsHandoverVerified}
      />
      <ConfirmField
        label="Tình trạng tài sản thực tế khớp với hợp đồng đã ký."
        isChecked={isConditionMatched}
        hasError={isChecked && !isConditionMatched}
        onChange={setIsConditionMatched}
      />
      <Button type="submit" isLoading={isBusy} disabled={!hasVerifiedDocuments}>
        Xác nhận nhận lưu giữ
      </Button>
    </form>
  );
};

const MoneyTransferForm = ({
  title,
  submitLabel,
  defaultAmountVnd,
  onSend,
}: {
  readonly title: string;
  readonly submitLabel: string;
  readonly defaultAmountVnd: number | null;
  readonly onSend: (body: {
    readonly amountVnd: number;
    readonly externalReference: string;
    readonly details: string;
  }) => Promise<void>;
}) => {
  const form = useRef<HTMLFormElement>(null);
  const [amountVnd, setAmountVnd] = useState<number | null>(defaultAmountVnd);
  const [externalReference, setExternalReference] = useState('');
  const [details, setDetails] = useState('');
  const [isMoneyVerified, setIsMoneyVerified] = useState(false);
  const [isChecked, setIsChecked] = useState(false);
  const { write, isBusy, problem } = useWrite();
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
        if (amountVnd === null || amountVnd <= 0 || refError || !note || !isMoneyVerified) {
          setIsChecked(true);
          focusFirstError(form);
          return;
        }
        setIsChecked(false);
        void write(async () => {
          await onSend({ amountVnd, externalReference: ref, details: note });
          setExternalReference('');
          setDetails('');
          setIsMoneyVerified(false);
        });
      }}
    >
      <h3 className="text-sm font-semibold">{title}</h3>
      {problem ? <Alert>{problem}</Alert> : null}
      <MoneyField
        label="Số tiền giao dịch (VND)"
        isRequired
        valueVnd={amountVnd}
        error={isChecked && (amountVnd === null || amountVnd <= 0) ? 'Hãy nhập số tiền.' : undefined}
        onValueVndChange={setAmountVnd}
      />
      <TextField
        label="Mã giao dịch ngân hàng"
        isRequired
        value={externalReference}
        hint={REFERENCE_HINT}
        error={isChecked ? refError : undefined}
        onValueChange={setExternalReference}
      />
      <TextAreaField
        label="Căn cứ đối chiếu"
        isRequired
        maxLength={1500}
        value={details}
        error={isChecked && !details.trim() ? 'Hãy ghi nhận thông tin đối chiếu.' : undefined}
        onValueChange={setDetails}
      />
      <ConfirmField
        label="Tôi đã xác minh giao dịch hoàn tất trên sao kê ngân hàng."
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

const ExtensionDecisionForm = ({ value, onChanged }: Omit<IPawnStepsSectionProps, 'canFinance'>) => {
  const form = useRef<HTMLFormElement>(null);
  const [decision, setDecision] = useState<'yes' | 'no' | ''>('');
  const [details, setDetails] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const { write, isBusy, problem } = useWrite();
  const ext = value.extensionRequest;
  if (!ext) return null;

  const isCreditShort = ext.creditReceivedVnd < (ext.creditDueVnd ?? 0);
  const canApprove = value.status !== 'OVERDUE_REVIEW' && !isCreditShort;

  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const trimmed = details.trim();
        if (!decision || !trimmed) {
          setIsChecked(true);
          focusFirstError(form);
          return;
        }
        setIsChecked(false);
        void write(async () => {
          await actOnPawn(value.id, {
            action: 'extension_decision',
            expectedVersion: value.version,
            accepted: decision === 'yes',
            details: trimmed,
          });
          setDetails('');
          setDecision('');
          await onChanged();
        });
      }}
    >
      <h3 className="text-sm font-semibold">Quyết định yêu cầu gia hạn</h3>
      {problem ? <Alert>{problem}</Alert> : null}
      {isCreditShort ? <Alert tone="warning">Cần ghi nhận đủ tiền gia hạn trước khi chấp nhận gia hạn.</Alert> : null}
      <SelectField
        label="Quyết định gia hạn"
        isRequired
        placeholder="Chọn quyết định"
        value={decision}
        error={isChecked && !decision ? 'Hãy chọn chấp nhận hoặc từ chối.' : undefined}
        options={[
          ...(canApprove ? [{ value: 'yes' as const, label: 'Chấp nhận gia hạn' }] : []),
          { value: 'no' as const, label: 'Từ chối gia hạn' },
        ]}
        onValueChange={setDecision}
      />
      <TextAreaField
        label="Lý do quyết định gia hạn"
        isRequired
        maxLength={1500}
        value={details}
        error={isChecked && !details.trim() ? 'Hãy nhập lý do.' : undefined}
        onValueChange={setDetails}
      />
      <Button type="submit" isLoading={isBusy}>
        Lưu quyết định gia hạn
      </Button>
    </form>
  );
};

const CreditRefundForm = ({ value, onChanged }: Omit<IPawnStepsSectionProps, 'canFinance'>) => {
  const form = useRef<HTMLFormElement>(null);
  const surplusVnd = value.balance.surplusCreditVnd ?? 0;
  const [amountVnd, setAmountVnd] = useState<number | null>(surplusVnd);
  const [bank, setBank] = useState('');
  const [number, setNumber] = useState('');
  const [holder, setHolder] = useState('');
  const [reason, setReason] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const { write, headersFor, isBusy, problem } = useWrite();

  if (!value.paidAt || surplusVnd <= 0) return null;

  const digits = number.replaceAll(/[\s.-]/g, '');

  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-3 border-t border-ivory-line pt-4 dark:border-strokedark"
      onSubmit={(event) => {
        event.preventDefault();
        const trimmedHolder = holder.trim();
        const trimmedReason = reason.trim();
        if (
          amountVnd === null ||
          amountVnd <= 0 ||
          !bank ||
          !ACCOUNT_NUMBER.test(digits) ||
          !trimmedHolder ||
          !trimmedReason
        ) {
          setIsChecked(true);
          focusFirstError(form);
          return;
        }
        setIsChecked(false);
        const body = {
          amountVnd,
          reason: trimmedReason,
          account: { bank, number: digits, holder: trimmedHolder },
        };
        void write(async () => {
          await requestPawnCreditRefund(value.id, body, headersFor(body));
          setReason('');
          await onChanged();
        });
      }}
    >
      <h3 className="text-sm font-semibold">Lập yêu cầu hoàn tiền gia hạn dư</h3>
      <p className="text-sm text-muted dark:text-bodydark">
        Tiền gia hạn dư chưa dùng: <Money amountVnd={surplusVnd} size="sm" />.
      </p>
      {problem ? <Alert>{problem}</Alert> : null}
      <MoneyField
        label="Số tiền gia hạn cần hoàn (VND)"
        isRequired
        valueVnd={amountVnd}
        error={isChecked && (amountVnd === null || amountVnd <= 0) ? 'Hãy nhập số tiền hoàn.' : undefined}
        onValueVndChange={setAmountVnd}
      />
      <SelectField
        label="Ngân hàng nhận hoàn"
        isRequired
        placeholder="Chọn ngân hàng"
        options={BANK_OPTIONS}
        value={bank}
        error={isChecked && !bank ? 'Hãy chọn ngân hàng.' : undefined}
        onValueChange={setBank}
      />
      <TextField
        label="Số tài khoản nhận hoàn"
        isRequired
        inputMode="numeric"
        value={number}
        error={isChecked && !ACCOUNT_NUMBER.test(digits) ? 'Số tài khoản gồm 4 đến 34 chữ số.' : undefined}
        onValueChange={setNumber}
      />
      <TextField
        label="Tên chủ tài khoản nhận hoàn"
        isRequired
        maxLength={150}
        value={holder}
        error={isChecked && !holder.trim() ? 'Hãy nhập tên chủ tài khoản.' : undefined}
        onValueChange={setHolder}
      />
      <TextAreaField
        label="Lý do hoàn tiền gia hạn dư"
        isRequired
        maxLength={1000}
        value={reason}
        error={isChecked && !reason.trim() ? 'Hãy nhập lý do hoàn.' : undefined}
        onValueChange={setReason}
      />
      <Button type="submit" isLoading={isBusy}>
        Lập yêu cầu hoàn tiền gia hạn
      </Button>
    </form>
  );
};

const HandbackForm = ({ value, onChanged }: Omit<IPawnStepsSectionProps, 'canFinance'>) => {
  const form = useRef<HTMLFormElement>(null);
  const [details, setDetails] = useState('');
  const [isHandoverVerified, setIsHandoverVerified] = useState(false);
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
        if (!trimmed || !isHandoverVerified) {
          setIsChecked(true);
          focusFirstError(form);
          return;
        }
        setIsChecked(false);
        void write(async () => {
          await actOnPawn(value.id, {
            action: 'handback',
            expectedVersion: value.version,
            details: trimmed,
            handoverVerified: true,
          });
          await onChanged();
        });
      }}
    >
      <h3 className="text-sm font-semibold">Hoàn trả tài sản cho khách</h3>
      {problem ? <Alert>{problem}</Alert> : null}
      <TextAreaField
        label="Ghi chú bàn giao trả tài sản"
        isRequired
        maxLength={1500}
        value={details}
        error={isChecked && !details.trim() ? 'Hãy nhập ghi chú bàn giao.' : undefined}
        onValueChange={setDetails}
      />
      <ConfirmField
        label="Tôi xác nhận đã bàn giao đúng tài sản nguyên vẹn lại cho khách."
        isChecked={isHandoverVerified}
        hasError={isChecked && !isHandoverVerified}
        onChange={setIsHandoverVerified}
      />
      <Button type="submit" isLoading={isBusy}>
        Xác nhận hoàn trả tài sản
      </Button>
    </form>
  );
};

const DisposeForm = ({ value, onChanged }: Omit<IPawnStepsSectionProps, 'canFinance'>) => {
  const form = useRef<HTMLFormElement>(null);
  const [disposalReference, setDisposalReference] = useState('');
  const [details, setDetails] = useState('');
  const [isEligibilityVerified, setIsEligibilityVerified] = useState(false);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [isChecked, setIsChecked] = useState(false);
  const { write, isBusy, problem } = useWrite();

  const { governance, dueAt } = value;
  const now = Date.now();
  const checks: readonly { readonly label: string; readonly isDone: boolean }[] = [
    {
      label: 'Đã qua 2 ngày ân hạn sau ngày đáo hạn',
      isDone: dueAt !== null && now >= new Date(dueAt).getTime() + 2 * DAY_MS,
    },
    {
      label: 'Đã ghi thông báo hợp lệ và hết thời gian chờ',
      isDone: governance.notice !== undefined && new Date(governance.notice.eligibleAt).getTime() <= now,
    },
    { label: 'Pháp chế đã duyệt', isDone: Boolean(governance.complianceApproval) },
    {
      label: 'Tài chính đã duyệt (khác người Pháp chế)',
      isDone: Boolean(
        governance.financeApproval && governance.financeApproval.by !== governance.complianceApproval?.by,
      ),
    },
    { label: 'Không còn yêu cầu gia hạn đang chờ', isDone: value.extensionRequest === null },
  ];
  const isReady = checks.every(({ isDone }) => isDone);

  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isReady) return;
        const ref = disposalReference.trim();
        const note = details.trim();
        if (!ref || !note || !isEligibilityVerified || !isAuthorized) {
          setIsChecked(true);
          focusFirstError(form);
          return;
        }
        setIsChecked(false);
        void write(async () => {
          await actOnPawn(value.id, {
            action: 'dispose',
            expectedVersion: value.version,
            disposalReference: ref,
            details: note,
            contractEligibilityVerified: true,
            authorized: true,
          });
          await onChanged();
        });
      }}
    >
      <h3 className="text-sm font-semibold">Chuyển sang trạng thái thanh lý</h3>
      {problem ? <Alert>{problem}</Alert> : null}
      <ul className="flex flex-col gap-1 text-xs">
        {checks.map(({ label, isDone }) => (
          <li key={label} className={isDone ? 'text-success' : 'text-warning'}>
            {isDone ? '✓' : '○'} {label}
          </li>
        ))}
      </ul>
      <TextField
        label="Mã hồ sơ / biên bản thanh lý"
        isRequired
        maxLength={255}
        value={disposalReference}
        error={isChecked && !disposalReference.trim() ? 'Hãy nhập mã hồ sơ thanh lý.' : undefined}
        onValueChange={setDisposalReference}
      />
      <TextAreaField
        label="Căn cứ và chi tiết thanh lý"
        isRequired
        maxLength={5000}
        value={details}
        error={isChecked && !details.trim() ? 'Hãy nhập căn cứ thanh lý.' : undefined}
        onValueChange={setDetails}
      />
      <ConfirmField
        label="Tôi xác nhận hợp đồng đã đáp ứng đủ điều kiện pháp lý để thanh lý."
        isChecked={isEligibilityVerified}
        hasError={isChecked && !isEligibilityVerified}
        onChange={setIsEligibilityVerified}
      />
      <ConfirmField
        label="Tôi xác nhận đã có đủ phê duyệt độc lập của Pháp chế và Tài chính."
        isChecked={isAuthorized}
        hasError={isChecked && !isAuthorized}
        onChange={setIsAuthorized}
      />
      <Button type="submit" variant="danger" isLoading={isBusy} disabled={!isReady}>
        Chuyển sang thanh lý
      </Button>
    </form>
  );
};

const DisposedStockForms = ({ value, onChanged }: Omit<IPawnStepsSectionProps, 'canFinance'>) => {
  const form = useRef<HTMLFormElement>(null);
  const [pickedProduct, setPickedProduct] = useState<ProductRow | null>(null);
  const [details, setDetails] = useState('');
  const [isActualPhotosVerified, setIsActualPhotosVerified] = useState(false);
  const [isPublishVerified, setIsPublishVerified] = useState(false);
  const [isChecked, setIsChecked] = useState(false);
  const intakeWrite = useWrite();
  const publishWrite = useWrite();

  if (value.status !== 'disposed') return null;

  if (value.productId === null) {
    return (
      <form
        ref={form}
        noValidate
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const trimmed = details.trim();
          if (!pickedProduct || !trimmed || !isActualPhotosVerified) {
            setIsChecked(true);
            focusFirstError(form);
            return;
          }
          setIsChecked(false);
          void intakeWrite.write(async () => {
            await takePawnIntoStock(value.id, {
              expectedVersion: value.version,
              productId: pickedProduct.id,
              details: trimmed,
              actualPhotosVerified: true,
            });
            await onChanged();
          });
        }}
      >
        <h3 className="text-sm font-semibold">Nhập kho (tin nháp)</h3>
        <p className="text-xs text-muted dark:text-bodydark">
          Chọn sản phẩm trong danh mục hoặc{' '}
          <Link to="/products/create" className="font-medium underline">
            tạo sản phẩm nháp mới
          </Link>
          .
        </p>
        {intakeWrite.problem ? <Alert>{intakeWrite.problem}</Alert> : null}
        <ProductPicker label="Sản phẩm đích nhập kho" onPick={setPickedProduct} />
        {pickedProduct ? (
          <p className="text-xs font-medium">
            Đang chọn: {pickedProduct.name} ({pickedProduct.sku})
          </p>
        ) : null}
        <TextAreaField
          label="Ghi chú nhập kho"
          isRequired
          maxLength={1500}
          value={details}
          error={isChecked && !details.trim() ? 'Hãy nhập ghi chú nhập kho.' : undefined}
          onValueChange={setDetails}
        />
        <ConfirmField
          label="Tôi xác nhận sản phẩm đã gắn ảnh thật của đúng chiếc mô hình này."
          isChecked={isActualPhotosVerified}
          hasError={isChecked && !isActualPhotosVerified}
          onChange={setIsActualPhotosVerified}
        />
        <Button type="submit" isLoading={intakeWrite.isBusy} disabled={!pickedProduct}>
          Nhập kho (tin nháp)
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
        if (!isPublishVerified) {
          setIsChecked(true);
          focusFirstError(form);
          return;
        }
        setIsChecked(false);
        void publishWrite.write(async () => {
          await publishPawnListing(value.id, {
            expectedVersion: value.version,
            actualPhotosVerified: true,
          });
          await onChanged();
        });
      }}
    >
      <h3 className="text-sm font-semibold">Đăng bán sản phẩm đã nhập kho</h3>
      <p className="text-sm">
        <Link to={`/products/${value.productId}`} className="font-medium underline">
          Mở sản phẩm #{value.productId}
        </Link>
      </p>
      {publishWrite.problem ? <Alert>{publishWrite.problem}</Alert> : null}
      <ConfirmField
        label="Đã kiểm tra tổ hợp nhập kho, giá S và ảnh thật trước khi đăng bán."
        isChecked={isPublishVerified}
        hasError={isChecked && !isPublishVerified}
        onChange={setIsPublishVerified}
      />
      <Button type="submit" isLoading={publishWrite.isBusy}>
        Đăng bán sản phẩm
      </Button>
    </form>
  );
};

export const PawnStepsSection = ({ value, canFinance, onChanged }: IPawnStepsSectionProps) => {
  const { notify } = useToast();
  const { status, terms, extensionRequest } = value;
  const doneWith = (title: string) => () => {
    notify({ tone: 'success', title });
    return onChanged();
  };
  const isLegalApproved = terms?.policy.legalMode === 'approved';
  const canQuote =
    value.disbursedAt === null &&
    (status === 'submitted' ||
      status === 'quoted' ||
      status === 'accepted' ||
      status === 'contract_confirmed' ||
      status === 'in_custody');
  const canConfirmContract = status === 'accepted' && value.contractEvidenceIds.length > 0;
  const canReceiveAsset = status === 'contract_confirmed';
  const canDisburse = isLegalApproved && status === 'in_custody';
  const canRedeem =
    isLegalApproved &&
    (status === 'active' || status === 'DUE_GRACE' || status === 'OVERDUE_REVIEW' || status === 'repaid') &&
    value.balance.remainingVnd > 0;
  const canExtensionCredit =
    isLegalApproved &&
    (status === 'active' || status === 'DUE_GRACE') &&
    extensionRequest !== null &&
    extensionRequest.creditReceivedVnd < (extensionRequest.creditDueVnd ?? 0);
  const canExtensionDecision =
    (status === 'active' || status === 'DUE_GRACE' || status === 'OVERDUE_REVIEW') && extensionRequest !== null;
  const canHandback =
    status === 'repaid' ||
    (value.custodyAt !== null &&
      value.disbursedAt === null &&
      (status === 'quoted' || status === 'accepted' || status === 'contract_confirmed' || status === 'in_custody'));
  const canDispose = status === 'OVERDUE_REVIEW' && value.isOverdue && Boolean(terms?.disposalAfterGrace);

  const hasFinanceOnlySteps = canDisburse || canRedeem || canExtensionCredit || canExtensionDecision;

  return (
    <FormPageSection title="Thao tác hợp đồng">
      <div className="flex flex-col gap-5">
        {canQuote ? <QuoteForm value={value} onChanged={doneWith('Đã gửi điều khoản cầm cố.')} /> : null}
        {canConfirmContract ? (
          <ConfirmContractForm value={value} onChanged={doneWith('Đã xác nhận hợp đồng đã ký.')} />
        ) : null}
        {canReceiveAsset ? <ReceiveAssetForm value={value} onChanged={doneWith('Đã xác nhận nhận lưu giữ.')} /> : null}

        {!canFinance && hasFinanceOnlySteps ? (
          <Alert tone="info">Giải ngân, thu tiền chuộc và duyệt gia hạn cần quyền tài chính do chủ cửa hàng cấp.</Alert>
        ) : null}

        {canFinance && canDisburse ? (
          <MoneyTransferForm
            title="Ghi nhận giải ngân"
            submitLabel="Xác nhận đã giải ngân"
            defaultAmountVnd={terms.principalVnd}
            onSend={async ({ amountVnd, externalReference, details }) => {
              await recordPawnDisbursement(value.id, {
                expectedVersion: value.version,
                amountVnd,
                externalReference,
                details,
                moneyVerified: true,
              });
              await doneWith('Đã ghi nhận giải ngân.')();
            }}
          />
        ) : null}

        {canFinance && canExtensionCredit ? (
          <MoneyTransferForm
            title="Ghi nhận tiền gia hạn"
            submitLabel="Ghi nhận tiền gia hạn đã nhận"
            defaultAmountVnd={extensionRequest.creditDueVnd ?? null}
            onSend={async ({ amountVnd, externalReference, details }) => {
              await recordPawnExtensionCredit(value.id, {
                expectedVersion: value.version,
                amountVnd,
                externalReference,
                details,
                moneyVerified: true,
              });
              await doneWith('Đã ghi nhận tiền gia hạn.')();
            }}
          />
        ) : null}

        {canFinance && canExtensionDecision ? (
          <ExtensionDecisionForm value={value} onChanged={doneWith('Đã lưu quyết định gia hạn.')} />
        ) : null}

        {canFinance && canRedeem ? (
          <MoneyTransferForm
            title="Ghi nhận thanh toán chuộc"
            submitLabel="Xác nhận đã nhận tiền chuộc"
            defaultAmountVnd={value.balance.remainingVnd}
            onSend={async ({ amountVnd, externalReference, details }) => {
              await recordPawnRedemption(value.id, {
                expectedVersion: value.version,
                amountVnd,
                externalReference,
                details,
                moneyVerified: true,
              });
              await doneWith('Đã ghi nhận thanh toán chuộc.')();
            }}
          />
        ) : null}

        {canHandback ? <HandbackForm value={value} onChanged={doneWith('Đã xác nhận hoàn trả tài sản.')} /> : null}
        {canDispose ? <DisposeForm value={value} onChanged={doneWith('Đã chuyển hợp đồng sang thanh lý.')} /> : null}
        <DisposedStockForms value={value} onChanged={doneWith('Đã cập nhật trạng thái hàng thanh lý.')} />
        <CreditRefundForm value={value} onChanged={doneWith('Đã lập yêu cầu hoàn tiền gia hạn dư.')} />

        {status === 'returned' || status === 'cancelled' ? (
          <p className="text-sm text-muted dark:text-bodydark">Hợp đồng đã đóng, không còn thao tác thêm.</p>
        ) : null}
      </div>
    </FormPageSection>
  );
};
