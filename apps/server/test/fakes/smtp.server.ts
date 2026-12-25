import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { type AddressInfo, createServer, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { TLSSocket } from 'node:tls';

/** A certificate for 127.0.0.1 that nobody keeps. */
const makeCertificate = () => {
  const folder = mkdtempSync(join(tmpdir(), 'smtp-'));
  const [key, cert] = [join(folder, 'key.pem'), join(folder, 'cert.pem')];
  try {
    const subject = ['-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1'];
    const kind = ['-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-days', '2'];
    execFileSync('openssl', ['req', '-x509', ...kind, ...subject, '-keyout', key, '-out', cert], { stdio: 'ignore' });
    return { key: readFileSync(key, 'utf8'), cert: readFileSync(cert, 'utf8') };
  } finally {
    rmSync(folder, { recursive: true });
  }
};

/** A mail server that switches to TLS and knows some mailboxes; it remembers the commands it got. */
export const startSmtpServer = async (passwords: Readonly<Record<string, string>>) => {
  const certificate = makeCertificate();
  const commands: string[] = [];
  const sockets = new Set<Socket>();
  const talk = (socket: Socket) => {
    const lines = createInterface({ input: socket });
    lines.on('line', (line) => {
      const [command = '', , login = ''] = line.split(' ');
      commands.push(command);
      if (command === 'EHLO') socket.write('250-mail.test\r\n250-STARTTLS\r\n250 AUTH PLAIN\r\n');
      else if (command === 'STARTTLS') {
        lines.close();
        socket.removeAllListeners('data');
        socket.write('220 Go ahead\r\n');
        talk(new TLSSocket(socket, { isServer: true, ...certificate }));
      } else if (command === 'AUTH') {
        const [, user = '', password] = Buffer.from(login, 'base64').toString().split('\0');
        const isRight = passwords[user] !== undefined && passwords[user] === password;
        // Some servers repeat what they got.
        socket.write(isRight ? '235 Welcome\r\n' : `535 Wrong password ${password}\r\n`);
      } else if (command === 'QUIT') socket.end('221 Bye\r\n');
      else socket.write('250 OK\r\n');
    });
  };
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on('error', () => undefined);
    socket.write('220 mail.test ESMTP\r\n');
    talk(socket);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    port: (server.address() as AddressInfo).port,
    certificate: certificate.cert,
    commands,
    close: () => {
      for (const socket of sockets) socket.destroy();
      server.close();
    },
  };
};
