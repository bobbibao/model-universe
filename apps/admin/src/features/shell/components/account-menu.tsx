import { Avatar, DropdownMenu, Icon, useToast } from '@mu/ui';
import { useNavigate } from 'react-router';
import { problemMessage } from '../../../lib/api/api-problem';
import { type IAdminSession, signOut } from '../../session/utils/session';

const roleLabel = ({ role, isOwner }: IAdminSession): string => {
  if (isOwner) return 'Chủ cửa hàng';
  return role === 'ADMIN' ? 'Quản trị viên' : 'Nhân viên';
};

export const AccountMenu = ({ session }: { readonly session: IAdminSession }) => {
  const navigate = useNavigate();
  const { notify } = useToast();

  const leave = async (): Promise<void> => {
    try {
      await signOut();
      await navigate('/login');
    } catch (error) {
      notify({ tone: 'danger', title: problemMessage(error) });
    }
  };

  return (
    <DropdownMenu
      trigger={
        <button
          type="button"
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-control px-1.5 text-left hover:bg-fill focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:hover:bg-meta-4"
        >
          <span className="sr-only">Tài khoản của bạn</span>
          <span className="hidden flex-col text-right leading-tight xl:flex">
            <span className="max-w-44 truncate text-sm font-medium text-ink dark:text-white">{session.name}</span>
            <span className="text-xs text-muted dark:text-bodydark">{roleLabel(session)}</span>
          </span>
          <Avatar size="sm" name={session.name} aria-hidden="true" />
        </button>
      }
      items={[
        {
          id: 'who',
          kind: 'label',
          label: (
            <span className="flex flex-col normal-case">
              <span>{session.name}</span>
              <span className="text-xs font-normal">{session.email}</span>
              <span className="text-xs font-normal">{roleLabel(session)}</span>
            </span>
          ),
        },
        { id: 'line', kind: 'separator' },
        {
          id: 'sign-out',
          label: 'Đăng xuất',
          leadingIcon: <Icon name="logout" size={16} />,
          onSelect: () => void leave(),
        },
      ]}
    />
  );
};
