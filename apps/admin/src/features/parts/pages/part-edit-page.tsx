import { Button, ConfirmDialog, FormPage, FormPageSection, Money, Tabs, useToast } from '@mu/ui';
import { useRef, useState } from 'react';
import { Link, type LoaderFunctionArgs, useLoaderData, useOutletContext, useRevalidator } from 'react-router';
import { useUnsavedGuard } from '../../../hooks/use-unsaved-guard';
import { useWrite } from '../../../hooks/use-write';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useRescueFocus, useReturnFocus } from '../../../lib/focus/focus-management';
import { PicturesField } from '../../products/components/pictures-field';
import { uploadPictures } from '../../products/utils/pictures';
import { type IAdminSession, loadSession, partRightsOf, type PartRights } from '../../session/utils/session';
import { MovementTable } from '../components/movement-table';
import { PartFields } from '../components/part-fields';
import { PartHistory } from '../components/part-history';
import { PartProblems } from '../components/part-problems';
import { PartStatusBadge } from '../components/part-status';
import { StockModal, type StockWork } from '../components/stock-modal';
import { usePartErrors } from '../hooks/use-part-errors';
import {
  loadPartCategories,
  loadPartConditions,
  type Part,
  type PartCategory,
  type PartCondition,
} from '../utils/part';
import { draftOf, editRequestOf, errorsOf, picturesOfPart } from '../utils/part-draft';
import { recordId } from '../../../lib/api/record-id';

const PATH = '/api/v1/admin/parts/{partId}';
const LATEST = 20;

export const loader = async ({ params, request }: LoaderFunctionArgs) => {
  const partId = recordId(params.partId);
  const session = await loadSession({ request });
  const path = { partId };
  const [part, categories, conditions, movements, history] = await Promise.all([
    shopApi.GET(PATH, { params: { path } }),
    loadPartCategories(),
    loadPartConditions(),
    shopApi.GET('/api/v1/admin/part-stock/movements', { params: { query: { partId, perPage: LATEST } } }),
    session && partRightsOf(session).isManager
      ? shopApi.GET('/api/v1/admin/parts/{partId}/history', { params: { path, query: { perPage: LATEST } } })
      : null,
  ]);
  return {
    ...{ part: bodyOf(part), categories, conditions, movements: bodyOf(movements).items },
    history: history && bodyOf(history).items,
  };
};

export const Page = () => {
  const { part, categories, conditions, movements, history } = useLoaderData<typeof loader>();
  const rights = partRightsOf(useOutletContext<IAdminSession>());
  const { revalidate } = useRevalidator();
  return (
    <div className="flex flex-col gap-4">
      <PartEditor key={part.id} part={part} categories={categories} conditions={conditions} rights={rights} />
      <Tabs
        listLabel="Kho và lịch sử"
        defaultValue="stock"
        items={[
          {
            value: 'stock',
            label: `Tồn kho (${part.stock.available})`,
            content: (
              <div className="flex flex-col gap-4">
                <PartStock part={part} rights={rights} onChanged={revalidate} />
                <MovementTable movements={movements} canSeeCosts={rights.canSeeCosts} />
              </div>
            ),
          },
          ...(history
            ? [
                {
                  value: 'history',
                  label: 'Lịch sử thay đổi',
                  content: <PartHistory entries={history} categories={categories} conditions={conditions} />,
                },
              ]
            : []),
        ]}
      />
    </div>
  );
};

const WORK = [
  ['receive', 'Nhập kho', 'canMoveStock'],
  ['issue', 'Xuất kho', 'canMoveStock'],
  ['count', 'Kiểm kho', 'canCount'],
] as const satisfies readonly (readonly [StockWork, string, keyof PartRights])[];

const PartStock = ({
  part,
  rights,
  onChanged,
}: {
  readonly part: Part;
  readonly rights: PartRights;
  readonly onChanged: () => Promise<void>;
}) => {
  const section = useRef<HTMLElement>(null);
  const [work, setWork] = useState<StockWork>();
  useReturnFocus(work !== undefined, section);
  const { available, held, physical } = part.stock;
  return (
    <FormPageSection
      ref={section}
      title="Tồn kho"
      description="Đơn hàng tự trừ và trả lại số này."
      actions={WORK.filter(([, , right]) => rights[right]).map(([key, label]) => (
        <Button
          key={key}
          variant="secondary"
          size="sm"
          onClick={() => {
            setWork(key);
          }}
        >
          {label}
        </Button>
      ))}
    >
      <dl className="facts">
        {[
          ['Sẵn bán', available],
          ['Đang trong đơn', held],
          ['Thực tế trong kho', physical],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-muted dark:text-bodydark">{label}</dt>
            <dd className="text-lg font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {work ? (
        <StockModal
          work={work}
          part={part}
          onClose={() => {
            setWork(undefined);
          }}
          onDone={onChanged}
        />
      ) : null}
    </FormPageSection>
  );
};

interface IPartEditorProps {
  readonly part: Part;
  readonly categories: readonly PartCategory[];
  readonly conditions: readonly PartCondition[];
  readonly rights: PartRights;
}

