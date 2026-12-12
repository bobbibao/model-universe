'use client';

import { useEffect } from 'react';
import { ToastContainer } from 'react-toastify';
import { Events, eventEmitter } from '@/shared/client/utils/eventEmitter';
import { installClientErrorReporting } from '@/shared/client/utils/clientErrors';
import { showToast, CustomCloseButton, CustomToastIcon, SmoothSlide } from '@/shared/client/utils/toast';

interface ToastProviderProps {
  children: React.ReactNode;
}

interface ValidationMessagesEvent {
  title?: string;
  validationMessages?: string[];
}

export default function ToastProvider({ children }: ToastProviderProps) {
  // Validation messages returned by the API (ApiResponse.userValidationMessages) are shown as an error toast.
  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as unknown as { __showToast?: typeof showToast }).__showToast = showToast;
    }
    installClientErrorReporting();

    eventEmitter.subscribe(Events.OPEN_MODAL_MESSAGES_ERRORS, ({ title, validationMessages }: ValidationMessagesEvent) => {
      const lines = [title, ...(validationMessages || []).map((message) => `• ${message}`)].filter(Boolean);
      showToast.error(lines.join('\n'), {
        style: { whiteSpace: 'pre-line' },
        autoClose: 5000,
      });
    });
    return () => eventEmitter.unsubscribe(Events.OPEN_MODAL_MESSAGES_ERRORS);
  }, []);

  return (
    <>
      {children}
      <ToastContainer
        position="top-right"
        transition={SmoothSlide}
        newestOnTop={false}
        autoClose={3000}
        hideProgressBar={false}
        closeOnClick={false}
        pauseOnHover={true}
        draggable={true}
        draggablePercent={30}
        closeButton={(props) => <CustomCloseButton {...props} />}
        icon={({ type }) => <CustomToastIcon type={type} />}
      />
    </>
  );
}
