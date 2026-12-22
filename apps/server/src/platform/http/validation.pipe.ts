import { BadRequestException, StandardSchemaValidationPipe } from '@nestjs/common';

/** Checks `@Body({ schema })`, `@Param({ schema })` and `@Query({ schema })` and names every wrong field. */
export const createValidationPipe = (): StandardSchemaValidationPipe =>
  new StandardSchemaValidationPipe({
    exceptionFactory: (issues) =>
      new BadRequestException({
        message: 'The request is not valid.',
        details: issues.map(({ path = [], message }) => ({
          path: path.map((segment) => String(typeof segment === 'object' ? segment.key : segment)).join('.'),
          message,
        })),
      }),
  });
