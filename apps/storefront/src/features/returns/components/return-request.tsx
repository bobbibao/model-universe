import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useRef, useState } from 'react';
import { Modal } from '@/components/dialogs/modal';
import { useToast } from '@/components/feedback/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { type Order, orderCode } from '@/features/orders/utils/order';
import { evidenceTypes, isVideo } from '@/features/requests/utils/evidence';
import { type Evidence, useEvidence } from '@/features/requests/hooks/use-evidence';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { type OrderReturns, RETURN_REASONS, type ReturnReason } from '../utils/return';

const NOTE_MAX = 1000;
const MAX_FILES = 12;
const INPUT =
  'w-full rounded border-[1.5px] border-stroke bg-transparent px-4 py-3 text-black outline-none transition focus:border-brand-hover disabled:cursor-default disabled:bg-whiter dark:border-form-strokedark dark:bg-form-input dark:text-white dark:focus:border-brand-hover';

interface IWantedLine {
  readonly quantity: number;
  readonly reason: ReturnReason | undefined;
}
const NOT_WANTED: IWantedLine = { quantity: 0, reason: undefined };
type Wanted = Readonly<Record<number, IWantedLine>>;

interface IReturnWish extends IWantedLine {
  readonly orderItemId: number;
}

interface ILineProps {
  readonly name: string;
  readonly max: number;
  readonly line: IWantedLine;
  readonly onChange: (change: Partial<IWantedLine>) => void;
}

