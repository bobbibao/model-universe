import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type JSX } from 'react';
import { Button } from '../../atoms/button';
import { Checkbox } from '../../atoms/checkbox';
import { Select } from '../../atoms/select';
import { FilterBar, type IActiveFilterChip } from './filter-bar';

const meta = {
  title: 'Organisms/FilterBar',
  component: FilterBar,
  tags: ['autodocs'],
} satisfies Meta<typeof FilterBar>;

export default meta;
type Story = StoryObj<typeof meta>;

const InteractiveCatalogFilterBar = (): JSX.Element => {
  const [search, setSearch] = useState('Hi-Nu');
  const [grade, setGrade] = useState<string>('rg');
  const [sort, setSort] = useState<string>('newest');
  const [isInStockOnly, setIsInStockOnly] = useState(true);

  const activeFilters: IActiveFilterChip[] = [];
  if (search.trim() !== '') {
    activeFilters.push({
      id: 'search',
      group: 'Query',
      label: search,
      onRemove: () => {
        setSearch('');
      },
    });
  }
  if (grade !== 'all') {
    activeFilters.push({
      id: 'grade',
      group: 'Grade',
      label: grade.toUpperCase(),
      onRemove: () => {
        setGrade('all');
      },
    });
  }
  if (isInStockOnly) {
    activeFilters.push({
      id: 'in-stock',
      label: 'In stock only',
      onRemove: () => {
        setIsInStockOnly(false);
      },
    });
  }

  return (
    <FilterBar
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search kits, grades, SKU..."
      activeFilters={activeFilters}
      onClearAll={() => {
        setSearch('');
        setGrade('all');
        setIsInStockOnly(false);
      }}
      sortControl={
        <Select
          aria-label="Sort by"
          value={sort}
          onValueChange={setSort}
          className="w-44"
          options={[
            { value: 'newest', label: 'Newest arrivals' },
            { value: 'price_asc', label: 'Price: Low to high' },
            { value: 'price_desc', label: 'Price: High to low' },
          ]}
        />
      }
      actions={<Button variant="secondary">Export CSV</Button>}
    >
      <Select
        aria-label="Grade"
        value={grade}
        onValueChange={setGrade}
        className="w-36"
        options={[
          { value: 'all', label: 'All grades' },
          { value: 'hg', label: 'HG 1/144' },
          { value: 'rg', label: 'RG 1/144' },
          { value: 'mg', label: 'MG 1/100' },
        ]}
      />
      <Checkbox
        label="In stock"
        checked={isInStockOnly}
        onCheckedChange={(checked) => {
          setIsInStockOnly(checked === true);
        }}
      />
    </FilterBar>
  );
};

export const CatalogFilters: Story = {
  render: () => <InteractiveCatalogFilterBar />,
};

export const SearchOnly: Story = {
  args: {
    searchValue: '',
    onSearchChange: () => undefined,
    searchPlaceholder: 'Filter by order number or customer phone...',
    actions: <Button variant="primary">New order</Button>,
  },
};
