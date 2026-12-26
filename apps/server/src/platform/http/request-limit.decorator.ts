import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { type IRequestLimit, REQUEST_LIMIT_METADATA, RequestLimitGuard } from './request-limit.guard.js';

/** For public routes that send an email or let somebody guess. */
export const LimitRequests = (limit: IRequestLimit) =>
  applyDecorators(SetMetadata(REQUEST_LIMIT_METADATA, limit), UseGuards(RequestLimitGuard));
