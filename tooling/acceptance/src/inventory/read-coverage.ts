import path from 'node:path';
import ts from 'typescript';
import { type Method } from './route.interface.ts';
import { type RouteReader } from './read-routes.ts';

interface ITestedRequest {
  readonly file: string;
  readonly method: Method;
  readonly path: string;
}

export interface ITestCoverage {
  readonly requests: readonly ITestedRequest[];
  /** Service method (see `RouteReader.keyOf`) to the test files that call it. */
  readonly serviceCalls: ReadonlyMap<string, ReadonlySet<string>>;
}

/** `/api/orders/${id}?tab=all` becomes `/api/orders/*`; undefined when the text is no API path. */
const requestPath = (node: ts.Node): string | undefined => {
  const text = ts.isStringLiteralLike(node)
    ? node.text
    : ts.isTemplateExpression(node)
      ? node.head.text + node.templateSpans.map((span) => `*${span.literal.text}`).join('')
      : undefined;
  const found = text && /(?:^|\*)(\/api\/[^?#]*)/.exec(text)?.[1];
  return found ? found.replace(/\/$/, '') : undefined;
};

/** What today's tests exercise: requests they send themselves and service methods they call. */
export const readCoverage = (program: ts.Program, reader: RouteReader, appDir: string): ITestCoverage => {
  const requests: ITestedRequest[] = [];
  const serviceCalls = new Map<string, Set<string>>();
  for (const source of program.getSourceFiles()) {
    const file = path.relative(appDir, source.fileName);
    if (!/^(tests|e2e)\//.test(file)) continue;
    const walk = (node: ts.Node): void => {
      if (ts.isCallExpression(node)) {
        const verb = ts.isPropertyAccessExpression(node.expression) ? node.expression.name.text.toUpperCase() : '';
        const target = node.arguments[0] && requestPath(node.arguments[0]);
        // `page.route('**/api/...')` answers instead of the shop, so it covers nothing; its verb is not one of these.
        if (target && ['GET', 'POST', 'PUT', 'DELETE'].includes(verb))
          requests.push({ file, method: verb as Method, path: target });
        const key = reader.keyOf(node);
        if (key?.startsWith('src/')) serviceCalls.set(key, (serviceCalls.get(key) ?? new Set()).add(file));
      }
      ts.forEachChild(node, walk);
    };
    walk(source);
  }
  return { requests, serviceCalls };
};
