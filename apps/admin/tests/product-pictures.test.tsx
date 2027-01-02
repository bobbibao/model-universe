import { ToastProvider } from '@mu/ui';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AddConditionModal } from '../src/features/products/components/add-condition-modal';
import { PicturesField } from '../src/features/products/components/pictures-field';
import {
  addPictures,
  type IPicture,
  type IPictures,
  MAX_PICTURES,
  movePicture,
  NO_PICTURES,
  pictureIdsOf,
  picturesFrom,
  picturesOf,
  uploadPictures,
} from '../src/features/products/utils/pictures';
import { product } from './catalog-fixtures';

const photoFile = (name: string, type = 'image/jpeg', sizeBytes?: number): File => {
  const file = new File(['x'], name, { type });
  if (sizeBytes !== undefined) {
    Object.defineProperty(file, 'size', { value: sizeBytes });
  }
  return file;
};

const pasteFiles = (files: readonly File[], target: EventTarget = document.body): ClipboardEvent => {
  const event = new Event('paste', { bubbles: true, cancelable: true }) as ClipboardEvent;
  Object.defineProperty(event, 'clipboardData', { value: { files } });
  target.dispatchEvent(event);
  return event;
};

const dropFiles = (element: HTMLElement, files: readonly File[]): void => {
  const dataTransfer = {
    files,
    items: files.map((file) => ({
      kind: 'file',
      type: file.type,
      getAsFile: () => file,
    })),
    types: ['Files'],
  };
  fireEvent.drop(element, { dataTransfer });
};

interface IHarnessProps {
  readonly initial?: IPictures;
  readonly isDisabled?: boolean;
  readonly error?: string;
  readonly onChangeSpy?: (next: IPictures) => void;
}

const FieldHarness = ({ initial = NO_PICTURES, isDisabled = false, error, onChangeSpy }: IHarnessProps) => {
  const [pictures, setPictures] = useState<IPictures>(initial);
  return (
    <ToastProvider>
      <PicturesField
        pictures={pictures}
        isDisabled={isDisabled}
        error={error}
        onChange={(next) => {
          setPictures(next);
          onChangeSpy?.(next);
        }}
      />
    </ToastProvider>
  );
};

let blobCounter = 0;

