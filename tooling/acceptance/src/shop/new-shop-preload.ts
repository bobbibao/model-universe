/** Loaded into the api and the worker of the new server before anything else (`node --import`). */
import './preload.ts';
import http from 'node:http';
import https from 'node:https';

const CARRIER = 'https://api.superai.vn/';
/** Where Claude Code says what it is; the real page is on the internet. */
const APPLICATION = 'https://claude.ai/';
const OUTSIDE = process.env.ACCEPTANCE_OUTSIDE_URL ?? '';
const send = globalThis.fetch;

/** The carrier's address is no setting of the new server, so its calls go to the local stand-in here. */
globalThis.fetch = (input, init) => {
  const address = input instanceof Request ? input.url : String(input);
  return address.startsWith(CARRIER) ? send(`${OUTSIDE}/${address.slice(CARRIER.length)}`, init) : send(input, init);
};

const ask = https.request as (...args: unknown[]) => http.ClientRequest;
/** The server reads that page with `node:https`, which compares where the connection goes. */
https.request = ((address: URL, options: https.RequestOptions, onAnswer: (answer: http.IncomingMessage) => void) =>
  address.href.startsWith(APPLICATION)
    ? http.request(`${OUTSIDE}/${address.href.slice(APPLICATION.length)}`, { ...options, agent: undefined }, onAnswer)
    : ask(address, options, onAnswer)) as typeof https.request;
