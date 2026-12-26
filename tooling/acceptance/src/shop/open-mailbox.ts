import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Mailbox } from './mailbox.ts';

/** A mail server on this machine. The shop has to trust its certificate, `mail.crt` in the work directory. */
export const openMailbox = (workDir: string, port: number): Mailbox => {
  const key = path.join(workDir, 'mail.key');
  const cert = path.join(workDir, 'mail.crt');
  execFileSync(
    'openssl',
    `req -x509 -newkey rsa:2048 -nodes -days 3650 -subj /CN=localhost -addext subjectAltName=DNS:localhost
     -keyout ${key} -out ${cert}`.split(/\s+/),
    { stdio: 'ignore' },
  );
  const mailbox = new Mailbox({ key: readFileSync(key), cert: readFileSync(cert) });
  mailbox.createServer().listen(port, 'localhost');
  return mailbox;
};
