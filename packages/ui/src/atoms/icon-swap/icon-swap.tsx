import { cn } from '../../lib/cn';
import { Icon, type IconName } from '../icon';

const ICON_CLASS = 'col-start-1 row-start-1 transition-[opacity,filter,scale] duration-250 ease-mu';
const AWAY_CLASS = 'scale-50 opacity-0 blur-[3px]';

export interface IIconSwapProps {
  readonly name: IconName;
  /** What stands in its place while `isSwapped`. */
  readonly swappedName: IconName;
  readonly isSwapped: boolean;
  readonly size?: number | undefined;
}

/** Two icons in one place: one melts into the other. */
export const IconSwap = ({ name, swappedName, isSwapped, size = 18 }: IIconSwapProps) => (
  <span aria-hidden="true" className="inline-grid shrink-0">
    <Icon name={name} size={size} className={cn(ICON_CLASS, isSwapped && AWAY_CLASS)} />
    <Icon name={swappedName} size={size} className={cn(ICON_CLASS, !isSwapped && AWAY_CLASS)} />
  </span>
);
