import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AnnouncementTicker,
  BannerCarousel,
  Carousel,
  SlidingShelf,
  type IAnnouncementTickerItem,
  type IBannerSlide,
} from '../../../src/organisms/carousel/carousel';

const mockScrollPrev = vi.fn();
const mockScrollNext = vi.fn();
const mockScrollTo = vi.fn();
const mockOn = vi.fn();
const mockOff = vi.fn();
let mockSelectedSnap = 0;
let mockSnapList = [0, 1, 2];
let canMockScrollPrev = false;
let canMockScrollNext = true;

vi.mock('embla-carousel-react', () => ({
  default: () => {
    const api = {
      selectedScrollSnap: () => mockSelectedSnap,
      scrollSnapList: () => mockSnapList,
      canScrollPrev: () => canMockScrollPrev,
      canScrollNext: () => canMockScrollNext,
      scrollPrev: mockScrollPrev,
      scrollNext: mockScrollNext,
      scrollTo: mockScrollTo,
      on: mockOn,
      off: mockOff,
    };
    return [vi.fn(), api] as const;
  },
}));

const setReducedMotion = (isReduced: boolean): void => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)' ? isReduced : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  });
};

afterEach(() => {
  mockScrollPrev.mockReset();
  mockScrollNext.mockReset();
  mockScrollTo.mockReset();
  mockOn.mockReset();
  mockOff.mockReset();
  mockSelectedSnap = 0;
  mockSnapList = [0, 1, 2];
  canMockScrollPrev = false;
  canMockScrollNext = true;
  setReducedMotion(false);
});

describe('Carousel', () => {
  it('renders accessible carousel region, slides, 44px arrow buttons, and filling autoplay dots', async () => {
    const user = userEvent.setup();
    const handleSelect = vi.fn();

    const { container } = render(
      <Carousel
        label="Featured kits"
        autoplayMs={5000}
        slideBasis="50%"
        gap="20px"
        previousLabel="Previous slide"
        nextLabel="Next slide"
        onSelectSlide={handleSelect}
      >
        <div>Slide A</div>
        <div>Slide B</div>
        <div>Slide C</div>
      </Carousel>,
    );

    const region = screen.getByRole('region', { name: 'Featured kits' });
    expect(region).toHaveAttribute('aria-roledescription', 'carousel');
    expect(region).toHaveAttribute('data-autoplay', 'true');
    expect(region).toHaveClass('mu-carousel', 'is-autoplay');
    expect(region.style.getPropertyValue('--autoplay')).toBe('5000ms');
    expect(region.style.getPropertyValue('--slide')).toBe('50%');
    expect(region.style.getPropertyValue('--gap')).toBe('20px');

    const slides = screen.getAllByRole('group');
    expect(slides).toHaveLength(3);
    expect(slides[0]).toHaveAttribute('aria-roledescription', 'slide');
    expect(slides[0]).toHaveAttribute('aria-label', '1 / 3');

    const prevButton = screen.getByRole('button', { name: 'Previous slide' });
    const nextButton = screen.getByRole('button', { name: 'Next slide' });
    expect(prevButton).toBeDisabled();
    expect(prevButton).toHaveClass('h-11', 'w-11');
    expect(nextButton).toHaveClass('h-11', 'w-11');

    await user.click(nextButton);
    expect(mockScrollNext).toHaveBeenCalledTimes(1);

    const activeDotIndicator = container.querySelector('.mu-carousel-dot-active.is-autoplay');
    expect(activeDotIndicator).not.toBeNull();

    const secondDot = screen.getByRole('button', { name: 'Trang 2' });
    expect(secondDot).toHaveClass('min-h-11');
    await user.click(secondDot);
    expect(mockScrollTo).toHaveBeenCalledWith(1);
    expect(handleSelect).toHaveBeenCalledWith(0);
  });

  it('puts the arrows beside the dots when they would cover the slides', () => {
    render(
      <Carousel label="Banners" arrowPlacement="below" nextLabel="Next slide">
        <div>One</div>
        <div>Two</div>
      </Carousel>,
    );

    const nextButton = screen.getByRole('button', { name: 'Next slide' });
    expect(nextButton).not.toHaveClass('absolute');
    expect(nextButton.parentElement).toContainElement(screen.getByRole('button', { name: 'Trang 1' }));
  });

  it('disables autoplay when prefers-reduced-motion is active', () => {
    setReducedMotion(true);

    const { container } = render(
      <Carousel label="Reduced carousel" autoplayMs={6000}>
        <div>One</div>
        <div>Two</div>
      </Carousel>,
    );

    const region = screen.getByRole('region', { name: 'Reduced carousel' });
    expect(region).toHaveAttribute('data-autoplay', 'false');
    expect(region).toHaveAttribute('data-reduced-motion', 'true');
    expect(region).not.toHaveClass('is-autoplay');
    expect(container.querySelector('.mu-carousel-dot-active.is-autoplay')).toBeNull();
  });
});