/** One product of the order: how many go back and why. */
const Line = ({ name, max, line: { quantity, reason }, onChange }: ILineProps) => {
  const t = useTranslations('returns');
  return (
    <div className="rounded border border-stroke p-3 dark:border-strokedark">
      <p className="font-medium">{name}</p>
      {max === 0 ? (
        <p className="text-sm text-body">{t('allRequested')}</p>
      ) : (
        <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-sm">
            {t('quantity', { max })}
            <select
              className={`${INPUT} mt-1 !py-2`}
              value={quantity}
              onChange={(event) => {
                onChange({ quantity: Number(event.target.value) });
              }}
            >
              {Array.from({ length: max + 1 }, (_, count) => (
                <option key={count} value={count}>
                  {count === 0 ? t('noReturn') : count}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            {t('reason')}
            <select
              className={`${INPUT} mt-1 !py-2`}
              value={reason ?? ''}
              disabled={quantity === 0}
              onChange={(event) => {
                onChange({ reason: RETURN_REASONS.find((each) => each === event.target.value) });
              }}
            >
              <option value="">{t('chooseReason')}</option>
              {RETURN_REASONS.map((value) => (
                <option key={value} value={value}>
                  {t(`reasons.${value}`)}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
    </div>
  );
};

/** The video of opening the parcel, and photos. A file goes up as soon as it is chosen. */
const EvidenceFiles = ({ evidence }: { readonly evidence: Evidence }) => {
  const t = useTranslations('returns');
  const tCommon = useTranslations('common');
  const { purpose, files, isUploading, add, remove } = evidence;
  return (
    <>
      <label className="mu-field">
        {t('evidence')}
        <input
          type="file"
          accept={evidenceTypes(purpose).join(',')}
          disabled={isUploading || files.length >= MAX_FILES}
          onChange={(event) => {
            const input = event.target;
            const file = input.files?.[0];
            if (file)
              void add(file).finally(() => {
                // The same file can be chosen again.
                input.value = '';
              });
          }}
        />
      </label>
      <p className="mu-note">{t('evidenceNote')}</p>
      <p className="return-owner-note">{t('ownerNote')}</p>
      {isUploading && (
        <p className="mu-note" role="status">
          {tCommon('processing')}
        </p>
      )}
      {files.map(({ id, name, mimeType }) => (
        <p className="mu-note flex items-center gap-2" key={id}>
          <span className="min-w-0 break-all">
            {name}
            {isVideo(mimeType) ? ' · video' : ''}
          </span>
          <button
            type="button"
            className="shrink-0 underline"
            aria-label={t('removeEvidence', { name })}
            onClick={() => {
              remove(id);
            }}
          >
            {tCommon('remove')}
          </button>
        </p>
      ))}
    </>
  );
};

/** The lines as the server takes them, or the text of what is missing. */
const toLines = (wanted: Wanted, hasVideo: boolean) => {
  const chosen = Object.entries(wanted).filter(([, { quantity }]) => quantity > 0);
  const lines = chosen.flatMap(([orderItemId, { quantity, reason }]) =>
    reason ? [{ orderItemId: Number(orderItemId), quantity, reason }] : [],
  );
  if (chosen.length === 0) return 'selectLine';
  if (lines.length < chosen.length) return 'selectReasons';
  return hasVideo ? lines : 'videoRequired';
};

export interface IReturnRequestProps {
  readonly order: Order;
  readonly lines: OrderReturns['lines'];
  /** What the customer said already. */
  readonly initial?: { readonly lines: readonly IReturnWish[]; readonly note?: string | undefined } | undefined;
  readonly onClose: () => void;
  readonly onRequested: () => void;
}

/** What goes back and why, with the video of opening the parcel. */
export const ReturnRequest = ({ order, lines, initial, onClose, onRequested }: IReturnRequestProps) => {
  const t = useTranslations('returns');
  const tCommon = useTranslations('common');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [wanted, setWanted] = useState<Wanted>(() =>
    Object.fromEntries((initial?.lines ?? []).map(({ orderItemId, ...line }) => [orderItemId, line])),
  );
  const [note, setNote] = useState(initial?.note ?? '');
  const [problem, setProblem] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);
  const busy = useRef(false);
  const evidence = useEvidence('return', () => {
    setProblem(undefined);
  });

  const send = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    if (busy.current || evidence.isUploading) return;
    const complete = toLines(
      wanted,
      evidence.files.some(({ mimeType }) => isVideo(mimeType)),
    );
    if (typeof complete === 'string') {
      setProblem(t(complete));
      return;
    }
    busy.current = true;
    setIsBusy(true);
    try {
      const body = { orderId: order.id, lines: complete, note: note.trim() || null, evidenceIds: evidence.ids };
      await answerOf(visitorApi().POST('/api/v1/returns', { body }));
      notify({ tone: 'success', title: t('toastCreated') });
      onRequested();
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
      busy.current = false;
      setIsBusy(false);
    }
  };

  const close = (): void => {
    if (!isBusy && !evidence.isUploading) onClose();
  };

  const shownProblem = problem ?? evidence.problem;
  return (
    <Modal title={t('requestTitle', { id: orderCode(order.id) })} onClose={close} size="lg">
      <form onSubmit={(event) => void send(event)} className="flex flex-col gap-4">
        <p className="text-sm text-body">{t('intro')}</p>
        {order.items.map(({ id, productName }) => (
          <Line
            key={id}
            name={productName}
            max={lines.find(({ orderItemId }) => orderItemId === id)?.returnable ?? 0}
            line={wanted[id] ?? NOT_WANTED}
            onChange={(change) => {
              setProblem(undefined);
              setWanted((current) => ({ ...current, [id]: { ...(current[id] ?? NOT_WANTED), ...change } }));
            }}
          />
        ))}
        <label className="text-sm">
          {t('note')}
          <textarea
            rows={3}
            maxLength={NOTE_MAX}
            className={`${INPUT} mt-1`}
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
            }}
          />
        </label>
        <EvidenceFiles evidence={evidence} />
        {shownProblem !== undefined && (
          <p className="text-sm text-danger" role="alert">
            {shownProblem}
          </p>
        )}
        <div className="flex justify-end gap-3">
          <button
            type="button"
            disabled={isBusy || evidence.isUploading}
            onClick={close}
            className="rounded-md px-4 py-2 font-medium text-body hover:underline disabled:opacity-60"
          >
            {tCommon('cancel')}
          </button>
          <button
            type="submit"
            disabled={isBusy || evidence.isUploading}
            className="rounded-md bg-brand px-4 py-2 font-semibold text-brand-ink hover:bg-brand-hover disabled:opacity-60"
          >
            {tCommon(isBusy ? 'processing' : 'submit')}
          </button>
        </div>
      </form>
    </Modal>
  );
};
