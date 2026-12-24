/** Loaded into the api and the worker of the new server before anything else (`node --import`). */
import './preload.ts';

const CARRIER = 'https://api.superai.vn/';
const send = globalThis.fetch;

/** The carrier's address is no setting of the new server, so its calls go to the local stand-in here. */
globalThis.fetch = (input, init) => {
  const address = input instanceof Request ? input.url : String(input);
  return address.startsWith(CARRIER)
    ? send(`${process.env.ACCEPTANCE_OUTSIDE_URL ?? ''}/${address.slice(CARRIER.length)}`, init)
    : send(input, init);
};
