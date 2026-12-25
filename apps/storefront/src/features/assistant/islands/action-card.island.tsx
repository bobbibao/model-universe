'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { countOf } from '@/features/bag/bag';
import { useBag } from '@/features/bag/use-bag';
import { useCheckoutDraft } from '@/features/checkout/use-checkout-draft';
import { bagPathWith, useVoucherCheck } from '@/features/checkout/use-voucher-check';
import { stopBrowserPush } from '@/features/notices/browser-push';
import { useWishlist } from '@/features/saved/islands/saved-products.island';
import { type Account, useSession } from '@/features/session/islands/session-provider.island';
import { signInPath } from '@/features/session/return-path';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { ActionOf, AssistantAction } from '../assistant';
import { ActionForm, ActionInput } from './action-form.island';
import { useAssistant } from './assistant-provider.island';
import { CancelOrderActionIsland, ReturnActionIsland } from './order-actions.island';
import { ContactActionIsland, ProfileActionIsland, ReviewActionIsland } from './written-actions.island';

const QUANTITY_MAX = 999;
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
  readonly label: string;
  /** What the conversation says about it. */
  readonly onDone: (text: string) => void;
}

const Navigation = ({ action: { path }, label, onDone }: IActionProps<'navigate'>) => {
  const t = useTranslations('assistantActions');
  const router = useRouter();
  const { setIsPanelOpen } = useAssistant();
  return (
    <ActionForm
      label={label}
      onDone={onDone}
      run={() => {
        router.push(path);
        setIsPanelOpen(false);
        return { text: t('opened') };
      }}
    >
      <p className="agent-muted">{path}</p>
    </ActionForm>
  );
};

const BagQuantity = ({ action, label, onDone }: IActionProps<'cart_add' | 'cart_update'>) => {
  const t = useTranslations('assistantActions');
  const { items, add, setQuantity: setInBag } = useBag();
  const [quantity, setQuantity] = useState(action.quantity);
  const { kind, productId, product } = action;
  const name = product?.name ?? t('product', { id: productId });
  return (
    <ActionForm
      label={label}
      onDone={onDone}
      run={() => {
        const isAdding = kind === 'cart_add';
        const inBag = items.find((item) => item.productId === productId)?.quantity ?? 0;
        if (product && quantity + (isAdding ? inBag : 0) > product.stock)
          return { problem: t('stockExceeded', { stock: product.stock }) };
        if (!isAdding && inBag === 0) return { problem: t('notInBag') };
        if (isAdding) add({ productId, quantity });
        else setInBag(productId, quantity);
        return { text: t(isAdding ? 'added' : 'updated', { quantity, name }) };
      }}
    >
      <p className="agent-action-product">{name}</p>
      <div className="agent-fields-row">
        <ActionInput
          label={t('quantity')}
          type="number"
          inputMode="numeric"
          min={1}
          max={Math.min(QUANTITY_MAX, product?.stock ?? QUANTITY_MAX)}
          required
          value={quantity}
          onText={(value) => {
            setQuantity(Number(value));
          }}
        />
      </div>
    </ActionForm>
  );
};

const BagRemoval = ({ action: { productId }, label, onDone }: IActionProps<'cart_remove'>) => {
  const t = useTranslations('assistantActions');
  const { items, setQuantity } = useBag();
  return (
    <ActionForm
      label={label}
      onDone={onDone}
      run={() => {
        if (!items.some((item) => item.productId === productId)) return { problem: t('notInBag') };
        setQuantity(productId, 0);
        return { text: t('removed') };
      }}
    >
      <p>{t('product', { id: productId })}</p>
    </ActionForm>
  );
};

const BagClearing = ({ label, onDone }: Omit<IActionProps<'cart_clear'>, 'action'>) => {
  const t = useTranslations('assistantActions');
  const { items, clear } = useBag();
  return (
    <ActionForm
      label={label}
      onDone={onDone}
      run={() => {
        clear();
        return { text: t('cleared') };
      }}
    >
      <p>{t('clearNote', { count: countOf(items) })}</p>
    </ActionForm>
  );
};

const Saving = ({ action: { productId, product }, label, onDone }: IActionProps<'wishlist_add'>) => {
  const t = useTranslations('assistantActions');
  const { isSaved, change } = useWishlist();
  const save = () => answerOf(visitorApi().POST('/api/v1/wishlist', { body: { productId } }));
  return (
    <ActionForm
      label={label}
      onDone={onDone}
      run={async () =>
        isSaved(productId) || (await change(productId, save)) ? { text: t('wishlistAdded') } : undefined
      }
    >
      {product ? <p className="agent-action-product">{product.name}</p> : null}
      <div className="agent-fields-row" />
    </ActionForm>
  );
};

const Unsaving = ({ action: { wishlistItemId }, label, onDone }: IActionProps<'wishlist_remove'>) => {
  const t = useTranslations('assistantActions');
  const { items, remove } = useWishlist();
  return (
    <ActionForm
      label={label}
      onDone={onDone}
      run={async () => {
        const saved = items?.find(({ id }) => id === wishlistItemId);
        if (!saved) return { problem: t('notInWishlist') };
        return (await remove(saved)) ? { text: t('wishlistRemoved') } : undefined;
      }}
    />
  );
};

