'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import { useShownProblem } from '@/features/account/use-account-problem';
import { CancelOrderModal } from '@/features/orders/islands/cancel-order.island';
import { needsCancelRequest, orderCode } from '@/features/orders/order';
import { useRequest } from '@/features/requests/use-request';
import { ReturnRequestIsland } from '@/features/returns/islands/return-request.island';
import { Notice } from '@/features/session/components/notice';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { ActionOf } from '../assistant';

interface IOrderActionProps<TKind extends 'cancel_order' | 'return_request'> {
  readonly action: ActionOf<TKind>;
  readonly onDone: (text: string) => void;
}

const useOrderText = ({ orderId, orderTotalVnd }: ActionOf<'cancel_order' | 'return_request'>): string => {
  const t = useTranslations('assistant');
  const { money } = useShopFormat();
  return [t('order', { code: orderCode(orderId) }), orderTotalVnd === undefined ? '' : money(orderTotalVnd)]
    .filter(Boolean)
    .join(' · ');
};

const Loading = ({ error }: { readonly error: unknown }) => {
  const problem = useShownProblem(error);
  return problem === undefined ? (
    <p role="status" className="text-sm text-muted">
      …
    </p>
  ) : (
    <Notice tone="danger">{problem}</Notice>
  );
};

/** Asks for the reason as the page of the order does. */
export const CancelOrderActionIsland = ({ action, onDone }: IOrderActionProps<'cancel_order'>) => {
  const t = useTranslations('assistant');
  const tCancellation = useTranslations('cancellation');
  const { orderId, note } = action;
  const orderText = useOrderText(action);
  const [isOpen, setIsOpen] = useState(false);
  const load = useCallback(async () => {
    const params = { params: { path: { orderId } } };
    const [order, shipments] = await Promise.all([
      answerOf(visitorApi().GET('/api/v1/orders/{orderId}', params)),
      answerOf(visitorApi().GET('/api/v1/orders/{orderId}/shipments', params)),
    ]);
    return { ...order, shipments };
  }, [orderId]);
  const { request, error } = useRequest(load);

  return (
    <div className="space-y-2">
      <p className="text-sm">{orderText}</p>
      {request ? (
        <button
          type="button"
          className="agent-primary"
          onClick={() => {
            setIsOpen(true);
          }}
        >
          {tCancellation(needsCancelRequest(request) ? 'requestButton' : 'button')}
        </button>
      ) : (
        <Loading error={error} />
      )}
      {request && isOpen ? (
        <CancelOrderModal
          order={request}
          initialNote={note}
          onCancelled={({ status }) => {
            const code = orderCode(orderId);
            onDone(t(status === 'CANCELLED' ? 'done.orderCancelled' : 'done.cancelAsked', { code }));
          }}
          onClose={() => {
            setIsOpen(false);
          }}
        />
      ) : null}
    </div>
  );
};

/** Opens the ordinary form, which also asks for the video of the parcel. */
export const ReturnActionIsland = ({ action, onDone }: IOrderActionProps<'return_request'>) => {
  const t = useTranslations('assistant');
  const { orderId, note, returnItems } = action;
  const orderText = useOrderText(action);
  const [isOpen, setIsOpen] = useState(false);
  const load = useCallback(async () => {
    const params = { params: { path: { orderId } } };
    const [order, { lines }] = await Promise.all([
      answerOf(visitorApi().GET('/api/v1/orders/{orderId}', params)),
      answerOf(visitorApi().GET('/api/v1/returns/orders/{orderId}', params)),
    ]);
    return { order, lines };
  }, [orderId]);
  const { request, error } = useRequest(load);

  return (
    <div className="space-y-2">
      <p className="text-sm">{orderText}</p>
      {request ? (
        <button
          type="button"
          className="agent-primary"
          onClick={() => {
            setIsOpen(true);
          }}
        >
          {t('actions.return_request')}
        </button>
      ) : (
        <Loading error={error} />
      )}
      {request && isOpen ? (
        <ReturnRequestIsland
          {...request}
          initial={{ lines: returnItems, note }}
          onClose={() => {
            setIsOpen(false);
          }}
          onRequested={() => {
            onDone(t('done.returnAsked', { code: orderCode(orderId) }));
          }}
        />
      ) : null}
    </div>
  );
};
