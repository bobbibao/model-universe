import { createServer, type Server, type Socket } from 'node:net';
import { TLSSocket } from 'node:tls';

interface IMail {
  readonly to: string;
  readonly text: string;
}

const decode = (raw: string): string =>
  raw
    // Quoted-printable: soft line breaks, then the bytes of each `=C3=A1`.
    .replace(/=\r\n/g, '')
    .replace(/(?:=[0-9A-F]{2})+/g, (bytes) => Buffer.from(bytes.replaceAll('=', ''), 'hex').toString('utf8'));

/** Receives the shop's mail and keeps it in memory. The shop insists on TLS, so the mailbox upgrades like a real one. */
export class Mailbox {
  readonly mails: IMail[] = [];
  private readonly credentials: { readonly key: Buffer; readonly cert: Buffer };

  constructor(credentials: { readonly key: Buffer; readonly cert: Buffer }) {
    this.credentials = credentials;
  }

  createServer(): Server {
    return createServer((socket) => {
      socket.write('220 localhost ESMTP\r\n');
      this.converse(socket, ['STARTTLS']);
    });
  }

  private converse(socket: Socket, extensions: readonly string[]): void {
    let buffer = '';
    let isMessage = false;
    let to = '';
    const reply = (line: string) => socket.write(`${line}\r\n`);
    const receive = (chunk: Buffer) => {
      buffer += chunk.toString('latin1');
      for (;;) {
        const end = isMessage ? '\r\n.\r\n' : '\r\n';
        const position = buffer.indexOf(end);
        if (position < 0) return;
        const text = buffer.slice(0, position);
        buffer = buffer.slice(position + end.length);
        if (isMessage) {
          this.mails.push({ to, text: decode(text) });
          isMessage = false;
          reply('250 stored');
          continue;
        }
        const command = text.slice(0, 4).toUpperCase();
        if (command === 'EHLO')
          reply(['250-localhost', ...extensions.map((name) => `250-${name}`), '250 OK'].join('\r\n'));
        else if (command === 'STAR') {
          reply('220 ready');
          socket.off('data', receive);
          this.converse(new TLSSocket(socket, { isServer: true, ...this.credentials }), []);
          return;
        } else if (command === 'DATA') {
          isMessage = true;
          reply('354 end with a dot');
        } else if (command === 'QUIT') socket.end('221 bye\r\n');
        else {
          if (command === 'RCPT') to = /<(.+)>/.exec(text)?.[1] ?? '';
          reply('250 OK');
        }
      }
    };
    socket.on('data', receive);
    socket.on('error', () => socket.destroy());
  }
}
