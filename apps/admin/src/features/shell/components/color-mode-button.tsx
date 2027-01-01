import { IconButton, IconSwap } from '@mu/ui';
import { isDarkShown, useAppearance } from '../../appearance/utils/appearance';
import { revealTheme } from '../../appearance/utils/reveal';
import { HEADER_BUTTON } from '../utils/header-button';

export const ColorModeButton = () => {
  const isDark = isDarkShown(useAppearance());
  return (
    <IconButton
      variant="ghost"
      shape="circle"
      className={HEADER_BUTTON}
      aria-label={isDark ? 'Dùng giao diện sáng' : 'Dùng giao diện tối'}
      onClick={({ currentTarget }) => {
        revealTheme(isDark ? 'light' : 'dark', currentTarget);
      }}
    >
      <IconSwap name="moon" swappedName="sun" isSwapped={isDark} />
    </IconButton>
  );
};
