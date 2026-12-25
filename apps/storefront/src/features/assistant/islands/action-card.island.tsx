'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, type SyntheticEvent, useState } from 'react';
import { TextField } from '@/components/text-field';
import { AccountGateIsland } from '@/features/account/islands/account-gate.island';
import { ProfileFormIsland } from '@/features/account/islands/profile-card.island';
import { useSending } from '@/features/account/use-sending';
import { countOf, MAX_LINE_QUANTITY } from '@/features/bag/bag';
import { useBag } from '@/features/bag/use-bag';
import { bagPathWith, useVoucherCheck } from '@/features/checkout/use-voucher-check';
import { ReviewDialogIsland } from '@/features/reviews/islands/review-sheet.island';
import { useWishlist } from '@/features/saved/islands/saved-products.island';
import { Notice } from '@/features/session/components/notice';
import { stopBrowserPush } from '@/features/notices/browser-push';
import { useSession } from '@/features/session/islands/session-provider.island';
import { signInPath } from '@/features/session/return-path';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { ActionOf, AssistantAction } from '../assistant';
import { useAssistant } from './assistant-provider.island';
import { ContactActionIsland } from './contact-action.island';
import { CancelOrderActionIsland, ReturnActionIsland } from './order-actions.island';

const CODE_MAX = 80;

const NEEDS_ACCOUNT: ReadonlySet<AssistantAction['kind']> = new Set([
  'wishlist_add',
  'wishlist_remove',
  'apply_coupon',
  'review',
  'cancel_order',
  'return_request',
  'update_profile',
  'checkout',
  'logout',
] as const);

interface IActionProps<TKind extends AssistantAction['kind']> {
  readonly action: ActionOf<TKind>;
  readonly onDone: (text: string) => void;
}

interface IConfirmProps {
  readonly label: string;
  readonly isDisabled?: boolean | undefined;
  /** Does it, and answers what the conversation says about it; `undefined` when it did not happen. */
  readonly run: () => Promise<string | undefined> | string | undefined;
  readonly onDone: (text: string) => void;
  readonly children?: ReactNode;
}

/** A proposal that one press confirms. */
const Confirm = ({ label, isDisabled = false, run, onDone, children }: IConfirmProps) => {
  const { isSending, problem, send } = useSending();
  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    void send(async () => {
      const text = await run();
      if (text !== undefined) onDone(text);
    });
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      {children}
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
      <div>
        <button type="submit" className="agent-primary" disabled={isDisabled || isSending}>
          {label}
        </button>
      </div>
    </form>
  );
};

const BagQuantity = ({ action, onDone }: IActionProps<'cart_add' | 'cart_update'>) => {
  const t = useTranslations('assistant');
  const { items, isReady, add, setQuantity: setInBag } = useBag();
  const [wanted, setWanted] = useState(action.quantity);
  const { kind, productId, product } = action;
  const name = product?.name ?? t('productNumber', { id: productId });
  const inBag = items.find((item) => item.productId === productId)?.quantity ?? 0;
  const isAdding = kind === 'cart_add';
  const max = Math.min(MAX_LINE_QUANTITY, (product?.stock ?? 0) - (isAdding ? inBag : 0));
  const quantity = Math.min(wanted, Math.max(1, max));

  if (isReady && (max < 1 || (!isAdding && inBag === 0)))
    return (
      <p className="text-sm text-muted">
        {name}. {t(isAdding || inBag > 0 ? 'noneLeft' : 'notInBag')}
      </p>
    );
  return (
    <Confirm
      label={t(`actions.${kind}`)}
      isDisabled={!isReady}
      onDone={onDone}
      run={() => {
        if (isAdding) add({ productId, quantity });
        else setInBag(productId, quantity);
        return t(isAdding ? 'done.added' : 'done.updated', { quantity, name });
      }}
    >
      <p className="text-sm font-medium wrap-anywhere text-ink">{name}</p>
      <div className="inline-flex items-center gap-2" role="group" aria-label={t('quantity')}>
        <button
          type="button"
          className="mu-button-secondary min-h-11 min-w-11 px-3"
          aria-label={t('decrease')}
          disabled={quantity <= 1}
          onClick={() => {
            setWanted(Math.max(1, quantity - 1));
          }}
        >
          −
        </button>
        <input
          type="number"
          aria-label={t('quantity')}
          min={1}
          max={Math.max(1, max)}
          value={quantity}
          onChange={(event) => {
            const next = Number(event.target.value);
            if (Number.isFinite(next) && next >= 1) setWanted(Math.min(Math.max(1, max), Math.trunc(next)));
          }}
          className="w-16 rounded border border-stroke px-2 py-2 text-center text-sm tabular-nums"
        />
        <button
          type="button"
          className="mu-button-secondary min-h-11 min-w-11 px-3"
          aria-label={t('increase')}
          disabled={quantity >= Math.max(1, max)}
          onClick={() => {
            setWanted(Math.min(Math.max(1, max), quantity + 1));
          }}
        >
          +
        </button>
      </div>
    </Confirm>
  );
};

