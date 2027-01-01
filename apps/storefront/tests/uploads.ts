import { fireEvent, waitFor } from '@testing-library/react';
import { expect } from 'vitest';

/** The storage answers every upload with the next file, from 40 on. */
export const fakeUploads = () => {
  URL.createObjectURL = () => 'blob:photo';
  let id = 40;
  return {
    'POST /api/v1/uploads': () => ({
      status: 201,
      body: { uploadId: '4b0f3f0e-0000-4000-8000-000000000001', url: 'https://files.example/a', headers: {} },
    }),
    'PUT /a': {},
    'POST /api/v1/uploads/4b0f3f0e-0000-4000-8000-000000000001/complete': () => ({ status: 201, body: { id: id++ } }),
  };
};

/** Chooses files in a field and waits until they are uploaded. */
export const chooseFiles = async (field: HTMLElement, count: number, type = 'image/png'): Promise<void> => {
  const files = Array.from({ length: count }, (_, index) => new File(['x'], `anh-${String(index)}`, { type }));
  fireEvent.change(field, { target: { files } });
  await waitFor(() => {
    expect(field).toBeEnabled();
  });
};
