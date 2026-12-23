import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Timeline, type ITimelineItem } from '../../../src/organisms/timeline/timeline';

const SAMPLE_ITEMS: readonly ITimelineItem[] = [
  {
    id: 'step-1',
    title: 'Submitted',
    description: 'Initial photos uploaded',
    timestamp: '09:00',
    status: 'completed',
  },
  {
    id: 'step-2',
    title: 'Inspecting',
    description: 'Workshop review underway',
    timestamp: '11:30',
    meta: <span>Ref #BB-104</span>,
    status: 'current',
  },
  {
    id: 'step-3',
    title: 'Completed',
    status: 'upcoming',
  },
];

describe('Timeline', () => {
  it('renders semantic ordered list with aria-current="step" on current item in vertical mode', () => {
    render(<Timeline items={SAMPLE_ITEMS} aria-label="Service history" />);

    const list = screen.getByRole('list', { name: 'Service history' });
    expect(list.tagName).toBe('OL');
    expect(list).toHaveAttribute('data-orientation', 'vertical');

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]).not.toHaveAttribute('aria-current');
    expect(items[1]).toHaveAttribute('aria-current', 'step');
    expect(items[2]).not.toHaveAttribute('aria-current');

    expect(screen.getByText('Initial photos uploaded')).toBeInTheDocument();
    expect(screen.getByText('11:30')).toBeInTheDocument();
    expect(screen.getByText('Ref #BB-104')).toBeInTheDocument();
  });

  it('renders horizontal step progress with step numbers and statuses', () => {
    render(<Timeline orientation="horizontal" items={SAMPLE_ITEMS} />);

    const list = screen.getByRole('list');
    expect(list).toHaveAttribute('data-orientation', 'horizontal');
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')[1]).toHaveAttribute('aria-current', 'step');
  });

  it('renders warning, danger, and custom iconName statuses', () => {
    render(
      <Timeline
        items={[
          { id: 'w', title: 'Action needed', status: 'warning' },
          { id: 'd', title: 'Cancelled', status: 'danger' },
          { id: 'i', title: 'Shipped', status: 'completed', iconName: 'truck' },
        ]}
      />,
    );

    const listItems = screen.getAllByRole('listitem');
    expect(listItems[0]).toHaveAttribute('data-status', 'warning');
    expect(listItems[1]).toHaveAttribute('data-status', 'danger');
    expect(listItems[2]).toHaveAttribute('data-status', 'completed');
  });
});
