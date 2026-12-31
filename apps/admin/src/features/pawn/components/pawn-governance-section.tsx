import { Button, formatDateTime, FormField, FormPageSection, useToast } from '@mu/ui';
import { useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { ConfirmField, DateTimeField, SelectField, TextAreaField } from '../../../components/forms/fields';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { problemMessage } from '../../../lib/api/api-problem';
import { isPicture, PICTURE_ACCEPT, uploadPrivatePicture } from '../../../lib/api/private-upload';
import { instantOf } from '../../../lib/dates/shop-clock';
import { useWrite } from '../../../hooks/use-write';
import type { Pawn } from '../utils/pawn';
import { actOnPawn } from '../utils/pawn-writes';

type GovernanceAction =
  | 'verify_documents'
  | 'record_notice'
  | 'compliance_disposal'
  | 'finance_disposal'
  | 'title_transfer'
  | 'mark_dispute'
  | 'resolve_dispute';

const ACTION_TITLES: Readonly<Record<GovernanceAction, string>> = {
  verify_documents: 'Kiểm tra giấy tờ & quyền sở hữu',
  record_notice: 'Ghi nhận thông báo hợp lệ (Pháp chế)',
  compliance_disposal: 'Pháp chế duyệt xử lý quá hạn',
  finance_disposal: 'Tài chính duyệt đối soát quá hạn',
  title_transfer: 'Xác nhận chuyển quyền sở hữu (Pháp chế)',
  mark_dispute: 'Ghi nhận tranh chấp',
  resolve_dispute: 'Giải quyết tranh chấp (Pháp chế)',
};

const NEEDS_FILES: ReadonlySet<GovernanceAction> = new Set([
  'verify_documents',
  'record_notice',
  'title_transfer',
  'resolve_dispute',
]);

interface IPawnGovernanceSectionProps {
  readonly value: Pawn;
  readonly canFinance: boolean;
  readonly canCompliance: boolean;
  readonly onChanged: () => Promise<void> | void;
}

export const PawnGovernanceSection = ({ value, canFinance, canCompliance, onChanged }: IPawnGovernanceSectionProps) => {
  const { notify } = useToast();
  const { governance, status } = value;
  const choices: GovernanceAction[] = [];
  if (value.disbursedAt === null) choices.push('verify_documents');
  if (status === 'OVERDUE_REVIEW' && canCompliance) {
    choices.push('record_notice', 'compliance_disposal');
  }
  if (status === 'OVERDUE_REVIEW' && canFinance) {
    choices.push('finance_disposal');
  }
  if (status === 'disposed' && canCompliance) {
    choices.push('title_transfer');
  }
  choices.push('mark_dispute');
  if (governance.disputed && canCompliance) {
    choices.push('resolve_dispute');
  }

  const form = useRef<HTMLFormElement>(null);
  const [action, setAction] = useState<GovernanceAction>(choices[0] ?? 'mark_dispute');
  const [details, setDetails] = useState('');
  const [servedAt, setServedAt] = useState('');
  const [eligibleAt, setEligibleAt] = useState('');
  const [isIdentityVerified, setIsIdentityVerified] = useState(false);
  const [isOwnershipVerified, setIsOwnershipVerified] = useState(false);
  const [isNoticeVerified, setIsNoticeVerified] = useState(false);
  const [isTransferVerified, setIsTransferVerified] = useState(false);
  const [uploadedIds, setUploadedIds] = useState<readonly { readonly id: number; readonly name: string }[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProblem, setUploadProblem] = useState<string>();
  const [isChecked, setIsChecked] = useState(false);
  const { write, isBusy, problem } = useWrite();

  const selectedAction = choices.includes(action) ? action : (choices[0] ?? 'mark_dispute');
  const isFileRequired = NEEDS_FILES.has(selectedAction);
  const evidenceIds = uploadedIds.map(({ id }) => id);

  const handleUpload = async (files: FileList | null): Promise<void> => {
    if (isUploading) return;
    const picked = Array.from(files ?? []).slice(0, 12 - uploadedIds.length);
    if (picked.length === 0) return;
    if (picked.some((file) => !isPicture(file))) {
      setUploadProblem('Chỉ nhận ảnh JPG, PNG hoặc WebP.');
      return;
    }
    setIsUploading(true);
    setUploadProblem(undefined);
    try {
      const next: { readonly id: number; readonly name: string }[] = [];
      for (const file of picked) {
        const id = await uploadPrivatePicture(file, 'pawn');
        next.push({ id, name: file.name });
      }
      setUploadedIds((current) => [...current, ...next]);
    } catch (error) {
      setUploadProblem(problemMessage(error));
    } finally {
      setIsUploading(false);
    }
  };

  const submit = (): void => {
    if (isUploading) return;
    const trimmed = details.trim();
    if (!trimmed || (isFileRequired && evidenceIds.length === 0)) {
      setIsChecked(true);
      focusFirstError(form);
      return;
    }
    if (selectedAction === 'verify_documents' && (!isIdentityVerified || !isOwnershipVerified)) {
      setIsChecked(true);
      focusFirstError(form);
      return;
    }
    if (selectedAction === 'record_notice' && (!servedAt || !eligibleAt || !isNoticeVerified)) {
      setIsChecked(true);
      focusFirstError(form);
      return;
    }
    if (selectedAction === 'title_transfer' && !isTransferVerified) {
      setIsChecked(true);
      focusFirstError(form);
      return;
    }
    setIsChecked(false);

    void write(async () => {
      switch (selectedAction) {
        case 'verify_documents':
          await actOnPawn(value.id, {
            action: 'verify_documents',
            expectedVersion: value.version,
            details: trimmed,
            evidenceIds,
            identityVerified: true,
            ownershipVerified: true,
          });
          break;
        case 'record_notice':
          await actOnPawn(value.id, {
            action: 'record_notice',
            expectedVersion: value.version,
            details: trimmed,
            evidenceIds,
            servedAt: instantOf(servedAt),
            eligibleAt: instantOf(eligibleAt),
            noticeValidityVerified: true,
          });
          break;
        case 'compliance_disposal':
        case 'finance_disposal':
        case 'mark_dispute':
          await actOnPawn(value.id, {
            action: selectedAction,
            expectedVersion: value.version,
            details: trimmed,
          });
          break;
        case 'resolve_dispute':
          await actOnPawn(value.id, {
            action: 'resolve_dispute',
            expectedVersion: value.version,
            details: trimmed,
            evidenceIds,
          });
          break;
        case 'title_transfer':
          await actOnPawn(value.id, {
            action: 'title_transfer',
            expectedVersion: value.version,
            details: trimmed,
            evidenceIds,
            ownershipTransferVerified: true,
          });
          break;
      }
      setDetails('');
      setUploadedIds([]);
      setServedAt('');
      setEligibleAt('');
      setIsIdentityVerified(false);
      setIsOwnershipVerified(false);
      setIsNoticeVerified(false);
      setIsTransferVerified(false);
      notify({ tone: 'success', title: 'Đã lưu hồ sơ kiểm soát.' });
      await onChanged();
    });
  };

  return (
    <FormPageSection
      title="Kiểm soát giấy tờ, tranh chấp & phê duyệt quá hạn"
      description="Pháp chế và Tài chính duyệt độc lập sau thông báo hợp lệ. Quá hạn không tự phạt hay thanh lý."
    >
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted dark:text-bodydark">Giấy tờ & quyền sở hữu</dt>
          <dd className="font-medium">
            {governance.identityVerified && governance.ownershipVerified ? 'Đã xác minh' : 'Chưa xác minh'}
          </dd>
        </div>
        <div>
          <dt className="text-muted dark:text-bodydark">Tranh chấp</dt>
          <dd className="font-medium">
            {governance.disputed ? `Đang tranh chấp: ${governance.dispute?.reason ?? ''}` : 'Không có tranh chấp mở'}
          </dd>
        </div>
        {governance.notice ? (
          <div>
            <dt className="text-muted dark:text-bodydark">Thông báo quá hạn</dt>
            <dd>
              Tống đạt {formatDateTime(governance.notice.servedAt)} · Hiệu lực từ{' '}
              {formatDateTime(governance.notice.eligibleAt)}
            </dd>
          </div>
        ) : null}
        {governance.complianceApproval ? (
          <div>
            <dt className="text-muted dark:text-bodydark">Pháp chế duyệt xử lý</dt>
            <dd>
              #{governance.complianceApproval.by} · {formatDateTime(governance.complianceApproval.at)}
            </dd>
          </div>
        ) : null}
        {governance.financeApproval ? (
          <div>
            <dt className="text-muted dark:text-bodydark">Tài chính duyệt đối soát</dt>
            <dd>
              #{governance.financeApproval.by} · {formatDateTime(governance.financeApproval.at)}
            </dd>
          </div>
        ) : null}
        {governance.titleTransfer ? (
          <div>
            <dt className="text-muted dark:text-bodydark">Chuyển quyền sở hữu</dt>
            <dd>
              #{governance.titleTransfer.by} · {formatDateTime(governance.titleTransfer.at)}
            </dd>
          </div>
        ) : null}
      </dl>

      <details className="rounded-control border border-ivory-line p-3 dark:border-strokedark">
        <summary className="inline-flex min-h-11 w-full cursor-pointer items-center text-sm font-semibold">
          Ghi nhận hồ sơ kiểm soát
        </summary>
        <form
          ref={form}
          noValidate
          className="mt-4 flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          {uploadProblem ? <Alert>{uploadProblem}</Alert> : null}
          {problem ? <Alert>{problem}</Alert> : null}

          <SelectField
            label="Thao tác kiểm soát"
            isDisabled={isUploading || isBusy}
            value={selectedAction}
            options={choices.map((key) => ({ value: key, label: ACTION_TITLES[key] }))}
            onValueChange={(next) => {
              if (!next) return;
              setAction(next);
              setUploadedIds([]);
              setIsChecked(false);
            }}
          />

          {selectedAction === 'verify_documents' ? (
            <>
              <ConfirmField
                label="Đã đối chiếu giấy tờ và danh tính khách hàng."
                isChecked={isIdentityVerified}
                hasError={isChecked && !isIdentityVerified}
                onChange={setIsIdentityVerified}
              />
              <ConfirmField
                label="Đã xác minh chủ sở hữu và quyền định đoạt tài sản."
                isChecked={isOwnershipVerified}
                hasError={isChecked && !isOwnershipVerified}
                onChange={setIsOwnershipVerified}
              />
            </>
          ) : null}

          {selectedAction === 'record_notice' ? (
            <>
              <DateTimeField
                label="Thời điểm thông báo đã được tống đạt"
                isRequired
                value={servedAt}
                error={isChecked && !servedAt ? 'Hãy chọn thời điểm tống đạt.' : undefined}
                onValueChange={setServedAt}
              />
              <DateTimeField
                label="Sớm nhất được xử lý theo căn cứ pháp lý"
                isRequired
                value={eligibleAt}
                error={isChecked && !eligibleAt ? 'Hãy chọn thời điểm bắt đầu đủ điều kiện.' : undefined}
                onValueChange={setEligibleAt}
              />
              <ConfirmField
                label="Đã xác minh tính hợp lệ và thời hạn của thông báo."
                isChecked={isNoticeVerified}
                hasError={isChecked && !isNoticeVerified}
                onChange={setIsNoticeVerified}
              />
            </>
          ) : null}

          {selectedAction === 'title_transfer' ? (
            <ConfirmField
              label="Đã hoàn tất chuyển quyền sở hữu có căn cứ pháp lý."
              isChecked={isTransferVerified}
              hasError={isChecked && !isTransferVerified}
              onChange={setIsTransferVerified}
            />
          ) : null}

          {isFileRequired ? (
            <FormField
              label="Giấy tờ và bằng chứng riêng tư"
              isRequired
              hint={`Đã tải ${uploadedIds.length} ảnh (tối thiểu 1 ảnh).`}
              error={isChecked && evidenceIds.length === 0 ? 'Hãy tải lên ít nhất 1 ảnh bằng chứng.' : undefined}
            >
              {(attrs) => (
                <div className="flex flex-col gap-2">
                  <input
                    {...attrs}
                    type="file"
                    multiple
                    accept={PICTURE_ACCEPT}
                    disabled={isUploading || isBusy || uploadedIds.length >= 12}
                    className="block w-full text-sm"
                    onChange={(event) => {
                      void handleUpload(event.target.files).finally(() => {
                        event.target.value = '';
                      });
                    }}
                  />
                  {uploadedIds.length > 0 ? (
                    <ul className="text-xs text-muted dark:text-bodydark">
                      {uploadedIds.map((file) => (
                        <li key={file.id}>{file.name}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              )}
            </FormField>
          ) : null}

          <TextAreaField
            label="Căn cứ / nội dung kiểm tra"
            isRequired
            maxLength={1500}
            value={details}
            error={isChecked && !details.trim() ? 'Hãy nhập căn cứ kiểm tra.' : undefined}
            onValueChange={setDetails}
          />

          <div>
            <Button type="submit" isLoading={isBusy || isUploading}>
              Lưu hồ sơ kiểm soát
            </Button>
          </div>
        </form>
      </details>
    </FormPageSection>
  );
};
