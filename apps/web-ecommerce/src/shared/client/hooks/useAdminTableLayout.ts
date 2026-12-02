'use client';
import { useEffect, useState, type RefObject } from 'react';
import { catalogTableLayout } from '@/shared/catalog-table-layout';

// The table header is at least 40px tall (compact-workspaces.css) plus its 1px rule; a cell with taller content (the
// product list's select-all box) makes it taller. Its height is taken from the cells' content, never from the row:
// while a list loads, its table stretches to the full height and the header row grew with it, which changed the page
// size, which reloaded the list, which shrank the header again — the lists flickered between page sizes without end.
const HEADER_HEIGHT = 41;
const headerHeight = (region: HTMLElement) => {
  let height = HEADER_HEIGHT;
  for (const cell of region.querySelectorAll<HTMLElement>('thead th')) {
    const style = getComputedStyle(cell);
    const content = Math.max(0, ...Array.from(cell.children, (child) => child.getBoundingClientRect().height));
    if (content) height = Math.max(height, content + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom));
  }
  return Math.ceil(height);
};

export default function useAdminTableLayout(workspaceRef: RefObject<HTMLDivElement | null>) {
  const [pageSize, setPageSize] = useState(0);
  useEffect(() => {
    const workspace = workspaceRef.current;
    const region = workspace?.querySelector<HTMLElement>('.admin-table-scroll');
    if (!workspace || !region) return;
    let frame = 0;
    const measure = () => {
      if (window.matchMedia('(max-width: 767px)').matches) {
        workspace.style.removeProperty('--catalog-row-height');
        setPageSize(10);
        return;
      }
      const layout = catalogTableLayout(region.clientHeight - headerHeight(region));
      if (!layout) return;
      workspace.style.setProperty('--catalog-row-height', `${layout.rowHeight}px`);
      setPageSize(layout.pageSize);
    };
    const resize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(region);
    window.addEventListener('resize', resize);
    resize();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(frame);
    };
  }, [workspaceRef]);
  return pageSize;
}
