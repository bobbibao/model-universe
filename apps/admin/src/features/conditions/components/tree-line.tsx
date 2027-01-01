import { cn, Icon } from '@mu/ui';
import type { ReactNode } from 'react';
import type { ITreeRow } from '../utils/condition-tree';

const INDENT_PX = 16;
const DEEPEST_INDENT = 6;

interface ITreeLineProps extends ITreeRow {
  readonly isOpen: boolean;
  readonly onToggle: () => void;
  readonly isMarked?: boolean;
  readonly children: ReactNode;
}

/** One condition at its depth, with the arrow that opens its branch. */
export const TreeLine = ({
  node,
  depth,
  hasChildren,
  isOpen,
  onToggle,
  isMarked = false,
  children,
}: ITreeLineProps) => (
  <li
    className={cn(
      'flex min-h-11 items-center gap-1 rounded-control pr-2',
      isMarked && 'bg-brand-soft dark:bg-brand/20',
    )}
    style={{ paddingInlineStart: `${Math.min(depth, DEEPEST_INDENT) * INDENT_PX}px` }}
  >
    {hasChildren ? (
      <button
        type="button"
        aria-expanded={isOpen}
        aria-label={`${isOpen ? 'Đóng' : 'Mở'} nhánh ${node.nameVi}`}
        onClick={onToggle}
        className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-control text-ink-muted hover:bg-fill focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:text-bodydark dark:hover:bg-meta-4"
      >
        <Icon name={isOpen ? 'chevron-down' : 'chevron-right'} size={16} />
      </button>
    ) : (
      <span className="w-11 shrink-0" />
    )}
    {children}
  </li>
);
