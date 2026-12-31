import { Badge, Button, ConfirmDialog, FormPage, FormPageSection, formatDateTime, formatVnd, useToast } from '@mu/ui';
import { useRef, useState } from 'react';
import { Link, useLoaderData, useLocation, useNavigate, useRevalidator } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { DateTimeField, MoneyField, SelectField, TextField } from '../../../components/forms/fields';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { useUnsavedGuard } from '../../../hooks/use-unsaved-guard';
import { problemMessage } from '../../../lib/api/api-problem';
import { useWrite } from '../../../hooks/use-write';
import { CopySuggestionModal } from '../components/copy-suggestion-modal';
import {
  type Asset,
  type Channel,
  CHANNELS,
  type Draft,
  draftPath,
  DRAFTS_PATH,
  type DraftStep,
  errorsOf,
  type IDraftForm,
  LIMITS,
  loadDraftPage,
  mediaChoicesOf,
  missingOf,
  moveDraft,
  requestOf,
  saveDraft,
  statusOf,
  totalVndOf,
  withChannel,
  withProducts,
} from '../utils/draft';
import { DraftMedia } from '../components/draft-media';
import { DraftPreview } from '../components/draft-preview';
import { DraftProducts } from '../components/draft-products';
import { DraftTexts } from '../components/draft-texts';
import { MarketingStatusBadge } from '../components/marketing-status';

export { loadDraftPage as loader };

const CHANNEL_OPTIONS = (Object.keys(CHANNELS) as Channel[]).map((value) => ({ value, label: CHANNELS[value] }));
const OBJECTIVES = [
  { value: 'traffic', label: 'Lượt truy cập' },
  { value: 'conversions', label: 'Đơn hàng' },
] as const;

const DONE: Readonly<Record<DraftStep, string>> = {
  publish: 'Đã gửi chiến dịch.',
  activate: 'Đã bật quảng cáo.',
  pause: 'Đã tạm dừng quảng cáo.',
  end: 'Đã kết thúc chiến dịch.',
};

interface IQuestion {
  readonly title: string;
  readonly description: string;
  readonly label: string;
}

const questionOf = (step: DraftStep, form: IDraftForm): IQuestion => {
  const total = formatVnd(totalVndOf(form));
  switch (step) {
    case 'publish':
      if (form.channel !== 'facebook')
        return {
          title: 'Tạo quảng cáo này?',
          description: `Tổng ngân sách ${total}. Quảng cáo được tạo ở trạng thái tạm dừng; bạn bật chạy sau khi kiểm tra.`,
          label: 'Tạo quảng cáo',
        };
      return form.plannedAt
        ? {
            title: 'Hẹn giờ đăng bài này?',
            description: `Bài sẽ được đăng lên Facebook lúc ${formatDateTime(`${form.plannedAt}:00+07:00`)}.`,
            label: 'Hẹn giờ đăng',
          }
        : {
            title: 'Đăng bài này?',
            description: 'Bài sẽ xuất hiện trên Facebook của cửa hàng ngay sau khi xác nhận.',
            label: 'Đăng bài',
          };
    case 'activate':
      return {
        title: 'Bật chạy quảng cáo?',
        description: `Từ lúc này quảng cáo tốn tiền: ${formatVnd(form.dailyBudgetVnd ?? 0)} mỗi ngày, tổng ${total}.`,
        label: 'Bật quảng cáo',
      };
    case 'pause':
      return { title: 'Tạm dừng quảng cáo?', description: 'Quảng cáo sẽ ngừng phân phối.', label: 'Tạm dừng' };
    case 'end':
      return {
        title: 'Kết thúc chiến dịch?',
        description:
          'Quảng cáo dừng hẳn, ngân sách chưa dùng được giải phóng, bài chưa đến giờ đăng bị hủy. Bài đã đăng vẫn ở trên Facebook.',
        label: 'Kết thúc chiến dịch',
      };
  }
};

interface ISentActionsProps {
  readonly draft: Draft;
  readonly onStep: (step: DraftStep) => void;
}

const SentActions = ({ draft, onStep }: ISentActionsProps) => (
  <>
    <Button variant="secondary" asChild>
      <Link to={`${DRAFTS_PATH}/new?from=${draft.id}`}>Tạo bản sao</Link>
    </Button>
    {draft.campaignStatus === 'ended' ? null : (
      <Button
        variant="secondary"
        className="text-danger"
        onClick={() => {
          onStep('end');
        }}
      >
        Kết thúc
      </Button>
    )}
    {draft.adStatus === 'active' ? (
      <Button
        variant="secondary"
        onClick={() => {
          onStep('pause');
        }}
      >
        Tạm dừng
      </Button>
    ) : null}
    {draft.adStatus === 'paused' && draft.campaignStatus !== 'ended' ? (
      <Button
        onClick={() => {
          onStep('activate');
        }}
      >
        Bật quảng cáo
      </Button>
    ) : null}
  </>
);

type LoadedDraftPage = Awaited<ReturnType<typeof loadDraftPage>>;

