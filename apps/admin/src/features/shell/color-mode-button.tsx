import { Icon, IconButton, useColorMode } from '@mu/ui';

export const ColorModeButton = () => {
  const [mode, setMode] = useColorMode();
  const isDark = mode === 'dark';
  return (
    <IconButton
      variant="ghost"
      aria-label={isDark ? 'Dùng giao diện sáng' : 'Dùng giao diện tối'}
      onClick={() => {
        setMode(isDark ? 'light' : 'dark');
      }}
    >
      <Icon name={isDark ? 'sun' : 'moon'} size={18} />
    </IconButton>
  );
};
