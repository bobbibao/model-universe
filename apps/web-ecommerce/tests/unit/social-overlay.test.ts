import sharp from 'sharp';
import {
  defaultOverlay,
  overlayLines,
  readOverlay,
  shortPrice,
  OVERLAY_MAX_CHARS,
} from '../../src/shared/social-overlay';
import { autoPlacement, drawOverlay } from '../../src/core/server/services/media/SocialOverlay';

describe('posting text on product photos', () => {
  it('writes prices the way the shop does', () => {
    expect(shortPrice(550000)).toBe('550k');
    expect(shortPrice(1250000)).toBe('1.250k');
    expect(shortPrice(666667)).toBe('666.667đ');
    expect(shortPrice(0)).toBe('');
  });

  it('fills in the price token and drops blank lines', () => {
    expect(overlayLines('aobing full k box\n{gia}\n\n2 rồng + base 800k', 600000)).toEqual([
      'aobing full k box',
      '600k',
      '2 rồng + base 800k',
    ]);
    expect(overlayLines(defaultOverlay(true).text, 550000)).toEqual(['new 550k']);
    expect(overlayLines(defaultOverlay(false).text, 550000)).toEqual(['2hand 550k']);
  });

  it('accepts only bounded text and clamps placements inside the photo', () => {
    expect(
      readOverlay({ enabled: true, text: 'x'.repeat(OVERLAY_MAX_CHARS + 1), size: 'm', positions: [] }),
    ).toBeNull();
    expect(readOverlay({ enabled: true, text: 'a\nb\nc\nd\ne', size: 'm', positions: [] })).toBeNull();
    const overlay = readOverlay({
      enabled: true,
      text: 'new {gia}',
      size: 'huge',
      positions: [
        { src: '/uploads/a.jpg', x: 1.4, y: -2 },
        { src: '/uploads/a.jpg', x: 0.2, y: 0.2 },
        { src: 5, x: 0.5, y: 0.5 },
      ],
    });
    expect(overlay).toEqual({
      enabled: true,
      text: 'new {gia}',
      size: 'm',
      positions: [{ src: '/uploads/a.jpg', x: 1, y: 0 }],
    });
  });

  it('keeps the own size and turn of each photo, within bounds', () => {
    const overlay = readOverlay({
      enabled: true,
      text: 'new {gia}',
      size: 'm',
      positions: [
        { src: '/a.jpg', x: 0.5, y: 0.5, scale: 9, angle: 370 },
        { src: '/b.jpg', x: 0.5, y: 0.5, scale: 1, angle: 0 },
        { src: '/c.jpg', x: 0.5, y: 0.5, scale: 0.1, angle: -200 },
      ],
    })!;
    expect(overlay.positions).toEqual([
      { src: '/a.jpg', x: 0.5, y: 0.5, scale: 3, angle: 10 },
      { src: '/b.jpg', x: 0.5, y: 0.5 },
      { src: '/c.jpg', x: 0.5, y: 0.5, scale: 0.4, angle: 160 },
    ]);
  });

  it('draws turned and larger text inside the photo', async () => {
    const file = await sharp({ create: { width: 400, height: 400, channels: 3, background: '#203040' } })
      .png()
      .toBuffer();
    const drawn = await drawOverlay({
      file,
      lines: ['new 550k'],
      fontShare: 0.09,
      placement: { x: 0.5, y: 0.5, scale: 2, angle: 45 },
    });
    expect((await sharp(drawn).metadata()).width).toBe(400);
    const { data } = await sharp(drawn).greyscale().raw().toBuffer({ resolveWithObject: true });
    expect(data.reduce((max, value) => Math.max(max, value), 0)).toBeGreaterThan(200);
  });

  it('places the text away from the model: a busy top sends it to the bottom', async () => {
    // A plain grey photo with a busy band across the top third.
    const width = 300,
      height = 300;
    const pixels = Buffer.alloc(width * height * 3, 128);
    for (let y = 0; y < 100; y++)
      for (let x = 0; x < width; x++) pixels.fill((x + y) % 2 ? 255 : 0, (y * width + x) * 3, (y * width + x) * 3 + 3);
    const photo = await sharp(pixels, { raw: { width, height, channels: 3 } })
      .png()
      .toBuffer();
    const spot = await autoPlacement(photo, 0.5, 0.12);
    expect(spot.y).toBeGreaterThan(0.6);
    const calm = await sharp({ create: { width, height, channels: 3, background: '#808080' } })
      .png()
      .toBuffer();
    expect((await autoPlacement(calm, 0.5, 0.12)).x).toBe(0.5);
    expect((await autoPlacement(calm, 0.5, 0.12)).y).toBeLessThan(0.2);
  });

  it('draws the text on the photo without changing its size', async () => {
    const file = await sharp({ create: { width: 400, height: 300, channels: 3, background: '#203040' } })
      .png()
      .toBuffer();
    const drawn = await drawOverlay({ file, lines: ['new 550k'], fontShare: 0.09, placement: { x: 0.5, y: 0.2 } });
    const meta = await sharp(drawn).metadata();
    expect([meta.width, meta.height, meta.format]).toEqual([400, 300, 'jpeg']);
    // Some white text pixels are now in the upper part.
    const { data } = await sharp(drawn)
      .extract({ left: 0, top: 0, width: 400, height: 150 })
      .greyscale()
      .raw()
      .toBuffer({
        resolveWithObject: true,
      });
    expect(Math.max(...data)).toBeGreaterThan(200);
  });
});