const BagRemoval = ({ action, onDone }: IActionProps<'cart_remove'>) => {
  const t = useTranslations('assistant');
  const { items, setQuantity } = useBag();
  const { productId } = action;
  if (!items.some((item) => item.productId === productId)) return <p className="text-sm text-muted">{t('notInBag')}</p>;
  return (
    <Confirm
      label={t('actions.cart_remove')}
      onDone={onDone}
      run={() => {
        setQuantity(productId, 0);
        return t('done.removed');
      }}
    >
      <p className="text-sm">{t('productNumber', { id: productId })}</p>
    </Confirm>
  );
};

const BagClearing = ({ onDone }: Pick<IActionProps<'cart_clear'>, 'onDone'>) => {
  const t = useTranslations('assistant');
  const { items, clear } = useBag();
  return (
    <Confirm
      label={t('actions.cart_clear')}
      isDisabled={items.length === 0}
      onDone={onDone}
      run={() => {
        clear();
        return t('done.cleared');
      }}
    >
      <p className="text-sm">{t('clearNote', { count: countOf(items) })}</p>
    </Confirm>
  );
};

const Saving = ({ action, onDone }: IActionProps<'wishlist_add'>) => {
  const t = useTranslations('assistant');
  const { isSaved, change } = useWishlist();
  const { productId, product } = action;
  const save = () => answerOf(visitorApi().POST('/api/v1/wishlist', { body: { productId } }));
  return (
    <Confirm
      label={t('actions.wishlist_add')}
      onDone={onDone}
      run={async () => (isSaved(productId) || (await change(productId, save)) ? t('done.saved') : undefined)}
    >
      <p className="text-sm font-medium wrap-anywhere text-ink">{product?.name}</p>
    </Confirm>
  );
};

const Unsaving = ({ action, onDone }: IActionProps<'wishlist_remove'>) => {
  const t = useTranslations('assistant');
  const { items, remove } = useWishlist();
  const saved = items?.find(({ id }) => id === action.wishlistItemId);
  if (items && !saved) return <p className="text-sm text-muted">{t('notSaved')}</p>;
  return (
    <Confirm
      label={t('actions.wishlist_remove')}
      isDisabled={!saved}
      onDone={onDone}
      run={async () => (saved && (await remove(saved)) ? t('done.unsaved') : undefined)}
    >
      <p className="text-sm font-medium wrap-anywhere text-ink">{saved?.product.name}</p>
    </Confirm>
  );
};

const VoucherCode = ({ action, onDone }: IActionProps<'apply_coupon'>) => {
  const t = useTranslations('assistant');
  const router = useRouter();
  const { items } = useBag();
  const { check } = useVoucherCheck();
  const [code, setCode] = useState(action.code);
  const [refusal, setRefusal] = useState<string>();

  const run = async (): Promise<string | undefined> => {
    setRefusal(undefined);
    const answer = await check(code, items, 0);
    if (!answer.option) {
      setRefusal(answer.refusal);
      return undefined;
    }
    router.push(bagPathWith(answer.option));
    return t('done.couponApplied', { code: answer.option.code });
  };
  return (
    <Confirm
      label={t('actions.apply_coupon')}
      isDisabled={items.length === 0 || code.trim() === ''}
      {...{ onDone, run }}
    >
      <TextField
        label={t('code')}
        name="code"
        error={refusal}
        hint={items.length === 0 ? t('emptyBag') : undefined}
        maxLength={CODE_MAX}
        autoCapitalize="characters"
        autoComplete="off"
        value={code}
        onChange={(event) => {
          setCode(event.target.value);
        }}
      />
    </Confirm>
  );
};

const Reviewing = ({ action, onDone }: IActionProps<'review'>) => {
  const t = useTranslations('assistant');
  const [isOpen, setIsOpen] = useState(false);
  const { product } = action;
  if (!product) return null;
  return (
    <div className="space-y-3">
      <p className="text-sm font-medium wrap-anywhere text-ink">{product.name}</p>
      <button
        type="button"
        className="agent-primary"
        onClick={() => {
          setIsOpen(true);
        }}
      >
        {t('actions.review')}
      </button>
      <ReviewDialogIsland
        product={isOpen ? { productId: product.id, productName: product.name, imageUrl: product.imageUrl } : undefined}
        draft={action}
        onClose={() => {
          setIsOpen(false);
        }}
        onPosted={() => {
          onDone(t('done.reviewed'));
        }}
      />
    </div>
  );
};

