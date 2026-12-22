import type { Meta, StoryObj } from '@storybook/react-vite';
import { Avatar } from './avatar';

const SAMPLE_AVATAR_DATA_URI =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><rect width="128" height="128" fill="#102a43"/><circle cx="64" cy="50" r="22" fill="#d4af65"/><path d="M26 116c8-22 24-32 38-32s30 10 38 32" fill="#d4af65"/></svg>',
  );

const meta = {
  title: 'Atoms/Avatar',
  component: Avatar,
  tags: ['autodocs'],
  args: {
    firstName: 'An',
    lastName: 'Nguyễn',
    size: 'md',
    tone: 'brand',
  },
  argTypes: {
    size: {
      control: 'inline-radio',
      options: ['xs', 'sm', 'md', 'lg', 'xl'],
    },
    tone: {
      control: 'inline-radio',
      options: ['brand', 'navy', 'gold', 'neutral'],
    },
  },
} satisfies Meta<typeof Avatar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Initials: Story = {};

export const WithImage: Story = {
  args: {
    src: SAMPLE_AVATAR_DATA_URI,
    name: 'Nguyễn Văn An',
  },
};

export const SizesAndTones: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Avatar size="xs" tone="neutral" name="Trần Minh" />
      <Avatar size="sm" tone="brand" firstName="Bảo" lastName="Lê" />
      <Avatar size="md" tone="navy" name="Phạm Quốc Huy" />
      <Avatar size="lg" tone="gold" firstName="Đạt" lastName="Hoàng" />
      <Avatar size="xl" tone="brand" src={SAMPLE_AVATAR_DATA_URI} name="Nguyễn Văn An" />
    </div>
  ),
};
