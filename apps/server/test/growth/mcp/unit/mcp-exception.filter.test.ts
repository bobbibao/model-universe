import { type ArgumentsHost, Logger } from '@nestjs/common';
import { beforeEach, expect, it, vi } from 'vitest';
import type { IIncidentLog } from '#common/application/incident-log.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { McpExceptionFilter } from '#modules/growth/mcp/http/mcp-exception.filter.js';

const report = vi.fn<IIncidentLog['report']>(() => 'reference');
const filter = new McpExceptionFilter({ report, raise: vi.fn(), settle: vi.fn() });
const host = { getArgByIndex: () => ({ name: 'get_product' }) } as Partial<ArgumentsHost> as ArgumentsHost;
beforeEach(() => {
  report.mockClear();
  vi.spyOn(Logger.prototype, 'error').mockReturnValue();
});

it('passes on what the assistant did wrong', () => {
  expect(filter.catch(new NotFoundError('The product was not found.'), host)).toEqual({
    content: [{ type: 'text', text: 'The product was not found.' }],
    isError: true,
  });
  expect(report).not.toHaveBeenCalled();
});

it('keeps a failure of ours to the shop', () => {
  const answer = filter.catch(new Error('connect ECONNREFUSED 10.0.0.5'), host);
  expect(answer).toMatchObject({ isError: true });
  expect(JSON.stringify(answer)).not.toContain('ECONNREFUSED');
  expect(report).toHaveBeenCalledWith(expect.objectContaining({ source: 'api', where: 'MCP get_product' }));
});
