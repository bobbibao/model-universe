import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  DashboardGrid,
  DashboardGridItem,
  dashboardGridItemVariants,
} from '../../../src/templates/dashboard-grid/dashboard-grid';

describe('dashboardGridItemVariants', () => {
  it('maps every colSpan variant to its 12-column desktop span', () => {
    expect(dashboardGridItemVariants({ colSpan: 'full' })).toContain('lg:col-span-12');
    expect(dashboardGridItemVariants({ colSpan: 'half' })).toContain('lg:col-span-6');
    expect(dashboardGridItemVariants({ colSpan: 'third' })).toContain('lg:col-span-4');
    expect(dashboardGridItemVariants({ colSpan: 'twoThirds' })).toContain('lg:col-span-8');
    expect(dashboardGridItemVariants({ colSpan: 'quarter' })).toContain('lg:col-span-3');
    expect(dashboardGridItemVariants({ colSpan: 'threeQuarters' })).toContain('lg:col-span-9');
  });
});

describe('DashboardGrid', () => {
  it('renders structured header, periodBar, KPI strip, notices, and 12-column grid items', () => {
    const { container } = render(
      <DashboardGrid
        notices={<div role="status">Dữ liệu phát triển [DEV]</div>}
        title="Kết quả kinh doanh"
        subtitle="Tổng hợp doanh thu, dòng tiền và hiệu quả bán hàng"
        actions={<button type="button">Xuất báo cáo</button>}
        periodBar={<div>Tháng 12/2026</div>}
        kpiColumns={6}
        kpis={
          <>
            <div>KPI 1</div>
            <div>KPI 2</div>
          </>
        }
      >
        <DashboardGridItem colSpan="twoThirds">Biểu đồ doanh thu</DashboardGridItem>
        <DashboardGridItem colSpan="third">Tỷ trọng kênh bán</DashboardGridItem>
      </DashboardGrid>,
    );

    expect(screen.getByRole('status')).toHaveTextContent('Dữ liệu phát triển [DEV]');
    expect(screen.getByRole('heading', { level: 1, name: 'Kết quả kinh doanh' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xuất báo cáo' })).toBeInTheDocument();
    expect(screen.getByText('Tháng 12/2026')).toBeInTheDocument();

    const kpis = container.querySelector('[data-slot="dashboard-kpis"]');
    expect(kpis).toHaveClass('grid-cols-1', 'sm:grid-cols-2', 'lg:grid-cols-3', '2xl:grid-cols-6');

    const grid = container.querySelector('[data-slot="dashboard-grid"]');
    expect(grid).toHaveClass('grid-cols-1', 'gap-5', 'lg:grid-cols-12');

    const items = container.querySelectorAll('[data-slot="dashboard-grid-item"]');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveAttribute('data-col-span', 'twoThirds');
    expect(items[0]).toHaveClass('lg:col-span-8');
    expect(items[1]).toHaveAttribute('data-col-span', 'third');
    expect(items[1]).toHaveClass('lg:col-span-4');
  });

  it('supports a custom header slot and defaults KPI strip to 4 columns', () => {
    const { container } = render(
      <DashboardGrid header={<div>Custom dashboard header</div>} kpis={<div>KPI card</div>}>
        <DashboardGridItem>Full width card</DashboardGridItem>
      </DashboardGrid>,
    );

    expect(screen.getByText('Custom dashboard header')).toBeInTheDocument();
    expect(container.querySelector('[data-slot="dashboard-kpis"]')).toHaveClass('xl:grid-cols-4');
    expect(container.querySelector('[data-slot="dashboard-grid-item"]')).toHaveClass('lg:col-span-12');
  });
});