beforeEach(() => {
  blobCounter = 0;
  vi.stubGlobal(
    'URL',
    Object.assign(URL, {
      createObjectURL: (file: File) => `blob:${++blobCounter}-${file.name}`,
    }),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('picture helpers', () => {
  it('keeps existing photos first and appends new ones in natural file-name order', () => {
    const existing: readonly IPicture[] = [{ url: '/stored/a.jpg' }];
    const result = addPictures(existing, [photoFile('10.jpg'), photoFile('2.jpg'), photoFile('1.jpg')]);
    expect(result.pictures[0]?.url).toBe('/stored/a.jpg');
    expect(result.pictures.slice(1).map((item) => item.file?.name)).toEqual(['1.jpg', '2.jpg', '10.jpg']);
    expect(result).toMatchObject({ wrongType: 0, overLimit: 0 });
  });

  it('rejects GIF and non-image files and caps total photos at 11', () => {
    const files = Array.from({ length: 12 }, (_, index) => photoFile(`${index + 1}.webp`, 'image/webp'));
    const result = addPictures(
      [],
      [...files, photoFile('anim.gif', 'image/gif'), photoFile('spec.pdf', 'application/pdf')],
    );
    expect(result.pictures).toHaveLength(MAX_PICTURES);
    expect(result).toMatchObject({ wrongType: 2, overLimit: 1 });
  });

  it('always places the first photo as main and assigns unique ids when the same URL repeats', () => {
    const fromEmptyMain = picturesOf({ imageUrl: '', images: ['/a.jpg', '/b.jpg'] });
    expect(fromEmptyMain).toEqual({ main: { url: '/a.jpg' }, gallery: [{ url: '/b.jpg' }] });

    const duplicate = [{ url: '/same.jpg' }, { url: '/other.jpg' }, { url: '/same.jpg' }];
    expect(pictureIdsOf(duplicate)).toEqual(['/same.jpg#0', '/other.jpg#0', '/same.jpg#1']);
  });

  it('reorders pictures with movePicture', () => {
    const list: readonly IPicture[] = [{ url: '/1.jpg' }, { url: '/2.jpg' }, { url: '/3.jpg' }];
    expect(movePicture(list, 0, 2).map((item) => item.url)).toEqual(['/2.jpg', '/3.jpg', '/1.jpg']);
    expect(movePicture(list, 2, 0).map((item) => item.url)).toEqual(['/3.jpg', '/1.jpg', '/2.jpg']);
    expect(movePicture(list, 1, 1)).toBe(list);
  });
});

describe('uploadPictures', () => {
  it('uploads in sequential groups of 5 and keeps the order around stored photos', async () => {
    const groups: string[][] = [];
    let inFlight = 0;
    let maxInFlight = 0;

    vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      const form = init?.body as FormData;
      const names = form.getAll('files').map((item) => (item as File).name);
      groups.push(names);
      await Promise.resolve();
      inFlight -= 1;
      return new Response(JSON.stringify(names.map((name) => `/uploads/${name}`)), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const added = addPictures(
      [],
      ['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg', '6.jpg'].map((name) => photoFile(name)),
    );
    const ordered: readonly IPicture[] = [added.pictures[0]!, { url: '/uploads/old.jpg' }, ...added.pictures.slice(1)];

    const result = await uploadPictures(ordered);
    expect(maxInFlight).toBe(1);
    expect(groups).toEqual([['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg'], ['6.jpg']]);
    expect(result.map((item) => item.url)).toEqual([
      '/uploads/1.jpg',
      '/uploads/old.jpg',
      '/uploads/2.jpg',
      '/uploads/3.jpg',
      '/uploads/4.jpg',
      '/uploads/5.jpg',
      '/uploads/6.jpg',
    ]);
  });

  it('throws when the second upload group fails', async () => {
    let call = 0;
    vi.stubGlobal('fetch', () => {
      call += 1;
      if (call === 1) {
        return Promise.resolve(
          new Response(JSON.stringify(['/u/1', '/u/2', '/u/3', '/u/4', '/u/5']), {
            status: 201,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ error: 'Too large', code: 'BAD_REQUEST' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });

    const added = addPictures(
      [],
      ['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg', '6.jpg'].map((name) => photoFile(name)),
    );
    await expect(uploadPictures(added.pictures)).rejects.toThrow();
    expect(call).toBe(2);
  });

  it('scales down a file over 5 MB to longest edge 2400 px WebP 0.9 before uploading', async () => {
    const close = vi.fn();
    const drawImage = vi.fn();
    const bitmap = { width: 4800, height: 3600, close };
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue(bitmap));

    let capturedWidth = 0;
    let capturedHeight = 0;
    let capturedMime: string | undefined;
    let capturedQuality: number | undefined;

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage,
    } as unknown as ReturnType<HTMLCanvasElement['getContext']>);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      this: HTMLCanvasElement,
      callback,
      type,
      quality,
    ) {
      capturedWidth = this.width;
      capturedHeight = this.height;
      capturedMime = type;
      capturedQuality = typeof quality === 'number' ? quality : undefined;
      callback(new Blob(['smaller'], { type: 'image/webp' }));
    });

    const uploadedFiles: File[] = [];
    vi.stubGlobal('fetch', (_url: string, init?: RequestInit) => {
      const form = init?.body as FormData;
      uploadedFiles.push(...(form.getAll('files') as File[]));
      return Promise.resolve(
        new Response(JSON.stringify(['/uploads/camera.jpg']), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });

    const large = photoFile('camera.jpg', 'image/jpeg', 6 * 1024 * 1024);
    await uploadPictures([{ url: 'blob:large', file: large }]);

    expect(capturedWidth).toBe(2400);
    expect(capturedHeight).toBe(1800);
    expect(capturedMime).toBe('image/webp');
    expect(capturedQuality).toBe(0.9);
    expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 2400, 1800);
    expect(close).toHaveBeenCalledTimes(1);
    expect(uploadedFiles[0]?.type).toBe('image/webp');
    expect(uploadedFiles[0]?.size).toBeLessThan(large.size);
  });

  it('sends a large file as-is when the browser cannot decode it', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('decode failed')));
    const uploadedFiles: File[] = [];
    vi.stubGlobal('fetch', (_url: string, init?: RequestInit) => {
      const form = init?.body as FormData;
      uploadedFiles.push(...(form.getAll('files') as File[]));
      return Promise.resolve(
        new Response(JSON.stringify(['/uploads/broken.jpg']), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });

    const unreadable = photoFile('broken.jpg', 'image/jpeg', 6 * 1024 * 1024);
    await uploadPictures([{ url: 'blob:broken', file: unreadable }]);
    expect(uploadedFiles[0]).toBe(unreadable);
  });

  it.each([
    [413, '', 'Ảnh quá lớn. Hãy chọn ảnh nhỏ hơn hoặc bớt ảnh rồi lưu lại.'],
    [502, '<html>Bad gateway</html>', 'Chưa thực hiện được. Vui lòng thử lại sau ít phút.'],
  ])('says why when the door before the api answers %i', async (status, body, message) => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response(body, { status })));
    const upload = uploadPictures([{ url: 'blob:photo', file: photoFile('photo.jpg') }], 'parts');
    await expect(upload).rejects.toThrow(message);
  });
});