const PartEditor = ({ part, categories, conditions, rights }: IPartEditorProps) => {
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const page = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(() => draftOf(part));
  const [pictures, setPictures] = useState(() => picturesOfPart(part));
  const [isPublishing, setIsPublishing] = useState(false);
  useReturnFocus(isPublishing, page);

  const bodyOfForm = (form: typeof draft, shown: typeof pictures): string =>
    JSON.stringify([form, shown.main?.url, shown.gallery.map(({ url }) => url)]);
  const hasChanges = bodyOfForm(draft, pictures) !== bodyOfForm(draftOf(part), picturesOfPart(part));
  const armFocus = useRescueFocus(page, `${part.version}:${String(hasChanges)}`);
  const guard = useUnsavedGuard(hasChanges);
  const errors = usePartErrors(errorsOf(draft, pictures, conditions));
  const canSave = rights.canPrepare;

  const reset = (from: Part): void => {
    setDraft(draftOf(from));
    setPictures(picturesOfPart(from));
    errors.reset();
  };

  const save = async (): Promise<void> => {
    const edit = async (): Promise<void> => {
      const { main, gallery } = pictures;
      const all = await uploadPictures(main ? [main, ...gallery] : gallery, 'parts');
      const uploaded = main ? { main: all[0] ?? null, gallery: all.slice(1) } : { main, gallery: all };
      setPictures(uploaded);
      const body = editRequestOf(part, draft, uploaded);
      const saved = bodyOf(await shopApi.PUT(PATH, { params: { path: { partId: part.id } }, body }));
      armFocus();
      await revalidate();
      reset(saved);
      notify({ tone: 'success', title: 'Đã lưu thay đổi.' });
    };
    await write(() => errors.send(edit));
  };

  const check = async (): Promise<void> => {
    if (!errors.check()) return;
    if (draft.status === 'selling' && part.status !== 'selling') setIsPublishing(true);
    else await save();
  };

  return (
    <>
      <FormPage
        ref={page}
        title={part.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {part.sku} · Đã bán {part.sold}
            <PartStatusBadge status={part.shownStatus} />
          </span>
        }
        actions={
          <Button asChild variant="ghost">
            <Link to="/parts">Về danh sách</Link>
          </Button>
        }
        isSubmitting={isBusy}
        statusText={hasChanges ? 'Có thay đổi chưa lưu.' : 'Mọi thay đổi đã được lưu.'}
        footerActions={
          canSave ? (
            <>
              <Button
                variant="ghost"
                disabled={!hasChanges || isBusy}
                onClick={() => {
                  reset(part);
                }}
              >
                Hủy thay đổi
              </Button>
              <Button type="submit" isLoading={isBusy} disabled={!hasChanges}>
                Lưu thay đổi
              </Button>
            </>
          ) : undefined
        }
        onSubmit={(event) => {
          event.preventDefault();
          void check();
        }}
      >
        <PartProblems
          ref={errors.summary}
          errors={errors.shown}
          draft={draft}
          pictures={pictures}
          problem={errors.general(problem)}
        />
        <fieldset disabled={isBusy || !canSave} className="flex min-w-0 flex-col gap-4">
          <PartFields
            draft={draft}
            errors={errors.shown}
            categories={categories}
            conditions={conditions}
            rights={rights}
            savedStatus={part.status}
            isSkuFixed={part.isSkuFixed}
            pictures={
              <PicturesField
                pictures={pictures}
                onChange={(next) => {
                  errors.forget(['picture']);
                  setPictures(next);
                }}
                error={errors.shown.picture}
                isDisabled={!canSave}
              />
            }
            figures={
              rights.canSeeCosts ? (
                <dl className="divide-y divide-mist-line rounded-2xl bg-mist-veil px-4 py-1.5 text-sm">
                  <Figure label="Khách trả lúc này" amountVnd={part.salePriceVnd} />
                  <Figure label="Giá vốn lần nhập gần nhất" amountVnd={part.costVnd} />
                  {rights.isManager ? (
                    <Figure label="Lãi gộp một món" amountVnd={part.profit?.grossProfitVnd ?? null}>
                      {part.profit?.marginBps == null
                        ? ''
                        : ` (${(part.profit.marginBps / 100).toLocaleString('vi')}%)`}
                    </Figure>
                  ) : null}
                </dl>
              ) : undefined
            }
            onChange={(change) => {
              errors.forget(Object.keys(change));
              setDraft((current) => ({ ...current, ...change }));
            }}
          />
        </fieldset>
      </FormPage>
      <ConfirmDialog
        isOpen={isPublishing}
        onOpenChange={() => {
          setIsPublishing(false);
        }}
        title={`Đăng bán ${draft.name.trim()}?`}
        description="Khách sẽ thấy đồ lẻ này trên cửa hàng ngay sau khi lưu."
        confirmLabel="Lưu và đăng bán"
        onConfirm={save}
      />
      {guard.question}
    </>
  );
};

const Figure = ({
  label,
  amountVnd,
  children,
}: {
  readonly label: string;
  readonly amountVnd: number | null;
  readonly children?: string;
}) => (
  <div className="flex items-baseline justify-between gap-2 py-1.5">
    <dt className="text-xs text-muted dark:text-bodydark">{label}</dt>
    <dd className="font-semibold">
      {amountVnd === null ? 'Chưa có' : <Money amountVnd={amountVnd} size="sm" />}
      {children}
    </dd>
  </div>
);
