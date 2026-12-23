import type { Meta, StoryObj } from '@storybook/react-vite';
import { ProductGallery, type IProductGalleryImage } from './product-gallery';

const createAngleSvg = (label: string, accent: string): string =>
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">` +
      `<rect width="600" height="600" fill="#eaf0f5"/>` +
      `<rect x="90" y="220" width="420" height="150" rx="34" fill="${accent}"/>` +
      `<circle cx="190" cy="370" r="42" fill="#d4af65"/>` +
      `<circle cx="410" cy="370" r="42" fill="#d4af65"/>` +
      `<text x="300" y="160" font-family="sans-serif" font-size="26" font-weight="600" text-anchor="middle" fill="#102a43">${label}</text>` +
      `</svg>`,
  );

const sampleImages: readonly IProductGalleryImage[] = [
  { id: 'front', src: createAngleSvg('FRONT 3/4 VIEW', '#102a43'), alt: 'Porsche 911 GT3 RS - Front 3/4' },
  { id: 'side', src: createAngleSvg('SIDE PROFILE', '#087f5b'), alt: 'Porsche 911 GT3 RS - Side' },
  { id: 'rear', src: createAngleSvg('REAR WING DETAIL', '#1f4466'), alt: 'Porsche 911 GT3 RS - Rear' },
  { id: 'cabin', src: createAngleSvg('INTERIOR COCKPIT', '#c2331b'), alt: 'Porsche 911 GT3 RS - Interior' },
];

const meta: Meta<typeof ProductGallery> = {
  title: 'Organisms/ProductGallery',
  component: ProductGallery,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div className="max-w-[540px]">
        <Story />
      </div>
    ),
  ],
  args: {
    images: sampleImages,
    productName: 'Porsche 911 GT3 RS 1:18 AUTOart',
    toolbarLabel: 'Ảnh chụp thực tế tại studio Model Universe',
    isSoldOut: false,
    locale: 'vi',
  },
  argTypes: {
    locale: {
      control: 'inline-radio',
      options: ['vi', 'en'],
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const MultiAngleStudio: Story = {};

export const SinglePhoto: Story = {
  args: {
    images: [sampleImages[0]!],
  },
};

export const SoldOutOverlay: Story = {
  args: {
    isSoldOut: true,
  },
};

export const EmptyPlaceholder: Story = {
  args: {
    images: [],
  },
};

export const EnglishGallery: Story = {
  args: {
    locale: 'en',
    toolbarLabel: 'Actual studio photos',
  },
};
