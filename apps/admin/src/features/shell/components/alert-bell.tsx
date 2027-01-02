import { cn, Icon, Popover } from '@mu/ui';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { IAdminSession } from '../../session/utils/session';
import { useStaffNews } from '../hooks/use-staff-news';
import { HEADER_BUTTON } from '../utils/header-button';
import { AlertPanel } from './alert-panel';

/**
 * How many alerts the person who is signed in has not looked at, behind a bell, and a card in the corner for each new
 * one about an order, unless somebody turned those off for this browser. Only an admin can open the alerts, so staff
 * get the cards without the bell.
 */
export const AlertBell = ({ session }: { readonly session: IAdminSession }) => {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const isAdmin = session.role === 'ADMIN';
  const { openCount, unseenCount, newestId } = useStaffNews(() => {
    if (isAdmin) setIsOpen(true);
    else void navigate('/orders');
  });

  if (!isAdmin) return null;
  return (
    <Popover
      label="Thông báo"
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      align="end"
      className="w-[min(25rem,calc(100vw-1.5rem))]"
      trigger={
        <button
          type="button"
          aria-label={unseenCount > 0 ? `${unseenCount} thông báo chưa xem` : 'Thông báo'}
          className={cn(
            'relative inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 data-[state=open]:bg-mist-card',
            HEADER_BUTTON,
          )}
        >
          <Icon name="bell" size={19} className={cn('origin-top', unseenCount > 0 && 'animate-ring')} />
          {unseenCount > 0 ? (
            <span
              key={unseenCount}
              className="absolute top-0.5 right-0 inline-flex h-[1.125rem] min-w-[1.125rem] animate-pop items-center justify-center rounded-full bg-danger px-1 text-[0.6875rem] leading-none font-semibold text-white tabular-nums"
            >
              {unseenCount > 99 ? '99+' : unseenCount}
            </span>
          ) : null}
        </button>
      }
    >
      <AlertPanel
        session={session}
        openCount={openCount}
        unseenCount={unseenCount}
        newestId={newestId}
        onClose={() => {
          setIsOpen(false);
        }}
      />
    </Popover>
  );
};
