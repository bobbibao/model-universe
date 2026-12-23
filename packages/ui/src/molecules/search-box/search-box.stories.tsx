import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { SearchBox } from './search-box';

const meta = {
  title: 'Molecules/SearchBox',
  component: SearchBox,
  tags: ['autodocs'],
  args: {
    placeholder: 'Search models, brands, SKUs...',
    'aria-label': 'Search catalog',
    clearLabel: 'Clear search',
    isLoading: false,
    disabled: false,
  },
} satisfies Meta<typeof SearchBox>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <div className="max-w-md">
      <SearchBox {...args} />
    </div>
  ),
};

export const LoadingWithQuery: Story = {
  args: {
    defaultValue: 'MGEX Strike Freedom',
    isLoading: true,
  },
  render: (args) => (
    <div className="max-w-md">
      <SearchBox {...args} />
    </div>
  ),
};

const ControlledSearchDemo = () => {
  const [query, setQuery] = useState('Gundam');
  const [debouncedQuery, setDebouncedQuery] = useState('Gundam');
  const [submittedQuery, setSubmittedQuery] = useState('');

  return (
    <div className="flex max-w-md flex-col gap-3">
      <SearchBox
        aria-label="Search products"
        placeholder="Type to search..."
        value={query}
        onValueChange={setQuery}
        debounceMs={250}
        onDebouncedChange={setDebouncedQuery}
        onSearchSubmit={setSubmittedQuery}
      />
      <p className="text-xs text-muted dark:text-bodydark">
        Debounced: {debouncedQuery || '(empty)'} | Submitted: {submittedQuery || '(none)'}
      </p>
    </div>
  );
};

export const InteractiveDebounced: Story = {
  render: () => <ControlledSearchDemo />,
};
