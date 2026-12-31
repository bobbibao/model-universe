'use client';

import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { ProductImage } from '@/components/product/product-image';
import { useToast } from '@/components/feedback/toast';
import { useNoticesOf } from '@/features/notices/hooks/use-notices-of';
import { evidenceTypeOf, uploadEvidence } from '@/features/requests/utils/evidence';
import type { IRefundRequest } from '@/features/requests/utils/refund';
import { useSession } from '@/features/session/components/session-provider';
import { type IRequestCalls, useRequests } from '@/features/trade-in/hooks/use-requests';
import { Link } from '@/i18n/navigation';
import { idParam } from '@/lib/utils/search-params';
import { useShopFormat } from '@/hooks/use-shop-format';
import { useShownTime } from '@/hooks/use-shown-time';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import type { Hold, HoldSummary } from '../utils/hold';
import type { HoldDelivery } from './hold-delivery-form';
import { HoldDetail } from './hold-detail';

const DEADLINE_KINDS: ReadonlySet<string> = new Set(['reservation_deadline']);
const HOURS_PER_DAY = 24;
/** Below this width the open hold is under the whole list. */
const NARROW = '(max-width: 1023px)';

interface IOpenProps {
  readonly onOpen: (id: number) => void;
}

const DeadlineNotices = ({ onOpen }: IOpenProps) => {
  const t = useTranslations('reservation');
  const { date } = useShownTime();
  return useNoticesOf(DEADLINE_KINDS).map(({ id, entityId, details: { days, hours, expiresAt } }) =>
    typeof expiresAt === 'string' ? (
      <button
        key={id}
        type="button"
        className="mu-panel mb-3 block w-full p-4 text-left"
        onClick={() => {
          onOpen(entityId);
        }}
      >
        {t('reminder', {
          id: entityId,
          days: Number(days ?? Number(hours ?? 0) / HOURS_PER_DAY),
          date: date(expiresAt),
        })}
      </button>
    ) : null,
  );
};

const NoHolds = () => {
  const t = useTranslations('reservation');
  return (
    <div className="mu-panel p-8">
      <h2 className="text-xl font-bold">{t('empty')}</h2>
      <Link className="mu-button mt-4" href="/cua-hang">
        {t('explore')}
      </Link>
    </div>
  );
};

const HoldCards = ({
  rows,
  selectedId,
  onOpen,
}: IOpenProps & { readonly rows: readonly HoldSummary[]; readonly selectedId: number | undefined }) => {
  const t = useTranslations('reservation');
  const { money } = useShopFormat();
  return (
    <div className="space-y-3">
      {rows.map(({ id, imageUrl, orderId, paidVnd, productName, status, totalVnd }) => (
        <button
          key={id}
          type="button"
          onClick={() => {
            onOpen(id);
          }}
          className={`mu-panel flex w-full gap-4 p-4 text-left ${selectedId === id ? 'ring-2 ring-cyan-500' : ''}`}
        >
          <div className="relative h-20 w-20 shrink-0">
            <ProductImage src={imageUrl} alt="" sizes="80px" className="object-contain" />
          </div>
          <div>
            <span className="mu-eyebrow">
              #{id} · {t(`status.${status}`)}
            </span>
            <h2 className="font-bold">{productName}</h2>
            <p className="mu-note">
              {orderId === null
                ? `${t('paid')}: ${money(paidVnd)} / ${money(totalVnd)}`
                : t('listMovedToOrder', { deposit: money(paidVnd), order: orderId })}
            </p>
          </div>
        </button>
      ))}
    </div>
  );
};

