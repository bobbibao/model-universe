/** The push services of Chrome and Edge, Firefox, Safari and Windows. */
const HOSTS = ['fcm.googleapis.com', 'updates.push.services.mozilla.com'];
const HOST_SUFFIXES = ['.push.apple.com', '.notify.windows.com', '.push.services.mozilla.com'];

/** The server writes to the address a browser names, so it only takes those of the known push services. */
export const isPushServiceUrl = (address: string): boolean => {
  const url = URL.parse(address);
  if (url?.protocol !== 'https:' || url.port !== '' || url.username !== '' || url.password !== '') return false;
  return HOSTS.includes(url.hostname) || HOST_SUFFIXES.some((suffix) => url.hostname.endsWith(suffix));
};
