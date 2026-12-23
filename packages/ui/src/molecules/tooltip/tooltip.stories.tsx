import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../../atoms/button';
import { Icon } from '../../atoms/icon';
import { IconButton } from '../../atoms/icon-button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './tooltip';

const meta = {
  title: 'Molecules/Tooltip',
  component: Tooltip,
  tags: ['autodocs'],
  args: {
    content: 'Verified Bandai Spirits distributor warranty',
    side: 'top',
    delayDuration: 200,
    hasArrow: true,
    isDisabled: false,
  },
} satisfies Meta<typeof Tooltip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <div className="flex items-center justify-center p-12">
      <Tooltip {...args}>
        <Button variant="secondary" leadingIcon={<Icon name="shield" size={16} />}>
          Authenticity
        </Button>
      </Tooltip>
    </div>
  ),
};

export const Placements: Story = {
  render: () => (
    <TooltipProvider delayDuration={100}>
      <div className="flex flex-wrap items-center justify-center gap-4 p-12">
        <Tooltip content="Top placement" side="top">
          <Button variant="secondary">Top</Button>
        </Tooltip>
        <Tooltip content="Right placement" side="right">
          <Button variant="secondary">Right</Button>
        </Tooltip>
        <Tooltip content="Bottom placement" side="bottom">
          <Button variant="secondary">Bottom</Button>
        </Tooltip>
        <Tooltip content="Left placement" side="left">
          <Button variant="secondary">Left</Button>
        </Tooltip>
      </div>
    </TooltipProvider>
  ),
};

export const Compound: Story = {
  render: () => (
    <TooltipProvider delayDuration={150}>
      <div className="flex items-center justify-center p-12">
        <Tooltip>
          <TooltipTrigger asChild>
            <IconButton aria-label="Copy SKU" variant="secondary">
              <Icon name="copy" size={18} />
            </IconButton>
          </TooltipTrigger>
          <TooltipContent side="bottom">Copy SKU to clipboard</TooltipContent>
        </Tooltip>
      </div>
    </TooltipProvider>
  ),
};