const Workspace = () => {
  const t = useTranslations('reservation');
  const tCommon = useTranslations('common');
  const tRequests = useTranslations('requests');
  const { notify } = useToast();
  const linkedId = idParam(useSearchParams().get('hold') ?? undefined);
  const [isLoaded, setIsLoaded] = useState(false);
  const calls = useMemo<IRequestCalls<HoldSummary, Hold>>(
    () => ({
      list: async () => {
        try {
          return await answerOf(visitorApi().GET('/api/v1/reservations'));
        } finally {
          setIsLoaded(true);
        }
      },
      read: (reservationId) =>
        answerOf(visitorApi().GET('/api/v1/reservations/{reservationId}', { params: { path: { reservationId } } })),
    }),
    [],
  );
  const { rows, selected, isBusy, hasFailed, load, open, refresh, show, step } = useRequests(calls, null);
  const selectedId = selected?.id;
  const retry = (): void => {
    void load();
    if (linkedId !== null && selected === null) void open(linkedId);
  };

  // A hold that was just asked for opens straight away, with how to pay for it.
  useEffect(() => {
    if (linkedId !== null) void open(linkedId);
  }, [linkedId, open]);
  useEffect(() => {
    if (selectedId !== undefined && matchMedia(NARROW).matches)
      document.getElementById('hold-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [selectedId]);

  const stepsOf = ({ id }: Hold) => {
    const params = { path: { reservationId: id } };
    const sendEvidence = (file: File): void => {
      const mimeType = evidenceTypeOf('reservation_payment', file);
      if (!mimeType) {
        notify({ tone: 'danger', title: tRequests('photoOnly') });
        return;
      }
      void step(
        async () => {
          const saved = await uploadEvidence('reservation_payment', file, mimeType);
          const body = { evidenceIds: [saved.id] };
          return answerOf(visitorApi().POST('/api/v1/reservations/{reservationId}/evidence', { params, body }));
        },
        () => t('done.evidence'),
      );
    };
    const askDelivery = (body: HoldDelivery): void => {
      void step(
        () => answerOf(visitorApi().POST('/api/v1/reservations/{reservationId}/delivery', { params, body })),
        () => t('done.delivery'),
      );
    };
    const withdraw = (): void => {
      void step(
        () => answerOf(visitorApi().POST('/api/v1/reservations/{reservationId}/cancel-delivery', { params })),
        () => t('done.cancel-delivery'),
      );
    };
    // A hold without money ends at once; one with a deposit waits for the shop to settle it.
    const cancel = (reason: string): void => {
      void step(
        () => answerOf(visitorApi().POST('/api/v1/reservations/{reservationId}/cancel', { params, body: { reason } })),
        ({ status }) => t(status === 'cancel_requested' ? 'done.cancelRequest' : 'done.cancel'),
      );
    };
    const dispute = (reason: string): void => {
      void step(
        () => answerOf(visitorApi().POST('/api/v1/reservations/{reservationId}/dispute', { params, body: { reason } })),
        () => t('done.dispute'),
      );
    };
    const askRefund = async (body: IRefundRequest, requestKey: string): Promise<void> => {
      await answerOf(
        visitorApi().POST('/api/v1/reservations/{reservationId}/refunds', {
          params: { ...params, header: { 'idempotency-key': requestKey } },
          body,
        }),
      );
      await refresh(id);
    };
    return { sendEvidence, askDelivery, withdraw, cancel, dispute, askRefund };
  };
  const steps = selected ? stepsOf(selected) : null;

  return (
    <>
      <DeadlineNotices onOpen={(id) => void open(id)} />
      {hasFailed && (
        <div className="mu-panel mb-4 space-y-3 p-6" role="alert">
          <p className="text-sm text-danger">{tCommon('error')}</p>
          <button type="button" className="mu-button" onClick={retry}>
            {t('retry')}
          </button>
        </div>
      )}
      {!hasFailed && !isLoaded && rows.length === 0 && (
        <p className="mu-note py-8" role="status">
          {tCommon('loading')}
        </p>
      )}
      {!hasFailed && isLoaded && rows.length === 0 && <NoHolds />}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <HoldCards rows={rows} selectedId={selectedId} onOpen={(id) => void open(id)} />
        {selected && steps && (
          <HoldDetail
            hold={selected}
            isBusy={isBusy}
            onChange={(hold) => {
              show(hold);
              void load();
            }}
            onEvidence={steps.sendEvidence}
            onDelivery={steps.askDelivery}
            onWithdraw={steps.withdraw}
            onCancel={steps.cancel}
            onDispute={steps.dispute}
            onRefund={steps.askRefund}
          />
        )}
      </div>
    </>
  );
};

export interface IHoldWorkspaceProps {
  /** For who is not signed in. */
  readonly guest: ReactNode;
}

/** The holds of a customer, and the open one with everything they can do about it. */
export const HoldWorkspace = ({ guest }: IHoldWorkspaceProps) => {
  const tCommon = useTranslations('common');
  const { account, status } = useSession();
  if (status === 'loading')
    return (
      <p className="mu-note py-8" role="status">
        {tCommon('loading')}
      </p>
    );
  // Another person in the same tab starts with empty forms.
  return account ? <Workspace key={account.id} /> : guest;
};
