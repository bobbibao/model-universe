'use client';

import axios from 'axios';
import { withoutLocale } from '@/i18n/config';
import englishErrors from '@/messages/errors/en.json';
import vietnameseErrors from '@/messages/errors/vi.json';
import * as querystring from 'querystring';
import { showToast } from '@/shared/client/utils/toast';
import ApiResponse from '@/shared/client/utils/ApiResponseUtils';
import camelCaseKeys from 'camelcase-keys';
import { Events, eventEmitter } from '@/shared/client/utils/eventEmitter';

// `quiet`: the caller confirms the result with its own toast, so the server's success message is not shown too.
// `silent`: a background lookup (address lists, map lookups) whose failure the caller shows in place, so no error
// toast is shown for it.
declare module 'axios' {
  interface AxiosRequestConfig {
    quiet?: boolean;
    silent?: boolean;
  }
}

function axiosCreate(baseUrl: string) {
  return axios.create({
    baseURL: baseUrl,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache',
      'Access-Control-Allow-Origin': '*',
    },
    paramsSerializer: (params) => querystring.stringify(params),
  });
}

const axiosInstance = axiosCreate('/api/');
axiosInstance.interceptors.request.use(config => { config.headers['Accept-Language'] = document.documentElement.lang === 'en' ? 'en' : 'vi'; return config; });
// The server's default refusal texts (HttpError.forbidden / notFound with no reason of their own).
const GENERIC_SERVER_MESSAGES = ['You are not permitted to perform this action.', 'The requested record was not found.'];
const errorMessage = (code: string) => {
  const messages: Record<string,string> = document.documentElement.lang === 'en' ? englishErrors : vietnameseErrors;
  return messages[code];
};
axiosInstance.interceptors.response.use(
  function (response) {
    const apiResponse = new ApiResponse(response);

    if (apiResponse.data) apiResponse.data = camelCaseKeys(apiResponse.data, { deep: true });

    if (apiResponse.toastType === 'error')
      if (apiResponse.userMessages) {
        const messages = Array.isArray(apiResponse.userMessages)
          ? apiResponse.userMessages
          : [apiResponse.userMessages];
        const singleLine = messages.join('\n');
        showToast.error(singleLine, { autoClose: 5000 });
      }

    if (apiResponse.displayValidation && apiResponse.userValidationMessages) {
      const validationModalProps = {
        title: 'Validation Modal',
        show: true,
        validationMessages: apiResponse.userValidationMessages,
        onClose: () => {
          // define what should happen when the modal is closed
        },
      };

      eventEmitter.dispatch(Events.OPEN_MODAL_MESSAGES_ERRORS, validationModalProps);
    }

    if (apiResponse.toastType === 'success' && apiResponse.userMessages && !response.config.quiet) {
      showToast.success(apiResponse.userMessages.join('\n'));
    }

    return {
      ...response,
      data: apiResponse.data,
    };
  },
  function (error) {
    const apiResponse = new ApiResponse(error.response);
    // A Vietnamese page keeps the server's own reason for a refusal ("Finance and Compliance must be two people") over
    // the generic "not permitted" / "not found" text; English pages keep the generic text, since those reasons are Vietnamese.
    const specificReason =
      ['FORBIDDEN', 'NOT_FOUND'].includes(apiResponse.errorCode ?? '') &&
      document.documentElement.lang !== 'en' &&
      !!apiResponse.userMessages?.length &&
      !GENERIC_SERVER_MESSAGES.includes(apiResponse.userMessages.join('\n'));
    if (apiResponse.errorCode && errorMessage(apiResponse.errorCode) && !specificReason)
      apiResponse.userMessages = [errorMessage(apiResponse.errorCode)];
    if (apiResponse.statusCode === 401) {
      // Session missing or expired: send the user to sign in and come back afterwards.
      // localStorage is kept on purpose (it holds the guest cart).
      showToast.dismiss();
      showToast.error(apiResponse.userMessages?.join('\n') || errorMessage('AUTH_REQUIRED'));
      const { pathname, search } = window.location;
      if (!withoutLocale(pathname).startsWith('/auth/')) {
        window.location.assign(`/${document.documentElement.lang === 'en' ? 'en' : 'vi'}/auth/signin?redirect=${encodeURIComponent(pathname + search)}`);
      }
      return Promise.reject(error);
    }

    if (error.config?.silent) return Promise.reject(error);
    if (apiResponse.userValidationMessages) {
      eventEmitter.dispatch(Events.OPEN_MODAL_MESSAGES_ERRORS, {
        title: apiResponse.userMessages?.join('\n'),
        validationMessages: apiResponse.userValidationMessages,
      });
    } else if (apiResponse.userMessages) {
      // The message doubles as the toast id, so a page whose parallel requests fail for the same reason (e.g. the
      // AI service is down) shows it once instead of once per request.
      const message = apiResponse.userMessages.join('\n');
      showToast.error(message, { toastId: message });
    } else {
      const message = errorMessage('NETWORK_ERROR');
      showToast.error(message, { toastId: message, autoClose: 6000 });
    }
    return Promise.reject(error);
  },
);

// Features own their loading states; no global promise-tracker subscriber remains.
export default axiosInstance;
