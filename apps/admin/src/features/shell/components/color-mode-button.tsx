import { IconButton, IconSwap } from '@mu/ui';
import { changeAppearance, isDarkShown, useAppearance } from '../../appearance/utils/appearance';
import { HEADER_BUTTON } from '../utils/header-button';

export const ColorModeButton = () => {
  const isDark = isDarkShown(useAppearance());
  return (
    <IconButton
      variant="ghost"
      shape="circle"
      className={HEADER_BUTTON}
      aria-label={isDark ? 'Dùng giao diện sáng' : 'Dùng giao diện tối'}
      onClick={() => {
        changeAppearance({ theme: isDark ? 'light' : 'dark' });
      }}
    >
      <IconSwap name="moon" swappedName="sun" isSwapped={isDark} />
    </IconButton>
  );
};
