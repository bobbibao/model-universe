import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type JSX } from 'react';
import { Button } from '../../atoms/button';
import { Icon } from '../../atoms/icon';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './dropdown-menu';

const meta = {
  title: 'Molecules/DropdownMenu',
  component: DropdownMenu,
  tags: ['autodocs'],
} satisfies Meta<typeof DropdownMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

export const DeclarativeAccountMenu: Story = {
  render: () => (
    <DropdownMenu
      trigger={
        <Button variant="secondary" trailingIcon={<Icon name="chevron-down" size={16} />}>
          Account
        </Button>
      }
      items={[
        { id: 'label', kind: 'label', label: 'Collector account' },
        { id: 'store', label: 'Storefront', leadingIcon: <Icon name="bag" size={16} />, shortcut: 'G S' },
        { id: 'profile', label: 'Profile', leadingIcon: <Icon name="user" size={16} />, shortcut: 'G P' },
        { id: 'settings', label: 'Preferences', leadingIcon: <Icon name="settings" size={16} />, isDisabled: true },
        { id: 'sep', kind: 'separator' },
        { id: 'logout', label: 'Sign out', leadingIcon: <Icon name="logout" size={16} />, tone: 'danger' },
      ]}
    />
  ),
};

const CompoundExample = (): JSX.Element => {
  const [isCompact, setIsCompact] = useState(false);
  const [hasStockOnly, setHasStockOnly] = useState(true);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" leadingIcon={<Icon name="columns" size={16} />}>
          Table view
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuLabel>Display</DropdownMenuLabel>
        <DropdownMenuGroup>
          <DropdownMenuCheckboxItem
            checked={isCompact}
            onCheckedChange={(isChecked) => {
              setIsCompact(isChecked);
            }}
          >
            Compact rows
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem
            checked={hasStockOnly}
            onCheckedChange={(isChecked) => {
              setHasStockOnly(isChecked);
            }}
          >
            In-stock only
          </DropdownMenuCheckboxItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem leadingIcon={<Icon name="refresh" size={16} />}>Reset view</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export const CompoundWithCheckboxes: Story = {
  render: () => <CompoundExample />,
};
