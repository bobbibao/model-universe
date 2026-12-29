import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { NotFoundError } from '#common/domain/errors.js';
import { ConnectionChecker } from '../../application/services/connection.checker.js';

/** The addresses of one endpoint, as Express takes them; the sign-in belongs to both. */
const ENDPOINTS = [
  { audience: 'admin', pattern: /\/mcp\/admin\/?$/i },
  { audience: 'shop', pattern: /\/mcp\/account\/?$/i },
] as const;

/** While the owner has connections off, nothing tells a visitor that this shop could have them. */
@Injectable()
export class ConnectionSwitchMiddleware implements NestMiddleware {
  constructor(private readonly checker: ConnectionChecker) {}

  async use({ originalUrl }: Request, _response: Response, next: NextFunction): Promise<void> {
    const [path = ''] = originalUrl.split('?', 1);
    const known = ENDPOINTS.filter(({ pattern }) => pattern.test(path));
    const wanted = known.length > 0 ? known : ENDPOINTS;
    const open = await Promise.all(wanted.map(({ audience }) => this.checker.isOn(audience)));
    if (!open.includes(true)) throw new NotFoundError('There is nothing here.');
    next();
  }
}
