import { IconButton, IconSwap, useColorMode } from '@mu/ui';
import { HEADER_BUTTON } from '../utils/header-button';

export const ColorModeButton = () => {
  const [mode, setMode] = useColorMode();
  const isDark = mode === 'dark';
  return (
    <IconButton
      variant="ghost"
      shape="circle"
      className={HEADER_BUTTON}
      aria-label={isDark ? 'Dùng giao diện sáng' : 'Dùng giao diện tối'}
      onClick={() => {
        setMode(isDark ? 'light' : 'dark');
      }}
    >
      <IconSwap name="moon" swappedName="sun" isSwapped={isDark} />
    </IconButton>
  );
};
