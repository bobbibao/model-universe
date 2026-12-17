import type { NextFunction, Request, Response } from 'express';
import {
  AuthRequestRateLimitMiddleware,
  CONTACT_MAX,
} from '../../src/core/server/middleware/AuthRequestRateLimit.Middleware';

const call = (path: string, ip: string) => {
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis(), setHeader: jest.fn() };
  const next = jest.fn() as NextFunction;
  AuthRequestRateLimitMiddleware(
    { method: 'POST', path, ip, socket: {} } as unknown as Request,
    res as unknown as Response,
    next,
  );
  return { limited: res.status.mock.calls[0]?.[0] === 429, passed: (next as jest.Mock).mock.calls.length === 1 };
};

describe('contact form rate limit', () => {
  it('lets a visitor send a few messages, then refuses more from the same address with or without a trailing slash', () => {
    for (let i = 0; i < CONTACT_MAX; i++)
      expect(call(i % 2 ? '/api/contact/' : '/api/contact', '198.51.100.7').passed).toBe(true);
    expect(call('/api/contact', '198.51.100.7').limited).toBe(true);
    expect(call('/api/contact/', '198.51.100.7').limited).toBe(true);
    expect(call('/api/contact', '198.51.100.8').passed).toBe(true); // another visitor
  });

  it('keeps the existing limits for password reset requests', () => {
    for (let i = 0; i < 10; i++) expect(call('/api/auth/forgot-password', '198.51.100.9').passed).toBe(true);
    expect(call('/api/auth/forgot-password', '198.51.100.9').limited).toBe(true);
  });
});
