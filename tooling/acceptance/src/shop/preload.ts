/**
 * Loaded into the shop's process before anything else (`node --import`). It keeps the shop on this machine, and at the
 * date of the recordings.
 */
import { Socket } from 'node:net';

const LOCAL = new Set(['localhost', '127.0.0.1', '::1']);

type Connect = (this: Socket, ...args: unknown[]) => Socket;
// eslint-disable-next-line @typescript-eslint/unbound-method -- Called with the socket it was taken from.
const connect = Socket.prototype.connect as Connect;
const guarded: Connect = function (...args) {
  // Node passes its already normalized arguments as one array.
  const [target] = args.flat() as [{ host?: string; path?: string } | undefined];
  if (typeof target === 'object' && target.path === undefined && !LOCAL.has(target.host ?? 'localhost')) {
    process.stderr.write(`Blocked a connection to ${String(target.host)}: tests stay on this machine.\n`);
    queueMicrotask(() => this.destroy(new Error(`Connections to ${String(target.host)} are blocked in tests.`)));
    return this;
  }
  return connect.apply(this, args);
};
Socket.prototype.connect = guarded;

const offset = Number(process.env.ACCEPTANCE_CLOCK_OFFSET_MS ?? 0);
if (offset !== 0) {
  const now = () => performance.timeOrigin + performance.now() + offset;
  globalThis.Date = new Proxy(Date, {
    construct: (target, args: unknown[], newTarget) =>
      Reflect.construct(target, args.length === 0 ? [now()] : args, newTarget) as Date,
    apply: () => new Date().toString(),
    get: (target, name) => (name === 'now' ? () => Math.floor(now()) : Reflect.get(target, name)) as unknown,
  });
}