const VoucherCode = ({ action, label, onDone }: IActionProps<'apply_coupon'>) => {
  const t = useTranslations('assistantActions');
  const router = useRouter();
  const { items } = useBag();
  const { check } = useVoucherCheck();
  const [code, setCode] = useState(action.code);
  return (
    <ActionForm
      label={label}
      onDone={onDone}
      run={async () => {
        if (items.length === 0) return { problem: t('checkBag') };
        const { option, refusal } = await check(code, items, 0);
        if (!option) return { problem: refusal };
        router.push(bagPathWith(option));
        return { text: t('couponApplied', { code: option.code }) };
      }}
    >
      <ActionInput label={t('coupon')} maxLength={CODE_MAX} required value={code} onText={setCode} />
    </ActionForm>
  );
};

/** The order is placed on the page of the bag, where its total, vouchers and payment are. */
const Checkout = ({
  action: { shipping = {} },
  label,
  onDone,
  account,
}: IActionProps<'checkout'> & { readonly account: Account }) => {
  const t = useTranslations('assistantActions');
  const router = useRouter();
  const { items } = useBag();
  const { setIsPanelOpen } = useAssistant();
  const [{ contact, note }, change] = useCheckoutDraft(account);
  const { recipientName = contact.recipientName, phone = contact.phone } = shipping;
  return (
    <ActionForm
      label={label}
      onDone={onDone}
      run={() => {
        if (items.length === 0) return { problem: t('checkBag') };
        change({ contact: { recipientName, phone }, note: shipping.note ?? note });
        router.push('/cart#checkout');
        setIsPanelOpen(false);
        return { text: t('opened') };
      }}
    >
      <p>{[recipientName, phone].filter(Boolean).join(' · ')}</p>
      <p className="agent-muted">
        {[shipping.address, shipping.ward, shipping.district, shipping.city].filter(Boolean).join(', ')}
      </p>
    </ActionForm>
  );
};

const SignOut = ({ label, onDone }: Omit<IActionProps<'logout'>, 'action'>) => {
  const router = useRouter();
  const { setAccount } = useSession();
  return (
    <ActionForm
      label={label}
      onDone={onDone}
      run={async () => {
        await stopBrowserPush().catch(() => undefined);
        await answerOf(visitorApi().POST('/api/v1/auth/logout'));
        // The conversation belongs to the account: it ends here.
        setAccount(null);
        router.push('/');
        return undefined;
      }}
    />
  );
};

const SignInFirst = ({ label }: { readonly label: string }) => {
  const t = useTranslations('assistantActions');
  const pathname = usePathname();
  const { setIsPanelOpen } = useAssistant();
  return (
    <div className="agent-action">
      <strong>{label}</strong>
      <p>{t('signInRequired')}</p>
      <Link
        className="agent-primary"
        href={signInPath(pathname)}
        onClick={() => {
          setIsPanelOpen(false);
        }}
      >
        {t('signIn')}
      </Link>
    </div>
  );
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
  const t = useTranslations('assistantActions');
  const { account } = useSession();
  const { finishAction } = useAssistant();
  const label = t(`labels.${action.kind}`);
  const onDone = (text: string): void => {
    finishAction(actionId, text);
  };

  if (isDone)
    return (
      <div className="agent-action-done" role="status">
        ✓ {t('done', { label })}
      </div>
    );
  if (isOutdated) return <div className="agent-action-done">{t('obsolete')}</div>;
  if (NEEDS_ACCOUNT.has(action.kind) && !account) return <SignInFirst label={label} />;

  switch (action.kind) {
    case 'navigate':
      return <Navigation {...{ action, label, onDone }} />;
    case 'cart_add':
    case 'cart_update':
      return <BagQuantity {...{ action, label, onDone }} />;
    case 'cart_remove':
      return <BagRemoval {...{ action, label, onDone }} />;
    case 'cart_clear':
      return <BagClearing {...{ label, onDone }} />;
    case 'wishlist_add':
      return <Saving {...{ action, label, onDone }} />;
    case 'wishlist_remove':
      return <Unsaving {...{ action, label, onDone }} />;
    case 'apply_coupon':
      return <VoucherCode {...{ action, label, onDone }} />;
    case 'contact':
      return <ContactActionIsland {...{ action, label, onDone }} />;
    case 'review':
      return <ReviewActionIsland {...{ action, label, onDone }} />;
    case 'cancel_order':
      return <CancelOrderActionIsland {...{ action, label, onDone }} />;
    case 'return_request':
      return <ReturnActionIsland {...{ action, label, onDone }} />;
    case 'update_profile':
      return <ProfileActionIsland {...{ action, label, onDone }} />;
    case 'checkout':
      return account ? <Checkout {...{ action, label, onDone, account }} /> : null;
    case 'logout':
      return <SignOut {...{ label, onDone }} />;
  }
};