const Profile = ({ action, onDone }: IActionProps<'update_profile'>) => {
  const t = useTranslations('assistant');
  const [isOpen, setIsOpen] = useState(true);
  const { firstName, lastName, phone, address } = action;
  const proposed = {
    ...(firstName !== undefined && { firstName }),
    ...(lastName !== undefined && { lastName }),
    ...(phone !== undefined && { phone }),
    ...(address !== undefined && { address }),
  };
  if (!isOpen)
    return (
      <button
        type="button"
        className="mu-button-secondary"
        onClick={() => {
          setIsOpen(true);
        }}
      >
        {t('actions.update_profile')}
      </button>
    );
  return (
    <AccountGateIsland>
      <ProfileFormIsland
        proposed={proposed}
        onClose={() => {
          setIsOpen(false);
        }}
        onSaved={() => {
          onDone(t('done.profileUpdated'));
        }}
      />
    </AccountGateIsland>
  );
};

/** The order is placed on the page of the bag, where its total, vouchers and payment are. */
const Checkout = ({ action }: Pick<IActionProps<'checkout'>, 'action'>) => {
  const t = useTranslations('assistant');
  const { items } = useBag();
  const { recipientName, phone, address, ward, district, city, note } = action.shipping ?? {};
  const given = [
    [recipientName, phone].filter(Boolean).join(' · '),
    [address, ward, district, city].filter(Boolean).join(', '),
    note,
  ].filter(Boolean);
  return (
    <div className="space-y-3 text-sm">
      <p>{t(items.length === 0 ? 'emptyBag' : 'checkoutNote', { count: countOf(items) })}</p>
      {given.length > 0 ? (
        <ul className="text-muted">
          {given.map((line) => (
            <li key={line} className="wrap-anywhere">
              {line}
            </li>
          ))}
        </ul>
      ) : null}
      <Link href="/cart" className="agent-primary inline-flex">
        {t('actions.checkout')}
      </Link>
    </div>
  );
};

const ActionBody = ({ action, onDone }: Pick<IActionCardIslandProps, 'action'> & Pick<IConfirmProps, 'onDone'>) => {
  const t = useTranslations('assistant');
  const router = useRouter();
  const { setAccount } = useSession();

  switch (action.kind) {
    case 'navigate':
      return (
        <Link href={action.path} className="mu-button-secondary inline-flex">
          {t('actions.navigate')}
        </Link>
      );
    case 'cart_add':
    case 'cart_update':
      return <BagQuantity {...{ action, onDone }} />;
    case 'cart_remove':
      return <BagRemoval {...{ action, onDone }} />;
    case 'cart_clear':
      return <BagClearing onDone={onDone} />;
    case 'wishlist_add':
      return <Saving {...{ action, onDone }} />;
    case 'wishlist_remove':
      return <Unsaving {...{ action, onDone }} />;
    case 'apply_coupon':
      return <VoucherCode {...{ action, onDone }} />;
    case 'contact':
      return <ContactActionIsland {...{ action, onDone }} />;
    case 'review':
      return <Reviewing {...{ action, onDone }} />;
    case 'cancel_order':
      return <CancelOrderActionIsland {...{ action, onDone }} />;
    case 'return_request':
      return <ReturnActionIsland {...{ action, onDone }} />;
    case 'update_profile':
      return <Profile {...{ action, onDone }} />;
    case 'checkout':
      return <Checkout action={action} />;
    case 'logout':
      return (
        <Confirm
          label={t('actions.logout')}
          onDone={onDone}
          run={async () => {
            await stopBrowserPush().catch(() => undefined);
            await answerOf(visitorApi().POST('/api/v1/auth/logout'));
            setAccount(null);
            router.push('/');
            return undefined;
          }}
        />
      );
  }
};

export interface IActionCardIslandProps {
  readonly actionId: string;
  readonly action: AssistantAction;
  readonly isDone: boolean;
  /** The conversation went on: prices and stock may be others now. */
  readonly isOutdated: boolean;
}

/** Something the assistant prepared. Nothing happens until the customer confirms it, on the ordinary way of the shop. */
export const ActionCardIsland = ({ actionId, action, isDone, isOutdated }: IActionCardIslandProps) => {
  const t = useTranslations('assistant');
  const pathname = usePathname();
  const { status } = useSession();
  const { finishAction } = useAssistant();
  const label = t(`actions.${action.kind}`);

  const bodyOf = (): ReactNode => {
    if (isDone) return <p className="text-sm text-muted">{t('actionDone')}</p>;
    if (isOutdated) return <p className="text-sm text-muted">{t('actionOutdated')}</p>;
    if (NEEDS_ACCOUNT.has(action.kind) && status !== 'signed-in')
      return (
        <div className="space-y-3">
          <p className="text-sm">{t('signInFirst')}</p>
          <Link href={signInPath(pathname)} className="agent-primary inline-flex">
            {t('signIn')}
          </Link>
        </div>
      );
    return (
      <ActionBody
        action={action}
        onDone={(text) => {
          finishAction(actionId, text);
        }}
      />
    );
  };

  return (
    <section aria-label={label} className="agent-action-card">
      <h3 className="mb-2 text-sm font-semibold text-navy-950">{label}</h3>
      {bodyOf()}
    </section>
  );
};
