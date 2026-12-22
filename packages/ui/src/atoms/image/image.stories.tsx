import type { Meta, StoryObj } from '@storybook/react-vite';
import { Image } from './image';

const SAMPLE_MODEL_DATA_URI =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480" viewBox="0 0 480 480">' +
      '<rect width="480" height="480" fill="#eaf0f5"/>' +
      '<rect x="130" y="96" width="220" height="288" rx="22" fill="#102a43"/>' +
      '<circle cx="240" cy="196" r="54" fill="#3bc79a"/>' +
      '<rect x="174" y="286" width="132" height="22" rx="11" fill="#d4af65"/>' +
      '</svg>',
  );

const meta = {
  title: 'Atoms/Image',
  component: Image,
  tags: ['autodocs'],
  args: {
    src: SAMPLE_MODEL_DATA_URI,
    alt: 'Mô hình sưu tầm tỷ lệ 1/100',
    fit: 'contain',
    aspectRatio: 'square',
    isStage: true,
    isFill: true,
    containerClassName: 'w-64 rounded-card',
  },
  argTypes: {
    fit: {
      control: 'inline-radio',
      options: ['cover', 'contain'],
    },
    aspectRatio: {
      control: 'inline-radio',
      options: ['auto', 'square', 'fourThree', 'wide'],
    },
  },
} satisfies Meta<typeof Image>;

export default meta;
type Story = StoryObj<typeof meta>;

export const StudioStage: Story = {};

export const FallbackPlaceholder: Story = {
  args: {
    src: null,
    alt: 'Chưa có hình sản phẩm',
    fit: 'cover',
  },
};
