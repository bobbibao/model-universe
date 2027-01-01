'use client';

import '../styles/account-hub.css';

import { useLocale, useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LineIcon, type LineIconName } from '@/components/icons/line-icon';
import { TierPass } from '@/features/loyalty/components/tier-pass';
import { useToast } from '@/components/feedback/toast';
import { useOptionalAssistant } from '@/features/assistant/components/assistant-provider';
import type { Membership } from '@/features/loyalty/utils/membership';
import { type Account, useSession } from '@/features/session/components/session-provider';
import { Link } from '@/i18n/navigation';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { todayInVietnam } from '@/lib/utils/birth-date';
import { useAccountProblem } from '../hooks/use-account-problem';
import { FieldModal } from '../components/field-modal';
import { PasswordModal } from '../components/password-modal';
import { SignOutButton } from '../components/sign-out-button';

const SECTIONS = [
  ['overview', 'dashboard'],
  ['account', 'users'],
  ['membership', 'spark'],
  ['orders', 'orders'],
  ['addresses', 'truck'],
  ['inbox', 'megaphone'],
  ['support', 'book'],
] as const satisfies readonly (readonly [string, LineIconName])[];

export type AccountSection = (typeof SECTIONS)[number][0];
/** What a complete profile has, for its points. */
const FIELDS = ['lastName', 'firstName', 'phone', 'address'] as const;
type EditableField = (typeof FIELDS)[number] | 'gender' | 'birthDate';
const FIELD_AUTO_COMPLETE: Readonly<Record<EditableField, string>> = {
  lastName: 'family-name',
  firstName: 'given-name',
  phone: 'tel',
  address: 'street-address',
  gender: 'sex',
  birthDate: 'bday',
};

const QUICK_KEYS = ['orders', 'addresses', 'inbox', 'support'] as const;
const SERVICE_LINKS = [
  ['sell', 'exchange'],
  ['pawn', 'shield'],
  ['reservations', 'calendar'],
] as const satisfies readonly (readonly [string, LineIconName])[];
const STAT_KEYS = ['available', 'lifetime', 'used', 'debt'] as const;
const HELP_KEYS = ['points', 'returns', 'address'] as const;
const EMBEDDED_SECTIONS = ['membership', 'orders', 'addresses', 'inbox'] as const;

const PanelLoading = () => {
  const t = useTranslations('common');
  return (
    <p className="account-loading" role="status">
      {t('loading')}
    </p>
  );
};

/** Loaded with their section: most visitors look at one or two. */
const MembershipPage = dynamic(
  () => import('@/features/loyalty/pages/membership-page').then((panel) => panel.MembershipPage),
  { loading: PanelLoading, ssr: false },
);
const EmbeddedOrders = dynamic(
  () => import('@/features/orders/components/embedded-orders').then((panel) => panel.EmbeddedOrders),
  { loading: PanelLoading, ssr: false },
);
const AddressBookPage = dynamic(() => import('./address-book-page').then((panel) => panel.AddressBookPage), {
  loading: PanelLoading,
  ssr: false,
});
const NoticesPanel = dynamic(() => import('../components/notices-panel').then((panel) => panel.NoticesPanel), {
  loading: PanelLoading,
  ssr: false,
});

const iconOf = (sectionKey: AccountSection): LineIconName =>
  SECTIONS.find(([name]) => name === sectionKey)?.[1] ?? 'dashboard';

const normalizeSection = (requested: string | undefined): AccountSection => {
  if (requested === 'loyalty') return 'membership';
  return SECTIONS.some(([key]) => key === requested) ? (requested as AccountSection) : 'overview';
};

interface IAccountWorkspaceProps {
  readonly user: Account;
  readonly section: AccountSection;
  readonly hasAssistant: boolean;
  readonly adminUrl: string;
}

