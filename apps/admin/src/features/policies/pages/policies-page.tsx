import { cn, formatDateTime, FormPageSection, ListPage, StatusBadge } from '@mu/ui';
import { Link, type LoaderFunctionArgs, useLoaderData, useOutletContext, useRevalidator } from 'react-router';
import { type IAdminSession, maySettleDisputes } from '../../session/utils/session';
import { ApprovalForm } from '../components/approval-form';
import { loadPolicies, type Policy, POLICY_NAMES, type PolicyName } from '../utils/policy';
import { POLICIES, shownOf } from '../utils/policy-terms';

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const asked = new URL(request.url).searchParams.get('name');
  const opened = POLICY_NAMES.find((name) => name === asked) ?? 'loyalty';
  return { opened, policies: await loadPolicies(opened) };
};

const StateBadge = ({ name, current }: { readonly name: PolicyName; readonly current: Policy | undefined }) => {
  if (current) return <StatusBadge status="active" label={`Bản ${current.version}`} />;
  return POLICIES[name].isInForceByDefault ? (
    <StatusBadge status="info" label="Mặc định v6.2" />
  ) : (
    <StatusBadge status="warning" label="Chưa duyệt" />
  );
};

const Version = ({ name, policy }: { readonly name: PolicyName; readonly policy: Policy }) => (
  <>
    <p className="wrap-anywhere">{policy.reason}</p>
    <dl className="space-y-1">
      {POLICIES[name].terms.map((term) => (
        <div key={term.key} className="flex justify-between gap-4">
          <dt className="text-muted dark:text-bodydark">{term.label}</dt>
          <dd className="text-right font-medium wrap-anywhere">{shownOf(term, policy.settings[term.key])}</dd>
        </div>
      ))}
    </dl>
  </>
);

const titleOf = ({ version, createdAt }: Policy): string => `Bản ${version} · ${formatDateTime(createdAt)}`;

const History = ({ name, versions }: { readonly name: PolicyName; readonly versions: readonly Policy[] }) => {
  const [current, ...older] = versions;
  return (
    <FormPageSection title="Các bản đã duyệt">
      <div className="space-y-3 text-sm">
        {current ? (
          <section className="space-y-2" aria-label="Đang áp dụng">
            <h3 className="font-semibold">{titleOf(current)}, đang áp dụng</h3>
            <Version name={name} policy={current} />
          </section>
        ) : (
          <p>
            {POLICIES[name].isInForceByDefault
              ? 'Chưa có bản nào. Voucher đang được kiểm tra bằng ngưỡng mặc định của quy tắc v6.2.'
              : 'Chưa có bản nào, nên cửa hàng chưa nhận giao dịch mới loại này.'}
          </p>
        )}
        {older.map((policy) => (
          <details key={policy.id}>
            <summary className="min-h-11 cursor-pointer py-3 font-medium">{titleOf(policy)}</summary>
            <div className="space-y-2">
              <Version name={name} policy={policy} />
            </div>
          </details>
        ))}
      </div>
    </FormPageSection>
  );
};

/** The rules of money the shop follows. Each approval is a new version with who and why. */
export const Page = () => {
  const { opened, policies } = useLoaderData<typeof loader>();
  const session = useOutletContext<IAdminSession>();
  const { revalidate } = useRevalidator();
  const versions = policies.find(({ name }) => name === opened)?.versions ?? [];
  const [current] = versions;
  return (
    <ListPage
      title="Chính sách nghiệp vụ"
      subtitle="Mỗi lần duyệt lưu thành một bản mới, kèm người duyệt và lý do. Giao dịch đã chốt giữ nguyên điều khoản cũ."
    >
      <div className="space-y-4">
        <nav aria-label="Chính sách">
          <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {policies.map(({ name, versions: [latest] }) => (
              <li key={name}>
                <Link
                  to={{ search: `?name=${name}` }}
                  preventScrollReset
                  aria-current={name === opened ? 'page' : undefined}
                  className={cn(
                    'flex h-full min-h-11 flex-wrap items-center justify-between gap-2 rounded-card border bg-surface px-3.5 py-2.5 text-sm font-medium dark:bg-boxdark',
                    name === opened
                      ? 'border-brand dark:border-brand-glow'
                      : 'border-ivory-line hover:border-brand dark:border-strokedark',
                  )}
                >
                  {POLICIES[name].title}
                  <StateBadge name={name} current={latest} />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <ApprovalForm
            key={`${opened} ${current?.version ?? 0}`}
            name={opened}
            current={current}
            canApprove={opened !== 'pawn' || maySettleDisputes(session)}
            onSaved={revalidate}
          />
          <History name={opened} versions={versions} />
        </div>
      </div>
    </ListPage>
  );
};
