import { Avatar, DropdownMenu, Icon, useToast } from '@mu/ui';
import { useNavigate } from 'react-router';
import { problemMessage } from '../../../lib/api/api-problem';
import { type IAdminSession, signOut } from '../../session/utils/session';
import { APPEARANCE_PAGE } from '../utils/navigation';

const roleLabel = ({ role, isOwner }: IAdminSession): string => {
  if (isOwner) return 'Quản trị viên chính';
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
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full py-1 pr-1 pl-1 text-left transition-colors hover:bg-mist-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mist-ink xl:pl-4"
        >
          <span className="sr-only">Tài khoản của bạn</span>
          <span className="hidden flex-col text-right leading-tight xl:flex">
            <span className="max-w-44 truncate text-sm font-semibold text-mist-ink">{session.name}</span>
            <span className="text-xs text-mist-muted">{roleLabel(session)}</span>
          </span>
          <Avatar size="sm" tone="mist" name={session.name} aria-hidden="true" />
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
          id: 'appearance',
          label: APPEARANCE_PAGE.label,
          leadingIcon: <Icon name="settings" size={16} />,
          onSelect: () => void navigate(APPEARANCE_PAGE.path),
        },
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
