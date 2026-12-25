'use client';

import { useTranslations } from 'next-intl';
import { type ComponentProps, useState } from 'react';
import { ReturnRequestIsland } from '@/features/returns/islands/return-request.island';
import { RETURN_REASONS } from '@/features/returns/return';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { ActionOf } from '../assistant';
import { ActionField, ActionForm, ActionInput, ActionText } from './action-form.island';

const NOTE_MAX = 500;
/** The server wants this much of a reason of the customer's own. */
const REASON_MIN = 10;

interface IOrderActionProps<TKind extends 'cancel_order' | 'return_request'> {
  readonly action: ActionOf<TKind>;
  readonly label: string;
  readonly onDone: (text: string) => void;
}

const OrderLine = ({ action }: Pick<IOrderActionProps<'cancel_order' | 'return_request'>, 'action'>) => {
  const t = useTranslations('assistantActions');
  const { money } = useShopFormat();
  const { orderId, orderTotalVnd } = action;
  return (
    <p>
      {t('order', { id: orderId })}
      {orderTotalVnd === undefined ? '' : ` · ${money(orderTotalVnd)}`}
    </p>
  );
};

/** Cancels as the page of the order does; the words of the customer are the reason when they say enough. */
export const CancelOrderActionIsland = ({ action, label, onDone }: IOrderActionProps<'cancel_order'>) => {
  const t = useTranslations('assistantActions');
  const tCheckout = useTranslations('checkout');
  const { orderId, note = '' } = action;
  return (
    <ActionForm
      label={label}
      onDone={onDone}
      run={async () => {
        const words = note.trim();
        const body = { reason: words.length < REASON_MIN ? 'changed_mind' : 'other', note: words } as const;
        const params = { path: { orderId } };
        const { status } = await answerOf(visitorApi().PUT('/api/v1/orders/{orderId}/cancel', { params, body }));
        // With money or a waybill the shop is asked to do it.
        const isDone = status === 'CANCELLED';
        return { text: isDone ? t('orderCancelled', { id: orderId }) : tCheckout('toastCancelRequested') };
      }}
    >
      <OrderLine action={action} />
      <p className="agent-muted">{t('cancelNote')}</p>
    </ActionForm>
  );
};

/** The ordinary form comes last: a return needs the video of the parcel. */
export const ReturnActionIsland = ({ action, label, onDone }: IOrderActionProps<'return_request'>) => {
  const t = useTranslations('assistantActions');
  const tReturns = useTranslations('returns');
  const { orderId, returnLines } = action;
  const [items, setItems] = useState(action.returnItems);
  const [note, setNote] = useState(action.note ?? '');
  const [request, setRequest] = useState<Pick<ComponentProps<typeof ReturnRequestIsland>, 'order' | 'lines'>>();

  return (
    <>
      <ActionForm
        label={label}
        onDone={onDone}
        run={async () => {
          const params = { params: { path: { orderId } } };
          const [order, { lines }] = await Promise.all([
            answerOf(visitorApi().GET('/api/v1/orders/{orderId}', params)),
            answerOf(visitorApi().GET('/api/v1/returns/orders/{orderId}', params)),
          ]);
          setRequest({ order, lines });
          return undefined;
        }}
      >
        <OrderLine action={action} />
        {items.map((item) => {
          const { orderItemId, quantity, reason } = item;
          const line = returnLines?.find((known) => known.orderItemId === orderItemId);
          const change = (values: Partial<typeof item>): void => {
            setItems(items.map((other) => (other === item ? { ...other, ...values } : other)));
          };
          return (
            <div key={orderItemId}>
              <p>{line?.name ?? t('orderLine', { id: orderItemId })}</p>
              <div className="agent-fields-row">
                <ActionInput
                  label={t('returnQuantity')}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={line?.maxQuantity ?? quantity}
                  value={quantity}
                  required
                  onText={(value) => {
                    change({ quantity: Number(value) });
                  }}
                />
                <ActionField label={tReturns('reason')}>
                  <select
                    value={reason}
                    onChange={(event) => {
                      change({ reason: RETURN_REASONS.find((known) => known === event.target.value) ?? reason });
                    }}
                  >
                    {RETURN_REASONS.map((known) => (
                      <option key={known} value={known}>
                        {tReturns(`reasons.${known}`)}
                      </option>
                    ))}
                  </select>
                </ActionField>
              </div>
            </div>
          );
        })}
        <ActionText label={t('returnNote')} maxLength={NOTE_MAX} value={note} onText={setNote} />
        <p className="agent-muted">{t('returnReview')}</p>
      </ActionForm>
      {request ? (
        <ReturnRequestIsland
          {...request}
          initial={{ lines: items, note }}
          onClose={() => {
            setRequest(undefined);
          }}
          onRequested={() => {
            onDone(t('returnRequested', { id: orderId }));
          }}
        />
      ) : null}
    </>
  );
};
