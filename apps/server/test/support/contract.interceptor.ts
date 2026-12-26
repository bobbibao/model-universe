import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import type { Response } from 'express';
import { type Observable, tap } from 'rxjs';
import type { ZodType } from 'zod';

type DeclaredAnswers = Readonly<Record<string, { readonly standardSchema?: ZodType } | undefined>>;

const isFields = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null;

/** What the answer holds and its schema, which drops every field it does not name, does not. */
const extraFields = (sent: unknown, known: unknown, path = ''): string[] => {
  if (!isFields(sent) || !isFields(known)) return Object.is(sent, known) ? [] : [path];
  return Object.entries(sent).flatMap(([key, value]) =>
    key in known ? extraFields(value, known[key], `${path}/${key}`) : [`${path}/${key}`],
  );
};

const problemsOf = (answer: unknown, schema: ZodType): string[] => {
  const sent: unknown = JSON.parse(JSON.stringify(answer ?? null));
  const result = schema.safeParse(sent);
  if (result.success) return extraFields(sent, result.data);
  return result.error.issues.map(({ path, message }) => `/${path.join('/')}: ${message}`);
};

/**
 * Every answer of every test is what the contract says, and nothing more: a schema describes an answer but does not
 * take away what a handler adds by mistake, such as who of the staff looked at a payment.
 */
export class ContractInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const handler = context.getHandler();
    const declared = (Reflect.getMetadata('swagger/apiResponse', handler) ?? {}) as DeclaredAnswers;
    const schema = Object.entries(declared).find(([status]) => status.startsWith('2'))?.[1]?.standardSchema;
    const isEvent = Reflect.hasMetadata('__sse__', handler);
    return next.handle().pipe(
      tap((answer: unknown) => {
        // The handler wrote the answer itself, piece by piece.
        if (!schema || (!isEvent && context.switchToHttp().getResponse<Response>().headersSent)) return;
        const problems = problemsOf(isEvent && isFields(answer) ? answer.data : answer, schema);
        if (problems.length)
          throw new Error(
            `${context.getClass().name}.${handler.name} answers outside its contract: ${problems.join(', ')}`,
          );
      }),
    );
  }
}
