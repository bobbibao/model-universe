import { createHash } from 'node:crypto';
import { type IncomingMessage, type ServerResponse } from 'node:http';
import { buffer } from 'node:stream/consumers';

/** The buckets of the new server, below `/files`. It takes any signature: the shop's clock is not the real one. */
export class FakeFileStore {
  private readonly files = new Map<string, Buffer>();

  async answer(request: IncomingMessage, response: ServerResponse, path: string): Promise<void> {
    const copied = request.headers['x-amz-copy-source'];
    if (request.method === 'PUT') {
      const content = typeof copied === 'string' ? this.files.get(`/files/${decodeURIComponent(copied)}`) : undefined;
      const stored = content ?? (await buffer(request));
      this.files.set(path, stored);
      const etag = this.etagOf(stored);
      response
        .writeHead(200, { ETag: etag, 'Content-Type': 'application/xml' })
        .end(content && `<CopyObjectResult><ETag>${etag}</ETag></CopyObjectResult>`);
    } else if (request.method === 'DELETE') {
      this.files.delete(path);
      response.writeHead(204).end();
    } else {
      const stored = this.files.get(path);
      if (stored) response.writeHead(200, { ETag: this.etagOf(stored), 'Content-Length': stored.length }).end(stored);
      else
        response.writeHead(404, { 'Content-Type': 'application/xml' }).end('<Error><Code>NoSuchKey</Code></Error>');
    }
  }

  private etagOf(content: Buffer): string {
    return `"${createHash('md5').update(content).digest('hex')}"`;
  }
}