describe('PicturesField', () => {
  it('shows warning toasts for wrong type (including GIF) and over-limit files', async () => {
    render(<FieldHarness />);
    const zone = screen.getByText(/Ảnh sản phẩm \(0\/11\)/).parentElement!;
    const validFiles = Array.from({ length: 12 }, (_, index) => photoFile(`${index + 1}.jpg`));
    dropFiles(zone, [...validFiles, photoFile('anim.gif', 'image/gif')]);

    expect(await screen.findByText(/Ảnh sản phẩm \(11\/11\)/)).toBeInTheDocument();
    const wrongTypeToast = await screen.findByText(/Bỏ qua 1 tệp vì không phải ảnh JPG, PNG hoặc WebP\./);
    expect(wrongTypeToast).toBeInTheDocument();
    expect(wrongTypeToast.textContent).not.toMatch(/GIF/i);
    expect(await screen.findByText(/Bỏ qua 1 ảnh vì mỗi sản phẩm có tối đa 11 ảnh\./)).toBeInTheDocument();
  });

  it('adds dropped files in natural order after existing photos', async () => {
    render(<FieldHarness initial={picturesOf({ imageUrl: '/old.jpg', images: [] })} />);
    const zone = screen.getByText(/Ảnh sản phẩm \(1\/11\)/).parentElement!;
    dropFiles(zone, [photoFile('10.jpg'), photoFile('2.jpg'), photoFile('1.jpg')]);

    expect(await screen.findByText(/Ảnh sản phẩm \(4\/11\)/)).toBeInTheDocument();
    const images = screen.getAllByRole('img');
    expect(images.map((img) => img.getAttribute('src'))).toEqual([
      '/old.jpg',
      'blob:1-1.jpg',
      'blob:2-2.jpg',
      'blob:3-10.jpg',
    ]);
  });

  it('handles document paste when visible, but not while typing, hidden, or disabled', async () => {
    const onChangeSpy = vi.fn();
    render(
      <div>
        <input aria-label="Tên" type="text" />
        <textarea aria-label="Mô tả" />
        <div data-testid="editable" contentEditable="true" />
        <FieldHarness onChangeSpy={onChangeSpy} />
      </div>,
    );

    // Typing in input, textarea, contenteditable -> ignored
    pasteFiles([photoFile('ignored-input.png', 'image/png')], screen.getByLabelText('Tên'));
    pasteFiles([photoFile('ignored-area.png', 'image/png')], screen.getByLabelText('Mô tả'));
    pasteFiles([photoFile('ignored-ce.png', 'image/png')], screen.getByTestId('editable'));
    expect(onChangeSpy).not.toHaveBeenCalled();

    // Hidden block -> ignored
    const zone = screen.getByText(/Ảnh sản phẩm \(0\/11\)/).parentElement!;
    const checkVisibilitySpy = vi.fn(() => false);
    Object.defineProperty(zone, 'checkVisibility', { value: checkVisibilitySpy, configurable: true });
    pasteFiles([photoFile('ignored-hidden.png', 'image/png')]);
    expect(onChangeSpy).not.toHaveBeenCalled();

    // Visible block -> accepted
    checkVisibilitySpy.mockReturnValue(true);
    pasteFiles([photoFile('pasted.png', 'image/png')]);
    expect(await screen.findByText(/Ảnh sản phẩm \(1\/11\)/)).toBeInTheDocument();
    expect(onChangeSpy).toHaveBeenCalledTimes(1);
  });

  it('ignores paste inside a disabled fieldset', () => {
    const onChangeSpy = vi.fn();
    render(
      <fieldset disabled>
        <FieldHarness onChangeSpy={onChangeSpy} />
      </fieldset>,
    );
    pasteFiles([photoFile('blocked.png', 'image/png')]);
    expect(onChangeSpy).not.toHaveBeenCalled();
  });

  it('routes paste only to the modal photo block when AddConditionModal is open over the page', async () => {
    const pageSpy = vi.fn();
    const Wrapper = () => {
      const [pagePictures, setPagePictures] = useState<IPictures>(
        picturesOf({ imageUrl: '/page-main.jpg', images: [] }),
      );
      return (
        <MemoryRouter>
          <ToastProvider>
            <div data-testid="page-section">
              <PicturesField
                pictures={pagePictures}
                onChange={(next) => {
                  setPagePictures(next);
                  pageSpy(next);
                }}
              />
            </div>
            <AddConditionModal
              product={product({ imageUrl: '/modal-main.jpg', images: [] })}
              nodes={[]}
              onClose={vi.fn()}
            />
          </ToastProvider>
        </MemoryRouter>
      );
    };

    render(<Wrapper />);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Ảnh sản phẩm \(1\/11\)/)).toBeInTheDocument();

    pasteFiles([photoFile('modal-pasted.png', 'image/png')]);

    await waitFor(() => {
      expect(within(dialog).getByText(/Ảnh sản phẩm \(2\/11\)/)).toBeInTheDocument();
    });
    expect(pageSpy).not.toHaveBeenCalled();
    expect(within(screen.getByTestId('page-section')).getByText(/Ảnh sản phẩm \(1\/11\)/)).toBeInTheDocument();
  });

  it('promotes a photo to main and shifts the next photo to main when main is removed', async () => {
    const user = userEvent.setup();
    render(<FieldHarness initial={picturesFrom([{ url: '/a.jpg' }, { url: '/b.jpg' }, { url: '/c.jpg' }])} />);

    // Main photo has no "Đặt làm ảnh chính" button; the other two do.
    expect(screen.getAllByRole('button', { name: /Đặt làm ảnh chính/ })).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Đặt làm ảnh chính: Ảnh 3' }));

    expect(screen.getAllByRole('img').map((img) => img.getAttribute('src'))).toEqual(['/c.jpg', '/a.jpg', '/b.jpg']);

    // Removing the main photo promotes the next one (/a.jpg) to main.
    await user.click(screen.getByRole('button', { name: 'Xóa Ảnh chính' }));
    expect(screen.getByText(/Ảnh sản phẩm \(2\/11\)/)).toBeInTheDocument();
    expect(screen.getAllByRole('img').map((img) => img.getAttribute('src'))).toEqual(['/a.jpg', '/b.jpg']);
  });

  it('renders nothing editable and ignores drop and paste when disabled', () => {
    const onChangeSpy = vi.fn();
    const { container } = render(
      <FieldHarness
        isDisabled
        initial={picturesOf({ imageUrl: '/a.jpg', images: ['/b.jpg'] })}
        onChangeSpy={onChangeSpy}
      />,
    );

    expect(screen.getByText(/Ảnh sản phẩm \(2\/11\)/)).toBeInTheDocument();
    expect(screen.getByText('Ảnh chính')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(container.querySelector('input[type="file"]')).toBeNull();

    dropFiles(container.firstElementChild as HTMLElement, [photoFile('drop.jpg')]);
    pasteFiles([photoFile('paste.jpg')]);
    expect(onChangeSpy).not.toHaveBeenCalled();
  });

  it('reorders photos with the keyboard and handles duplicate URLs cleanly', async () => {
    const user = userEvent.setup();
    render(
      <FieldHarness initial={picturesFrom([{ url: '/same.jpg' }, { url: '/other.jpg' }, { url: '/same.jpg' }])} />,
    );

    const tiles = screen.getAllByRole('listitem').slice(0, 3);
    tiles.forEach((tile, index) => {
      const left = index * 160;
      vi.spyOn(tile, 'getBoundingClientRect').mockReturnValue({
        x: left,
        y: 0,
        left,
        top: 0,
        right: left + 144,
        bottom: 144,
        width: 144,
        height: 144,
        toJSON: () => ({}),
      });
    });

    const firstHandle = screen.getByRole('button', { name: 'Ảnh chính' });
    firstHandle.focus();
    await user.keyboard(' ');
    await user.keyboard('{ArrowRight}');
    await user.keyboard(' ');

    await waitFor(() => {
      expect(screen.getAllByRole('img').map((img) => img.getAttribute('src'))).toEqual([
        '/other.jpg',
        '/same.jpg',
        '/same.jpg',
      ]);
    });
  });
});