const DraftEditor = ({ loaded }: { readonly loaded: LoadedDraftPage }) => {
  const { draft, start } = loaded;
  const navigate = useNavigate();
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const fields = useRef<HTMLFieldSetElement>(null);
  const [form, setForm] = useState(start);
  const [saved, setSaved] = useState(start);
  const [uploaded, setUploaded] = useState<readonly Asset[]>([]);
  const [isChecked, setIsChecked] = useState(false);
  const [missing, setMissing] = useState<readonly string[]>([]);
  const [step, setStep] = useState<DraftStep>();
  const [isSuggesting, setIsSuggesting] = useState(false);
  /** A new draft was saved, but could not be sent: its own page tells why. */
  const { state: arrivedWith } = useLocation() as { readonly state: unknown };
  const [arrivedProblem, setArrivedProblem] = useState<string | undefined>(() =>
    typeof arrivedWith === 'string' ? arrivedWith : undefined,
  );

  const isSent = draft?.status === 'submitted';
  const isChanged = form !== saved;
  const { question, release } = useUnsavedGuard(isChanged && !isSent);
  const known = new Set(loaded.options.assets.map(({ id }) => id));
  const options = {
    ...loaded.options,
    assets: [...uploaded.filter(({ id }) => !known.has(id)), ...loaded.options.assets],
  };
  const choices = mediaChoicesOf(options, form);
  const chosenMedia = form.mediaKeys.flatMap((key) => choices.find((choice) => choice.key === key) ?? []);
  const isPost = form.channel === 'facebook';
  const mode = options.modes[form.channel];
  const errors = errorsOf(form);
  const shown = isChecked ? errors : {};
  const shownProblem = problem ?? arrivedProblem;

  const change = (next: Partial<IDraftForm>): void => {
    setForm((current) => ({ ...current, ...next }));
    setMissing([]);
  };
  const isValid = (): boolean => {
    setIsChecked(true);
    if (Object.keys(errors).length === 0) return true;
    focusFirstError(fields);
    return false;
  };
  const store = async (): Promise<Draft> => {
    const body = requestOf(form);
    const kept = await saveDraft(draft?.id, body, headersFor([draft?.id, body]));
    setSaved(form);
    return kept;
  };

  const save = async (): Promise<void> => {
    if (!isValid()) return;
    setArrivedProblem(undefined);
    await write(async () => {
      const { id } = await store();
      notify({ tone: 'success', title: 'Đã lưu bản nháp.' });
      if (draft) return;
      release();
      await navigate(draftPath(id), { replace: true });
    });
  };

  const askToPublish = (): void => {
    const lacking = missingOf(form, Date.now());
    setMissing(lacking);
    if (isValid() && lacking.length === 0) setStep('publish');
  };

  const publish = async (): Promise<void> => {
    setArrivedProblem(undefined);
    await write(async () => {
      const kept = draft && !isChanged ? draft : await store();
      let refusal: string | undefined;
      try {
        await moveDraft(kept.id, 'publish', headersFor([kept.id, 'publish']));
        notify({ tone: 'success', title: DONE.publish });
      } catch (error) {
        if (draft) throw error;
        refusal = problemMessage(error);
      }
      if (draft) {
        await revalidate();
        return;
      }
      release();
      await navigate(draftPath(kept.id), { replace: true, state: refusal });
    });
  };

  const move = async (wanted: DraftStep): Promise<void> => {
    if (wanted === 'publish') {
      await publish();
      return;
    }
    if (!draft) return;
    setArrivedProblem(undefined);
    await write(async () => {
      await moveDraft(draft.id, wanted, headersFor([draft.id, wanted]));
      await revalidate();
      notify({ tone: 'success', title: DONE[wanted] });
    });
  };

  const asked = step && questionOf(step, form);
  return (
    <FormPage
      title={isSent ? form.name : draft ? 'Sửa bản nháp' : 'Chiến dịch mới'}
      subtitle={
        <span className="flex flex-wrap items-center gap-2">
          {draft ? <MarketingStatusBadge status={statusOf(draft)} /> : null}
          {mode === 'fake' ? <Badge tone="warning">Chế độ mô phỏng, không gửi lên nền tảng thật</Badge> : null}
          {mode === 'off' ? <Badge tone="danger">Kênh này chưa được kết nối</Badge> : null}
        </span>
      }
      actions={
        <Button variant="ghost" asChild>
          <Link to={DRAFTS_PATH}>Về danh sách</Link>
        </Button>
      }
      banner={
        shownProblem !== undefined || missing.length > 0 ? (
          <Alert>
            {shownProblem}
            {missing.length > 0 ? (
              <>
                Trước khi gửi, hãy:
                <ul className="mt-1 list-disc pl-5">
                  {missing.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </>
            ) : null}
          </Alert>
        ) : undefined
      }
      aside={<DraftPreview form={form} media={chosenMedia} />}
      asideAriaLabel="Xem trước"
      statusText={!isSent && isChanged ? 'Có thay đổi chưa lưu' : undefined}
      footerActions={
        draft && isSent ? (
          <SentActions draft={draft} onStep={setStep} />
        ) : (
          <>
            <Button variant="secondary" isLoading={isBusy} onClick={() => void save()}>
              Lưu bản nháp
            </Button>
            <Button disabled={isBusy || mode === 'off'} onClick={askToPublish}>
              {isPost ? (form.plannedAt ? 'Hẹn giờ đăng' : 'Đăng bài') : 'Tạo quảng cáo'}
            </Button>
          </>
        )
      }
    >
      <fieldset ref={fields} disabled={isSent || isBusy} className="flex min-w-0 flex-col gap-6">
        <legend className="sr-only">Nội dung chiến dịch</legend>
        <FormPageSection title="Chiến dịch">
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              className="sm:col-span-2"
              label="Tên chiến dịch"
              isRequired
              maxLength={LIMITS.name}
              value={form.name}
              error={shown.name}
              onValueChange={(name) => {
                change({ name });
              }}
            />
            <SelectField
              label="Kênh"
              value={form.channel}
              options={CHANNEL_OPTIONS}
              isDisabled={isSent}
              onValueChange={(channel) => {
                if (channel) change(withChannel(options, form, channel));
              }}
            />
            {isPost ? null : (
              <SelectField
                label="Mục tiêu"
                value={form.objective}
                options={OBJECTIVES}
                isDisabled={isSent}
                onValueChange={(objective) => {
                  if (objective) change({ objective });
                }}
              />
            )}
          </div>
        </FormPageSection>
        {isSent ? null : (
          <DraftProducts
            products={options.products}
            skus={form.skus}
            onChange={(skus) => {
              change(withProducts(options, form, skus));
            }}
          />
        )}
        {isSent || form.channel === 'google' ? null : (
          <DraftMedia
            choices={choices}
            mediaKeys={form.mediaKeys}
            isVideo={form.channel === 'tiktok'}
            canTakeMany={isPost}
            onChange={(mediaKeys) => {
              change({ mediaKeys: [...mediaKeys] });
            }}
            onUpload={(assets) => {
              setUploaded((current) => [...assets, ...current]);
              const keys = assets.map(({ id }) => `asset:${id}`);
              setForm((current) => ({
                ...current,
                mediaKeys: isPost ? [...current.mediaKeys, ...keys] : keys.slice(0, 1),
              }));
              setMissing([]);
            }}
          />
        )}
        <DraftTexts
          form={form}
          errors={shown}
          onChange={change}
          onSuggest={() => {
            setIsSuggesting(true);
          }}
        />
        <FormPageSection title={isPost ? 'Đường dẫn và lịch đăng' : 'Đường dẫn, lịch và ngân sách'}>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              className="sm:col-span-2"
              label="Trang trong cửa hàng mà khách sẽ mở"
              maxLength={LIMITS.linkPath}
              value={form.linkPath}
              error={shown.linkPath}
              onValueChange={(linkPath) => {
                change({ linkPath });
              }}
            />
            <DateTimeField
              className="sm:col-span-2"
              label={isPost ? 'Hẹn giờ đăng' : 'Bắt đầu chạy'}
              hint={isPost ? 'Để trống để đăng ngay.' : 'Để trống để chạy ngay khi bật.'}
              value={form.plannedAt}
              onValueChange={(plannedAt) => {
                change({ plannedAt });
              }}
            />
            {isPost ? null : (
              <>
                <MoneyField
                  label="Ngân sách mỗi ngày"
                  valueVnd={form.dailyBudgetVnd}
                  error={shown.dailyBudgetVnd}
                  onValueVndChange={(dailyBudgetVnd) => {
                    change({ dailyBudgetVnd });
                  }}
                />
                <TextField
                  label="Số ngày"
                  inputMode="numeric"
                  value={form.durationDays}
                  error={shown.durationDays}
                  onValueChange={(durationDays) => {
                    change({ durationDays });
                  }}
                />
              </>
            )}
          </div>
        </FormPageSection>
      </fieldset>
      {isSuggesting ? (
        <CopySuggestionModal
          form={form}
          products={options.products.filter(({ sku }) => form.skus.includes(sku))}
          onChange={change}
          onClose={() => {
            setIsSuggesting(false);
          }}
        />
      ) : null}
      {step && asked ? (
        <ConfirmDialog
          isOpen
          onOpenChange={() => {
            setStep(undefined);
          }}
          tone={step === 'end' ? 'danger' : 'brand'}
          title={asked.title}
          description={asked.description}
          confirmLabel={asked.label}
          onConfirm={() => move(step)}
        />
      ) : null}
      {question}
    </FormPage>
  );
};

/** Writes a post or an ad, sends it, and controls it afterwards. */
export const Page = () => {
  const loaded = useLoaderData<typeof loadDraftPage>();
  const { search } = useLocation();
  const source = new URLSearchParams(search).get('from') ?? '';
  return <DraftEditor key={`${loaded.draft?.id ?? 'new'}:${source}`} loaded={loaded} />;
};
