import UploadApi from '../../src/core/client/api/Upload';
import {
  addPhotos,
  imageFromUrl,
  MAX_PHOTOS,
  uploadPendingImages,
} from '../../src/core/client/features/product-management/productPhotos';

jest.mock('../../src/core/client/api/Upload', () => ({ __esModule: true, default: { uploadImages: jest.fn() } }));
const uploadImages = jest.mocked(UploadApi.uploadImages);

const photo = (name: string, type = 'image/jpeg') => new File(['x'], name, { type });
const names = (files: { file?: File }[]) => files.map((item) => item.file?.name);

describe('product photos in the admin form', () => {
  beforeEach(() => uploadImages.mockReset());

  it('keeps the photos already there first and adds new ones in number order', () => {
    const result = addPhotos([imageFromUrl('/uploads/a.jpg')], [photo('10.jpg'), photo('2.jpg'), photo('1.jpg')]);
    expect(result.photos[0].url).toBe('/uploads/a.jpg');
    expect(names(result.photos.slice(1))).toEqual(['1.jpg', '2.jpg', '10.jpg']);
  });

  it('counts files that are not photos and photos over the limit', () => {
    const files = Array.from({ length: 12 }, (_, index) => photo(`${index}.jpg`));
    const result = addPhotos([], [...files, photo('price.pdf', 'application/pdf')]);
    expect(result.photos).toHaveLength(MAX_PHOTOS);
    expect(result).toMatchObject({ wrongType: 1, overLimit: 1 });
  });

  it('uploads a full product in small groups and keeps the order around stored photos', async () => {
    uploadImages.mockImplementation(async (files) => files.map((file) => `/uploads/${file.name}`));
    const added = addPhotos(
      [],
      ['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg', '6.jpg'].map((name) => photo(name)),
    );
    const urls = await uploadPendingImages([
      added.photos[0],
      imageFromUrl('/uploads/old.jpg'),
      ...added.photos.slice(1),
    ]);
    expect(uploadImages.mock.calls.map(([files]) => files.length)).toEqual([5, 1]);
    expect(urls).toEqual(['1', 'old', '2', '3', '4', '5', '6'].map((name) => `/uploads/${name}.jpg`));
  });

  it('reports a failed group instead of saving a product with missing photos', async () => {
    uploadImages.mockResolvedValue(undefined);
    expect(await uploadPendingImages(addPhotos([], [photo('1.jpg')]).photos)).toBeUndefined();
  });
});
