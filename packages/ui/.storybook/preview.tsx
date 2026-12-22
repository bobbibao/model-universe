import type { Preview } from '@storybook/react-vite';
import '../src/tokens/theme.css';

const preview: Preview = {
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    backgrounds: {
      options: {
        paper: { name: 'Cream Paper', value: '#f5f1e8' },
        surface: { name: 'White Surface', value: '#ffffff' },
        navy: { name: 'Navy Ground', value: '#102a43' },
      },
    },
  },
};

export default preview;