describe('BannerCarousel', () => {
  it('renders light and sale slides, 1-to-3 photo collage counts, countdown clock, and custom renderLink', () => {
    const slides: readonly IBannerSlide[] = [
      {
        id: 'hero',
        tone: 'light',
        headingLevel: 'h1',
        title: 'Gunpla chính hãng',
        description: 'Ảnh thật từ kho',
        primaryAction: { label: 'Vào cửa hàng', href: '/cua-hang', iconName: 'arrow' },
        secondaryAction: { label: 'Ưu đãi', href: '/uu-dai' },
        photos: [
          { id: '1', src: '/a.jpg', alt: 'Kit A', href: '/a' },
          { id: '2', src: '/b.jpg', alt: 'Kit B', href: '/b' },
          { id: '3', src: '/c.jpg', alt: 'Kit C', href: '/c' },
        ],
      },
      {
        id: 'sale',
        tone: 'sale',
        kicker: 'Flash Sale',
        kickerIconName: 'bolt',
        title: 'Giảm đến 25%',
        countdownEndsAt: new Date(Date.now() + 2 * 3_600_000).toISOString(),
        countdownLabel: 'Còn lại',
        href: '/su-kien/flash',
        photos: [{ id: '4', src: '/d.jpg', alt: 'Kit D' }],
      },
    ];

    const { container } = render(
      <BannerCarousel
        slides={slides}
        renderLink={({ href, className, title, children }) => (
          <a href={href} className={className} title={title} data-custom-link="true">
            {children}
          </a>
        )}
      />,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Gunpla chính hãng' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Giảm đến 25%' })).toBeInTheDocument();
    expect(container.querySelector('[data-tone="sale"]')).not.toBeNull();
    expect(container.querySelector('[data-count="3"]')).not.toBeNull();
    expect(container.querySelector('[data-count="1"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="banner-countdown"]')).not.toBeNull();
    expect(screen.getByText('Còn lại')).toBeInTheDocument();
    expect(container.querySelectorAll('[data-custom-link="true"]').length).toBeGreaterThan(0);
  });

  it('returns null when slides array is empty', () => {
    const { container } = render(<BannerCarousel slides={[]} />);
    expect(container.firstChild).toBeNull();
  });
});

describe('SlidingShelf', () => {
  it('renders header, items, aside, and more link', () => {
    const items = Array.from({ length: 12 }, (_, index) => <div key={index}>Kit {index + 1}</div>);

    render(
      <SlidingShelf
        title="Bán chạy"
        note="Xếp hạng theo tuần"
        moreHref="/cua-hang"
        moreLabel="Xem tất cả"
        aside={<span>Lọc</span>}
        items={items}
      />,
    );

    expect(screen.getByRole('heading', { level: 2, name: 'Bán chạy' })).toBeInTheDocument();
    expect(screen.getByText('Xếp hạng theo tuần')).toBeInTheDocument();
    expect(screen.getByText('Lọc')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xem tất cả' })).toHaveAttribute('href', '/cua-hang');
    expect(screen.getByText('Kit 12')).toBeInTheDocument();
  });

  it('renders skeleton placeholders while loading and returns null when empty', () => {
    const { container, rerender } = render(<SlidingShelf title="Mới về" isLoading skeletonCount={4} />);
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(container.querySelectorAll('.animate-promo-shimmer')).toHaveLength(4);

    rerender(<SlidingShelf title="Mới về" items={[]} />);
    expect(container.firstChild).toBeNull();
  });
});

describe('AnnouncementTicker', () => {
  const tickerItems: readonly IAnnouncementTickerItem[] = [
    { id: '1', iconName: 'truck', text: 'Freeship toàn quốc' },
    { id: '2', iconName: 'coin', text: 'Tích điểm đổi voucher' },
  ];

  it('renders duplicated marquee groups with custom duration', () => {
    const { container } = render(
      <AnnouncementTicker items={tickerItems} ariaLabel="Cam kết của shop" durationSeconds={36} />,
    );

    const region = screen.getByRole('region', { name: 'Cam kết của shop' });
    expect(region).toHaveClass('mu-ticker');
    const track = container.querySelector<HTMLElement>('.mu-ticker-track');
    expect(track).not.toBeNull();
    expect(track?.style.getPropertyValue('--ticker-duration')).toBe('36s');
    expect(screen.getAllByText('Freeship toàn quốc')).toHaveLength(2);
  });

  it('stops everything that moves by itself at the press of one button, and starts it again', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <>
        <AnnouncementTicker items={tickerItems} ariaLabel="Cam kết của shop" />
        <Carousel label="Bán chạy" autoplayMs={4000}>
          <p>Một</p>
          <p>Hai</p>
        </Carousel>
      </>,
    );
    const carousel = screen.getByRole('region', { name: 'Bán chạy' });
    expect(carousel).toHaveAttribute('data-autoplay', 'true');

    await user.click(screen.getByRole('button', { name: 'Dừng chuyển động' }));
    expect(carousel).toHaveAttribute('data-autoplay', 'false');
    expect(container.querySelector('.mu-ticker-track')).toHaveClass('!animate-none');
    expect(screen.getAllByText('Freeship toàn quốc')).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Tiếp tục chuyển động' }));
    expect(carousel).toHaveAttribute('data-autoplay', 'true');
  });

  it('stops duplication and animation when prefers-reduced-motion is enabled', () => {
    setReducedMotion(true);

    render(<AnnouncementTicker items={tickerItems} ariaLabel="Cam kết của shop" />);
    const region = screen.getByRole('region', { name: 'Cam kết của shop' });
    expect(region).toHaveAttribute('data-reduced-motion', 'true');
    expect(screen.getAllByText('Freeship toàn quốc')).toHaveLength(1);
  });
});