const AccountWorkspace = ({ user, section, hasAssistant, adminUrl }: IAccountWorkspaceProps) => {
  const t = useTranslations('accountHub');
  const tierNames = useTranslations('tiers');
  const profile = useTranslations('profile');
  const loyalty = useTranslations('loyalty');
  const common = useTranslations('common');
  const tAccount = useTranslations('account');
  const locale = useLocale();
  const { setAccount } = useSession();
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const assistant = useOptionalAssistant();

  const [visited, setVisited] = useState<readonly AccountSection[]>([section]);
  const [editing, setEditing] = useState<EditableField | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [overview, setOverview] = useState<Membership>();
  const [isFailed, setIsFailed] = useState(false);
  const requestId = useRef(0);

  const loadMembership = useCallback(async (): Promise<void> => {
    const ticket = ++requestId.current;
    setIsFailed(false);
    try {
      const next = await answerOf(visitorApi().GET('/api/v1/loyalty'));
      if (ticket === requestId.current) setOverview(next);
    } catch (error) {
      if (ticket !== requestId.current) return;
      problemText(error);
      setIsFailed(true);
    }
  }, [problemText]);

  useEffect(() => {
    void loadMembership();
    return () => {
      requestId.current += 1;
    };
  }, [loadMembership]);

  useEffect(() => {
    setVisited((current) => (current.includes(section) ? current : [...current, section]));
  }, [section]);

  const fullName = `${user.lastName} ${user.firstName}`.trim();
  const initials = `${user.firstName[0] ?? ''}${user.lastName[0] ?? ''}`.toUpperCase() || 'MU';
  const completed = FIELDS.filter((key) => Boolean(user[key]?.trim())).length;
  const genders = [
    { value: 'M', label: profile('male') },
    { value: 'F', label: profile('female') },
  ];
  const href = (key: AccountSection): string => `/user-profile?section=${key}`;

  const saveField = async (value: string): Promise<string | undefined> => {
    if (!editing) return undefined;
    try {
      const { user: updated } = await answerOf(visitorApi().PUT('/api/v1/users/me', { body: { [editing]: value } }));
      setAccount(updated);
      notify({ tone: 'success', title: tAccount('saved') });
      void loadMembership();
      return undefined;
    } catch (error) {
      return problemText(error);
    }
  };

  const roleBadgeKey =
    user.role === 'ADMIN'
      ? 'profileCard.roleAdmin'
      : user.role === 'STAFF'
        ? 'profileCard.roleStaff'
        : 'profileCard.roleMember';

  return (
    <div className="mu-wrap account-hub">
      <header className="account-heading">
        <div>
          <p className="studio-kicker">{t('eyebrow')}</p>
          <h1>{t('title')}</h1>
          <p>{t('intro')}</p>
        </div>
        <Link href="/cua-hang" className="account-shop-link">
          {t('backToShop')} <LineIcon name="arrow" size={18} />
        </Link>
      </header>
      <div className="account-layout">
        <aside className="account-sidebar">
          <div className="account-identity">
            <span className="account-avatar" aria-hidden="true">
              {initials}
            </span>
            <div>
              <strong>{fullName || user.email}</strong>
              <span>{user.email}</span>
            </div>
          </div>
          <nav aria-label={profile('navigation')}>
            {SECTIONS.map(([key, icon]) => (
              <Link
                key={key}
                id={`account-nav-${key}`}
                href={href(key)}
                scroll={false}
                aria-current={section === key ? 'page' : undefined}
              >
                <LineIcon name={icon} size={19} />
                {t(`sections.${key}`)}
                <span aria-hidden="true">↗</span>
              </Link>
            ))}
            <Link href="/reservations">
              <LineIcon name="calendar" size={19} />
              {t('services.reservations')}
              <span aria-hidden="true">↗</span>
            </Link>
          </nav>
          <div className="account-session">
            <span>
              <LineIcon name="shield" size={16} />
              {t('sessionNote')}
            </span>
            <SignOutButton />
            {user.role === 'ADMIN' || user.role === 'STAFF' ? <a href={adminUrl}>{t('adminWorkspace')} ↗</a> : null}
          </div>
        </aside>
        <div className="account-content">
          {visited.includes('overview') || section === 'overview' ? (
            <section hidden={section !== 'overview'} aria-labelledby="account-nav-overview" className="account-panel">
              <div className="account-overview-grid">
                <TierPass
                  tier={overview?.balances.tier.name ?? null}
                  tierLabel={
                    overview ? tierNames(overview.balances.tier.name) : isFailed ? t('unavailable') : common('loading')
                  }
                  kicker={t('memberPass')}
                  wordmarkNote={t('passNote')}
                  name={fullName || user.email}
                  collectorId={t('collectorId', { id: String(user.id).padStart(4, '0') })}
                  action={
                    <Link href={href('membership')} scroll={false}>
                      {t('manageMembership')} ↗
                    </Link>
                  }
                />
                <article className="account-card account-next-build">
                  <span className="account-icon">
                    <LineIcon name="box" size={26} />
                  </span>
                  <p className="studio-kicker">{t('nextBuildEyebrow')}</p>
                  <h2>{t('nextBuildTitle')}</h2>
                  <p>{t('nextBuildIntro')}</p>
                  <Link className="studio-text-link" href="/cua-hang#filter-q">
                    {t('findKit')} <LineIcon name="arrow" size={18} />
                  </Link>
                </article>
              </div>
              <div className="account-stats" aria-label={t('pointsOverview')}>
                {STAT_KEYS.map((key) => (
                  <article className="account-card" key={key}>
                    <span>{loyalty(key)}</span>
                    <strong>{overview ? overview.balances[key].toLocaleString(locale) : '—'}</strong>
                  </article>
                ))}
              </div>
              {isFailed ? (
                <p role="alert" className="account-notice">
                  {t('membershipFailed')}{' '}
                  <button
                    type="button"
                    onClick={() => {
                      void loadMembership();
                    }}
                  >
                    {common('retry')}
                  </button>
                </p>
              ) : null}
              {overview && !overview.active ? (
                <p role="status" className="account-notice">
                  {loyalty('policyPending')}
                </p>
              ) : null}
              {overview?.balances.nextTier ? (
                <article className="account-card account-progress">
                  <div>
                    <h2>{t('nextMilestone')}</h2>
                    <p>
                      {loyalty('nextTier', {
                        tier: tierNames(overview.balances.nextTier.name),
                        points: Math.max(0, overview.balances.nextTier.points - overview.balances.lifetime),
                      })}
                    </p>
                  </div>
                  <progress
                    value={overview.balances.lifetime}
                    max={overview.balances.nextTier.points}
                    aria-label={loyalty('progress')}
                  />
                  <Link href={href('membership')} scroll={false}>
                    {t('viewBenefits')} ↗
                  </Link>
                </article>
              ) : null}
              <div className="account-section-heading">
                <h2>{t('quickActions')}</h2>
                <span>{t('quickActionsNote')}</span>
              </div>
              <div className="account-quick-grid">
                {QUICK_KEYS.map((key) => (
                  <Link className="account-card account-quick-link" href={href(key)} scroll={false} key={key}>
                    <LineIcon name={iconOf(key)} size={23} />
                    <strong>{t(`sections.${key}`)}</strong>
                    <span>{t(`descriptions.${key}`)}</span>
                    <span aria-hidden="true">↗</span>
                  </Link>
                ))}
              </div>
              <div className="account-section-heading">
                <h2>{t('collectorServices')}</h2>
                <Link href="/services">{t('allServices')} ↗</Link>
              </div>
              <div className="account-service-links">
                {SERVICE_LINKS.map(([key, icon]) => (
                  <Link href={key === 'reservations' ? '/reservations' : `/services/${key}`} key={key}>
                    <LineIcon name={icon} size={22} />
                    <div>
                      <strong>{t(`services.${key}`)}</strong>
                      <span>{t(`serviceNotes.${key}`)}</span>
                    </div>
                    <span aria-hidden="true">↗</span>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          {visited.includes('account') || section === 'account' ? (
            <section hidden={section !== 'account'} aria-labelledby="account-nav-account" className="account-panel">
              <div className="account-identity-banner mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-strokedark dark:bg-boxdark sm:p-7">
                <div className="flex min-w-0 items-center gap-4">
                  <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-tr from-slate-800 to-slate-600 text-xl font-extrabold text-white shadow-md sm:h-20 sm:w-20 sm:text-2xl">
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="min-w-0 text-xl font-bold tracking-tight text-slate-900 [overflow-wrap:anywhere] dark:text-white sm:text-2xl">
                        {fullName || user.email}
                      </h2>
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
                        {t(roleBadgeKey)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">
                      {t('profileCard.memberCode')}{' '}
                      <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                        #CLT-{String(user.id).padStart(5, '0')}
                      </span>{' '}
                      · {user.email}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col items-start gap-1.5 sm:items-end">
                  <span className="account-completion rounded-lg bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-900 dark:bg-slate-950/40 dark:text-slate-300">
                    {t('completion', { count: completed, total: FIELDS.length })}
                  </span>
                  <div className="h-1.5 w-32 overflow-hidden rounded-full bg-slate-100 dark:bg-meta-4">
                    <div
                      className="h-full rounded-full bg-slate-800 transition-all duration-500"
                      style={{ width: `${String((completed / FIELDS.length) * 100)}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="grid gap-6 md:grid-cols-2">
                <article className="account-card flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-strokedark dark:bg-boxdark">
                  <div>
                    <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-strokedark">
                      <div className="flex items-center gap-2">
                        <LineIcon name="users" size={18} />
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          {t('profileCard.personalTitle')}
                        </h3>
                      </div>
                      <span className="text-[11px] font-medium text-slate-400">{t('profileCard.personalNote')}</span>
                    </div>

                    <div className="space-y-3">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing('lastName');
                        }}
                        aria-label={profile('updateField', { field: profile('lastName') })}
                        className="group flex w-full items-center justify-between rounded-xl p-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-meta-4"
                      >
                        <div>
                          <span className="text-xs font-semibold text-slate-400">{profile('lastName')}</span>
                          <strong className="block text-sm font-bold text-slate-800 dark:text-white">
                            {user.lastName || profile('unknown')}
                          </strong>
                        </div>
                        <span className="text-xs font-semibold text-slate-800 opacity-80 group-hover:opacity-100 dark:text-slate-400">
                          {t('edit')} ↗
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditing('firstName');
                        }}
                        aria-label={profile('updateField', { field: profile('firstName') })}
                        className="group flex w-full items-center justify-between rounded-xl p-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-meta-4"
                      >
                        <div>
                          <span className="text-xs font-semibold text-slate-400">{profile('firstName')}</span>
                          <strong className="block text-sm font-bold text-slate-800 dark:text-white">
                            {user.firstName || profile('unknown')}
                          </strong>
                        </div>
                        <span className="text-xs font-semibold text-slate-800 opacity-80 group-hover:opacity-100 dark:text-slate-400">
                          {t('edit')} ↗
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditing('gender');
                        }}
                        aria-label={profile('updateField', { field: profile('gender') })}
                        className="group flex w-full items-center justify-between rounded-xl p-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-meta-4"
                      >
                        <div>
                          <span className="text-xs font-semibold text-slate-400">{profile('gender')}</span>
                          <strong className="block text-sm font-bold text-slate-800 dark:text-white">
                            {genders.find(({ value }) => value === user.gender)?.label ?? profile('unknown')}
                          </strong>
                        </div>
                        <span className="text-xs font-semibold text-slate-800 opacity-80 group-hover:opacity-100 dark:text-slate-400">
                          {t('edit')} ↗
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditing('birthDate');
                        }}
                        aria-label={profile('updateField', { field: profile('birthDate') })}
                        className="group flex w-full items-center justify-between rounded-xl p-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-meta-4"
                      >
                        <div>
                          <span className="text-xs font-semibold text-slate-400">{profile('birthDate')}</span>
                          <strong className="block text-sm font-bold text-slate-800 dark:text-white">
                            {user.birthDate?.split('-').reverse().join('/') ?? profile('unknown')}
                          </strong>
                        </div>
                        <span className="text-xs font-semibold text-slate-800 opacity-80 group-hover:opacity-100 dark:text-slate-400">
                          {t('edit')} ↗
                        </span>
                      </button>
                    </div>
                  </div>
                </article>

                <article className="account-card flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-strokedark dark:bg-boxdark">
                  <div>
                    <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-strokedark">
                      <div className="flex items-center gap-2">
                        <LineIcon name="truck" size={18} />
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          {t('profileCard.contactTitle')}
                        </h3>
                      </div>
                      <span className="text-[11px] font-medium text-slate-400">{t('profileCard.contactNote')}</span>
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between rounded-xl p-2.5">
                        <div className="min-w-0 pr-2">
                          <span className="text-xs font-semibold text-slate-400">{t('profileCard.accountEmail')}</span>
                          <strong className="block truncate text-sm font-bold text-slate-800 dark:text-white">
                            {user.email}
                          </strong>
                          <span className="text-[11px] text-slate-400">{t('emailNote')}</span>
                        </div>
                        <span className="flex-shrink-0 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
                          {t('profileCard.verified')}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setEditing('phone');
                        }}
                        aria-label={profile('updateField', { field: profile('phone') })}
                        className="group flex w-full items-center justify-between rounded-xl p-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-meta-4"
                      >
                        <div>
                          <span className="text-xs font-semibold text-slate-400">{profile('phone')}</span>
                          <strong className="block text-sm font-bold text-slate-800 dark:text-white">
                            {user.phone ?? profile('unknown')}
                          </strong>
                        </div>
                        <span className="text-xs font-semibold text-slate-800 opacity-80 group-hover:opacity-100 dark:text-slate-400">
                          {t('edit')} ↗
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditing('address');
                        }}
                        aria-label={profile('updateField', { field: profile('address') })}
                        className="group flex w-full items-center justify-between rounded-xl p-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-meta-4"
                      >
                        <div className="min-w-0 pr-2">
                          <span className="text-xs font-semibold text-slate-400">{profile('address')}</span>
                          <strong className="block truncate text-sm font-bold text-slate-800 dark:text-white">
                            {user.address ?? profile('unknown')}
                          </strong>
                        </div>
                        <span className="text-xs font-semibold text-slate-800 opacity-80 group-hover:opacity-100 dark:text-slate-400">
                          {t('edit')} ↗
                        </span>
                      </button>
                    </div>
                  </div>
                </article>
              </div>

              <div className="mt-6 grid gap-6 md:grid-cols-2">
                <article className="account-card flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-strokedark dark:bg-boxdark">
                  <div className="flex items-start gap-4">
                    <div className="grid h-12 w-12 flex-shrink-0 place-items-center rounded-xl bg-slate-50 text-slate-800 dark:bg-slate-950/40 dark:text-slate-300">
                      <LineIcon name="shield" size={24} />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">{t('securityTitle')}</h3>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('securityIntro')}</p>
                      <p className="mt-2 font-mono text-xs font-medium text-slate-600 dark:text-slate-300">
                        {t('profileCard.passwordMasked')}
                      </p>
                    </div>
                  </div>
                  <div className="mt-5 border-t border-slate-100 pt-4 dark:border-strokedark">
                    <button
                      type="button"
                      className="mu-button w-full sm:w-auto"
                      onClick={() => {
                        setIsChangingPassword(true);
                      }}
                    >
                      {profile('changePassword')}
                    </button>
                  </div>
                </article>

                <Link
                  href="/account/connections"
                  className="account-card flex items-start gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-strokedark dark:bg-boxdark"
                >
                  <span className="grid h-12 w-12 flex-shrink-0 place-items-center rounded-xl bg-slate-50 text-slate-800 dark:bg-slate-950/40 dark:text-slate-300">
                    <LineIcon name="spark" size={24} />
                  </span>
                  <span>
                    <strong className="block text-base font-bold text-slate-900 dark:text-white">
                      {t('connectionsTitle')} ↗
                    </strong>
                    <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                      {t('connectionsNote')}
                    </span>
                  </span>
                </Link>

                <article className="account-card flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-strokedark dark:bg-boxdark">
                  <div className="flex items-start gap-4">
                    <div className="grid h-12 w-12 flex-shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400">
                      <svg
                        width="22"
                        height="22"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
                        <line x1="12" y1="2" x2="12" y2="12" />
                      </svg>
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">{t('sessionTitle')}</h3>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('signoutNote')}</p>
                      <p className="mt-2 text-[11px] text-slate-400">{t('profileCard.secureSession')}</p>
                    </div>
                  </div>
                  <div className="mt-5 border-t border-slate-100 pt-4 dark:border-strokedark">
                    <SignOutButton />
                  </div>
                </article>
              </div>
            </section>
          ) : null}

          {EMBEDDED_SECTIONS.map((key) =>
            visited.includes(key) || section === key ? (
              <section
                key={key}
                hidden={section !== key}
                aria-labelledby={`account-nav-${key}`}
                className="account-panel account-embedded"
              >
                {key === 'membership' ? <MembershipPage embedded onChange={setOverview} /> : null}
                {key === 'orders' ? <EmbeddedOrders /> : null}
                {key === 'addresses' ? <AddressBookPage isEmbedded /> : null}
                {key === 'inbox' ? <NoticesPanel /> : null}
              </section>
            ) : null,
          )}

          {visited.includes('support') || section === 'support' ? (
            <section hidden={section !== 'support'} aria-labelledby="account-nav-support" className="account-panel">
              {hasAssistant ? (
                <article className="account-support-hero">
                  <span className="account-icon">
                    <LineIcon name="spark" size={28} />
                  </span>
                  <p className="studio-kicker">{t('supportEyebrow')}</p>
                  <h2>{t('supportTitle')}</h2>
                  <p>{t('supportIntro')}</p>
                  <button
                    type="button"
                    className="mu-button"
                    onClick={() => {
                      assistant?.setIsPanelOpen(true);
                    }}
                  >
                    {t('openAssistant')} <LineIcon name="arrow" size={18} />
                  </button>
                </article>
              ) : null}
              <div className="account-quick-grid account-support-links">
                <Link href={href('orders')} scroll={false} className="account-card">
                  <LineIcon name="orders" />
                  <h3>{t('orderHelp')}</h3>
                  <p>{t('orderHelpIntro')}</p>
                </Link>
                <Link href="/contact" className="account-card">
                  <LineIcon name="book" />
                  <h3>{t('contactShop')}</h3>
                  <p>{t('contactIntro')}</p>
                </Link>
              </div>
              <article className="account-card account-help">
                <h2>{t('helpTitle')}</h2>
                {HELP_KEYS.map((key) => (
                  <details key={key}>
                    <summary>{t(`help.${key}.question`)}</summary>
                    <p>{t(`help.${key}.answer`)}</p>
                  </details>
                ))}
              </article>
            </section>
          ) : null}
        </div>
      </div>
      <FieldModal
        isOpen={editing !== null}
        label={editing ? profile(editing) : ''}
        initialValue={editing ? (user[editing] ?? '') : ''}
        type={editing === 'phone' ? 'tel' : editing === 'birthDate' ? 'date' : 'text'}
        max={editing === 'birthDate' ? todayInVietnam() : undefined}
        options={editing === 'gender' ? genders : undefined}
        autoComplete={editing ? FIELD_AUTO_COMPLETE[editing] : undefined}
        onClose={() => {
          setEditing(null);
        }}
        onSave={saveField}
      />
      <PasswordModal
        isOpen={isChangingPassword}
        onClose={() => {
          setIsChangingPassword(false);
        }}
      />
    </div>
  );
};

export interface IAccountPageProps {
  readonly requestedSection?: string | undefined;
  readonly hasAssistant: boolean;
  readonly adminUrl: string;
}

/** Today's /user-profile hub with sidebar navigation, collector pass, profile modals, and embedded tools. */
export const AccountPage = ({ requestedSection, hasAssistant, adminUrl }: IAccountPageProps) => {
  const t = useTranslations('accountHub');
  const tAccount = useTranslations('account');
  const common = useTranslations('common');
  const profile = useTranslations('profile');
  const { status, account, refresh } = useSession();

  if (status === 'loading') {
    return (
      <div className="mu-wrap account-hub">
        <PanelLoading />
      </div>
    );
  }

  if (status === 'failed') {
    return (
      <section className="mu-wrap account-hub account-guest" role="alert">
        <span className="account-avatar" aria-hidden="true">
          <LineIcon name="shield" size={32} />
        </span>
        <p className="studio-kicker">{t('eyebrow')}</p>
        <h1>{t('title')}</h1>
        <p>{tAccount('loadFailed')}</p>
        <button
          type="button"
          className="mu-button"
          onClick={() => {
            void refresh();
          }}
        >
          {common('retry')}
        </button>
      </section>
    );
  }

  const normalized = normalizeSection(requestedSection);

  if (!account) {
    const signInHref =
      requestedSection && normalized !== 'overview'
        ? `/auth/signin?redirect=${encodeURIComponent(`/user-profile?section=${normalized}`)}`
        : '/auth/signin?redirect=/user-profile';
    return (
      <section className="mu-wrap account-hub account-guest">
        <span className="account-avatar" aria-hidden="true">
          <LineIcon name="users" size={32} />
        </span>
        <p className="studio-kicker">{t('eyebrow')}</p>
        <h1>{t('title')}</h1>
        <p>{t('guestIntro')}</p>
        <Link href={signInHref} className="mu-button">
          {profile('signIn')} <LineIcon name="arrow" size={18} />
        </Link>
        <Link href="/contact" className="studio-text-link">
          {t('contactShop')}
        </Link>
      </section>
    );
  }

  return (
    <AccountWorkspace
      key={account.id}
      user={account}
      section={normalized}
      hasAssistant={hasAssistant}
      adminUrl={adminUrl}
    />
  );
};
