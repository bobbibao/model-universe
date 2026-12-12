'use client';

import { useEffect, useRef } from 'react';
import { useLocale } from 'next-intl';
import { usePathname } from 'next/navigation';
import { pageScrollLocked } from '@/shared/client/utils/scrollLock';

/** A floating handle for the native document scroll; it never intercepts wheel or touch. */
export default function BrandedScrollbar() {
  const locale = useLocale();
  const rail = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLDivElement>(null);
  const geometry = useRef({ travel: 0, max: 0 });
  const drag = useRef<{ pointer: number; startY: number; startScroll: number } | undefined>(undefined);
  const pathname = usePathname();

  // A new page never starts frozen: a lock left behind by a dialog of the previous page is cleared once the new page
  // has mounted (its own dialogs lock again through lockPageScroll).
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (!pageScrollLocked() && document.body.style.overflow === 'hidden') document.body.style.overflow = '';
      if (!pageScrollLocked() && document.documentElement.style.overflow === 'hidden')
        document.documentElement.style.overflow = '';
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname]);

  // Field report for a page that stays still under a wheel or swipe although it has room to scroll (seen after
  // entering pages on some devices, never reproduced here): one report per page, layout facts only.
  useEffect(() => {
    const enteredAt = performance.now();
    let reported = false;
    let pending: ReturnType<typeof setTimeout> | undefined;
    let moved = false;
    const onScroll = () => {
      moved = true;
    };
    const probe = (event: Event, down: boolean, x: number, y: number) => {
      // A dialog holds the page still on purpose; only a page nothing should be holding is worth a report.
      if (reported || pending || pageScrollLocked()) return;
      const root = document.documentElement;
      const room = down ? root.scrollHeight - innerHeight - scrollY : scrollY;
      if (room < 40) return;
      moved = false;
      const before = scrollY;
      pending = setTimeout(() => {
        pending = undefined;
        if (moved || scrollY !== before || reported) return;
        reported = true;
        const style = (node: Element) => {
          const value = getComputedStyle(node);
          return `${node.tagName.toLowerCase()}${node.id ? `#${node.id}` : ''}.${String(node.className).slice(0, 60)} ov=${value.overflowY} os=${value.overscrollBehaviorY} pe=${value.pointerEvents} ${node.scrollHeight}/${node.clientHeight}`;
        };
        const chain: string[] = [];
        for (let node = document.elementFromPoint(x, y); node && chain.length < 10; node = node.parentElement)
          chain.push(style(node));
        void fetch('/api/diagnostics/stuck-scroll', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          keepalive: true,
          body: JSON.stringify({
            path: location.pathname,
            input: event.type,
            prevented: event.defaultPrevented,
            sinceEnterMs: Math.round(performance.now() - enteredAt),
            viewport: `${innerWidth}x${innerHeight}`,
            scroll: `${scrollY}/${root.scrollHeight}`,
            html: `${root.className} ${root.getAttribute('style') || ''} ${style(root)}`,
            body: `${document.body.getAttribute('style') || ''} ${style(document.body)}`,
            locked: pageScrollLocked(),
            active: document.activeElement?.tagName,
            dialogs: document.querySelectorAll('dialog[open], [aria-modal="true"], [inert]').length,
            chain,
          }),
        }).catch(() => undefined);
      }, 350);
    };
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && Math.abs(event.deltaY) > Math.abs(event.deltaX) && Math.abs(event.deltaY) >= 4)
        probe(event, event.deltaY > 0, event.clientX, event.clientY);
    };
    let touch: { x: number; y: number } | undefined;
    const onTouchStart = (event: TouchEvent) => {
      touch = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : undefined;
    };
    const onTouchEnd = (event: TouchEvent) => {
      const end = event.changedTouches[0];
      if (touch && end && Math.abs(end.clientY - touch.y) > 60 && Math.abs(end.clientX - touch.x) < 40)
        probe(event, end.clientY < touch.y, touch.x, touch.y);
      touch = undefined;
    };
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      clearTimeout(pending);
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [pathname]);

  useEffect(() => {
    const element = rail.current!;
    const handle = thumb.current!;
    const root = document.documentElement;
    const media = matchMedia('(hover: hover) and (pointer: fine) and (forced-colors: none)');
    let frame = 0;
    let hide: ReturnType<typeof setTimeout>;
    const activeContainers = new Map<HTMLElement, ReturnType<typeof setTimeout>>();
    const measure = () => {
      frame = 0;
      if (!media.matches) return;
      const max = Math.max(0, root.scrollHeight - innerHeight);
      const height = element.clientHeight;
      const size = Math.min(height, Math.max(48, (height * innerHeight) / Math.max(innerHeight, root.scrollHeight)));
      geometry.current = { max, travel: Math.max(0, height - size) };
      handle.style.height = `${size}px`;
      handle.style.transform = `translateY(${max ? Math.min(1, Math.max(0, scrollY / max)) * geometry.current.travel : 0}px)`;
      const locked =
        getComputedStyle(document.body).overflowY === 'hidden' || getComputedStyle(root).overflowY === 'hidden';
      element.dataset.overflow = String(max > 0 && !locked);
      element.setAttribute('aria-valuenow', String(Math.round(max ? (scrollY / max) * 100 : 0)));
    };
    const requestMeasure = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const enable = () => {
      root.classList.toggle('has-floating-scrollbar', media.matches);
      element.hidden = !media.matches;
      requestMeasure();
    };
    const onScroll = (event: Event) => {
      if (!media.matches) return;
      const target = event.target;
      if (target === document) {
        element.dataset.active = 'true';
        clearTimeout(hide);
        hide = setTimeout(() => {
          element.dataset.active = 'false';
        }, 1100);
        requestMeasure();
      } else if (target instanceof HTMLElement) {
        target.dataset.scrolling = 'true';
        clearTimeout(activeContainers.get(target));
        activeContainers.set(
          target,
          setTimeout(() => {
            delete target.dataset.scrolling;
            activeContainers.delete(target);
          }, 1100),
        );
      }
    };
    const resize = new ResizeObserver(requestMeasure);
    resize.observe(document.body);
    const locks = new MutationObserver(requestMeasure);
    locks.observe(document.body, { attributes: true, attributeFilter: ['style', 'class'] });
    locks.observe(root, { attributes: true, attributeFilter: ['style', 'class'] });
    media.addEventListener('change', enable);
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', requestMeasure, { passive: true });
    enable();
    return () => {
      root.classList.remove('has-floating-scrollbar');
      resize.disconnect();
      locks.disconnect();
      media.removeEventListener('change', enable);
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', requestMeasure);
      cancelAnimationFrame(frame);
      clearTimeout(hide);
      for (const [container, timer] of activeContainers) {
        clearTimeout(timer);
        delete container.dataset.scrolling;
      }
    };
  }, []);

  const moveTo = (top: number) => window.scrollTo({ top, behavior: 'instant' });
  return (
    <div
      ref={rail}
      className="mu-floating-scrollbar"
      hidden
      role="scrollbar"
      aria-label={locale === 'vi' ? 'Cuộn trang' : 'Scroll page'}
      aria-controls="workspace-page"
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={0}
      tabIndex={0}
      onKeyDown={(event) => {
        const offsets: Record<string, number> = {
          ArrowDown: 80,
          ArrowUp: -80,
          PageDown: innerHeight * 0.8,
          PageUp: -innerHeight * 0.8,
        };
        if (event.key === 'Home' || event.key === 'End' || event.key in offsets) {
          event.preventDefault();
          moveTo(event.key === 'Home' ? 0 : event.key === 'End' ? geometry.current.max : scrollY + offsets[event.key]);
        }
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        const handle = thumb.current!;
        if (event.target !== handle) {
          const position = event.clientY - event.currentTarget.getBoundingClientRect().top - handle.clientHeight / 2;
          moveTo(geometry.current.travel ? (position / geometry.current.travel) * geometry.current.max : 0);
        }
        drag.current = { pointer: event.pointerId, startY: event.clientY, startScroll: scrollY };
        event.currentTarget.dataset.dragging = 'true';
        event.currentTarget.setPointerCapture(event.pointerId);
        event.preventDefault();
        event.currentTarget.focus({ preventScroll: true });
      }}
      onPointerMove={(event) => {
        const current = drag.current;
        if (!current || current.pointer !== event.pointerId) return;
        moveTo(
          current.startScroll +
            ((event.clientY - current.startY) / Math.max(1, geometry.current.travel)) * geometry.current.max,
        );
      }}
      onLostPointerCapture={() => {
        drag.current = undefined;
        if (rail.current) rail.current.dataset.dragging = 'false';
      }}
      onPointerUp={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId))
          event.currentTarget.releasePointerCapture(event.pointerId);
      }}
      onPointerCancel={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId))
          event.currentTarget.releasePointerCapture(event.pointerId);
      }}
    >
      <div ref={thumb} className="mu-floating-scrollbar-thumb" />
    </div>
  );
}
