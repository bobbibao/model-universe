import { cleanReviewMedia } from '../../src/core/server/services/ReviewService';

const uploaded = new Set(['3f2a9c1e-1111-4abc-9def-000000000001.jpg', '3f2a9c1e-1111-4abc-9def-000000000002.mp4']);
const exists = (name: string) => uploaded.has(name);

describe('review media kept with a review', () => {
  it('keeps photos and videos stored by the review upload, typed by their file', () => {
    expect(
      cleanReviewMedia(
        [
          { type: 'video', url: '/uploads/reviews/3f2a9c1e-1111-4abc-9def-000000000001.jpg', name: '  box.jpg ' },
          { type: 'image', url: '/uploads/reviews/3f2a9c1e-1111-4abc-9def-000000000002.mp4' },
        ],
        exists,
      ),
    ).toEqual([
      { type: 'image', url: '/uploads/reviews/3f2a9c1e-1111-4abc-9def-000000000001.jpg', name: 'box.jpg' },
      { type: 'video', url: '/uploads/reviews/3f2a9c1e-1111-4abc-9def-000000000002.mp4' },
    ]);
  });

  it('drops outside addresses, other folders, unknown files, duplicates and odd file types', () => {
    expect(
      cleanReviewMedia(
        [
          { type: 'image', url: 'https://example.com/a.jpg' },
          { type: 'image', url: 'javascript:alert(1)' },
          { type: 'image', url: '/uploads/products/3f2a9c1e-1111-4abc-9def-000000000001.jpg' },
          { type: 'image', url: '/uploads/reviews/../products/x.jpg' },
          { type: 'image', url: '/uploads/reviews/never-uploaded.jpg' },
          { type: 'image', url: '/uploads/reviews/3f2a9c1e-1111-4abc-9def-000000000001.svg' },
          { type: 'image', url: '/uploads/reviews/3f2a9c1e-1111-4abc-9def-000000000001.jpg' },
          { type: 'image', url: '/uploads/reviews/3f2a9c1e-1111-4abc-9def-000000000001.jpg' },
          null,
          'text',
        ],
        exists,
      ),
    ).toEqual([{ type: 'image', url: '/uploads/reviews/3f2a9c1e-1111-4abc-9def-000000000001.jpg' }]);
    expect(cleanReviewMedia('nope', exists)).toEqual([]);
  });

  it('keeps at most six files, as the upload allows', () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ type: 'image', url: `/uploads/reviews/file-${i}.png` }));
    expect(cleanReviewMedia(many, () => true)).toHaveLength(6);
  });
});
