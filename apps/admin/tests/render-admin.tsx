import { act, fireEvent, render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../src/app/routes';

/** Let the fake API read the request body before checking whether Enter sent a write. */
export const submitAndWait = async (form: HTMLFormElement): Promise<void> => {
  await act(async () => {
    fireEvent.submit(form);
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
  });
};

/** Opens the site at an address, as `/orders` for `/admin/orders`. */
export const openAdmin = (path: string) => {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return {
    address: () => `${router.state.location.pathname}${router.state.location.search}`,
    goBack: () => router.navigate(-1),
  };
};
