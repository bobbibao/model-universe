import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { NotFoundError } from '#common/domain/errors.js';
import { ConnectionChecker } from '../../application/services/connection.checker.js';

/** While the owner has connections off, nothing tells a visitor that this shop could have them. */
@Injectable()
export class ConnectionSwitchMiddleware implements NestMiddleware {
  constructor(private readonly checker: ConnectionChecker) {}

  async use(_request: Request, _response: Response, next: NextFunction): Promise<void> {
    if (!(await this.checker.isOn())) throw new NotFoundError('There is nothing here.');
    next();
  }
}
