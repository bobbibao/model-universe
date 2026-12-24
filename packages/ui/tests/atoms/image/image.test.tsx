import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_IMAGE_FALLBACK_DATA_URI, Image, getOptimizedImageUrl } from '../../../src/atoms/image/image';
import { ImageSourceProvider } from '../../../src/atoms/image/image-source';

describe('getOptimizedImageUrl', () => {
  it('appends _tn.webp for Shopee susercontent.com/file/ URLs without _tn', () => {
    const raw = 'https://down-vn.img.susercontent.com/file/vn-11134207-7r98o-abc123';
    expect(getOptimizedImageUrl(raw)).toBe(`${raw}_tn.webp`);
  });

  it('leaves Shopee URLs that already contain _tn untouched', () => {
    const existingTn = 'https://down-vn.img.susercontent.com/file/vn-11134207_tn.webp';
    expect(getOptimizedImageUrl(existingTn)).toBe(existingTn);
  });

  it('returns fallback data URI when url is null, undefined, or blank', () => {
    expect(getOptimizedImageUrl(null)).toBe(DEFAULT_IMAGE_FALLBACK_DATA_URI);
    expect(getOptimizedImageUrl(undefined)).toBe(DEFAULT_IMAGE_FALLBACK_DATA_URI);
    expect(getOptimizedImageUrl('   ', 'https://cdn.example.com/fallback.png')).toBe(
      'https://cdn.example.com/fallback.png',
    );
  });
});

describe('Image', () => {
  it('retries original Shopee URL on first error, then falls back to DEFAULT_IMAGE_FALLBACK_DATA_URI', () => {
    const shopeeUrl = 'https://down-vn.img.susercontent.com/file/vn-model-001';
    render(<Image src={shopeeUrl} alt="MG Barbatos" />);
    const img = screen.getByRole('img', { name: 'MG Barbatos' });

    expect(img).toHaveAttribute('src', `${shopeeUrl}_tn.webp`);
    expect(img).toHaveAttribute('loading', 'lazy');

    // First error: retry raw Shopee URL
    fireEvent.error(img);
    expect(img).toHaveAttribute('src', shopeeUrl);

    // Second error: fall back to inline SVG data URI
    fireEvent.error(img);
    expect(img).toHaveAttribute('src', DEFAULT_IMAGE_FALLBACK_DATA_URI);
  });

  it('sets eager loading and high fetchPriority when isPriority is true', () => {
    render(<Image src="https://cdn.example.com/hero.webp" alt="Hero model" isPriority />);
    const img = screen.getByRole('img', { name: 'Hero model' });
    expect(img).toHaveAttribute('loading', 'eager');
    expect(img).toHaveAttribute('fetchpriority', 'high');
  });

  it('wraps in studio stage background container when isStage is true', () => {
    const { container } = render(
      <Image src={null} alt="Stage model" isStage isFill aspectRatio="square" fit="contain" />,
    );
    const wrapper = container.querySelector('div');
    expect(wrapper).toHaveClass('bg-[#eaf0f5]', 'aspect-square');
    const img = screen.getByRole('img', { name: 'Stage model' });
    expect(img).toHaveClass('object-contain', 'absolute', 'inset-0');
  });

  it('offers the widths of the app, and the picture as it is where resizing fails', () => {
    const src = 'https://cdn.example.com/sazabi.jpg';
    render(
      <ImageSourceProvider
        resolveSource={(address, sizes) => ({
          src: `/resized?${address}`,
          srcSet: `/resized?w=640&${address} 640w, ${sizes ?? ''}`,
        })}
      >
        <Image src={src} alt="MG Sazabi" sizes="50vw" />
      </ImageSourceProvider>,
    );
    const img = screen.getByRole('img', { name: 'MG Sazabi' });
    expect(img).toHaveAttribute('src', `/resized?${src}`);
    expect(img).toHaveAttribute('srcset', `/resized?w=640&${src} 640w, 50vw`);

    fireEvent.error(img);
    expect(img).toHaveAttribute('src', src);
    expect(img).not.toHaveAttribute('srcset');

    fireEvent.error(img);
    expect(img).toHaveAttribute('src', DEFAULT_IMAGE_FALLBACK_DATA_URI);
  });

  it('notices a picture that failed before the page came to life', () => {
    const failed = { complete: true, naturalWidth: 0, currentSrc: 'https://cdn.example.com/gone.jpg' };
    for (const [name, value] of Object.entries(failed)) {
      vi.spyOn(HTMLImageElement.prototype, name as 'complete', 'get').mockReturnValue(value as true);
    }
    render(<Image src="https://cdn.example.com/gone.jpg" alt="Gone" />);
    expect(screen.getByRole('img', { name: 'Gone' })).toHaveAttribute('src', DEFAULT_IMAGE_FALLBACK_DATA_URI);
    vi.restoreAllMocks();
  });
});
