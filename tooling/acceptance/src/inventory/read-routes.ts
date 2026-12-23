import path from 'node:path';
import ts from 'typescript';
import { type InputSource, type IRoute, type IRouteError, type Method } from './route.interface.ts';

export type StaticRoute = Omit<IRoute, 'access' | 'coverage' | 'tests' | 'shadowedBy'> & {
  /** `file#Class.method` of every service method the handler calls itself. */
  readonly calls: readonly string[];
};

const HTTP_ERRORS: Readonly<Record<string, { status: number; code?: string }>> = {
  badRequest: { status: 400 },
  unauthorized: { status: 401, code: 'AUTH_REQUIRED' },
  forbidden: { status: 403, code: 'FORBIDDEN' },
  notFound: { status: 404, code: 'NOT_FOUND' },
  conflict: { status: 409 },
  policyApprovalRequired: { status: 409, code: 'POLICY_APPROVAL_REQUIRED' },
  serviceUnavailable: { status: 503, code: 'SERVICE_UNAVAILABLE' },
  technicalError: { status: 500, code: 'SERVICE_UNAVAILABLE' },
  tooManyRequests: { status: 429 },
};
/** Where the code argument stands in each `HttpError` factory. */
const CODE_ARGUMENT: Readonly<Record<string, number>> = { badRequest: 2, conflict: 1, serviceUnavailable: 1 };
/** The guard of a handler that turns guests away itself. */
export const SIGNED_IN = 'signed in';
const INPUTS = new Set(['params', 'query', 'body', 'cookies', 'headers']);
/** Services call each other widely; past this many calls an error no longer says anything about the route. */
const MAX_DEPTH = 5;

const literal = (node: ts.Node | undefined): string | undefined => {
  if (!node) return undefined;
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isTemplateExpression(node))
    return node.head.text + node.templateSpans.map((span) => `\${…}${span.literal.text}`).join('');
  if (ts.isConditionalExpression(node))
    return [literal(node.whenTrue), literal(node.whenFalse)].filter(Boolean).join(' | ');
  return undefined;
};

const unwrap = (node: ts.Expression): ts.Expression => {
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node))
    return unwrap(node.expression);
  // `req.body || {}` and `req.body ?? {}` are still the body.
  if (
    ts.isBinaryExpression(node) &&
    [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(node.operatorToken.kind)
  )
    return unwrap(node.left);
  return node;
};

type Origins = ReadonlyMap<ts.Symbol, 'request' | InputSource>;

/** Reads the shop's controllers with the TypeScript checker, following each handler into the services it calls. */
export class RouteReader {
  private readonly program: ts.Program;
  private readonly appDir: string;
  private readonly checker: ts.TypeChecker;

  constructor(program: ts.Program, appDir: string) {
    this.program = program;
    this.appDir = appDir;
    this.checker = program.getTypeChecker();
  }

  /** The name tests and handlers share for a service method. */
  keyOf(call: ts.CallExpression): string | undefined {
    const declaration = this.declarationOf(call);
    return declaration && this.keyOfDeclaration(declaration);
  }

  read(): StaticRoute[] {
    // Express matches in registration order: files as the directory lists them, then methods as written.
    return this.program
      .getSourceFiles()
      .filter((file) => /src\/app\/api\/(?!ApiBase)[^/]+\.Controller\.ts$/.test(file.fileName))
      .sort((a, b) => (path.basename(a.fileName) < path.basename(b.fileName) ? -1 : 1))
      .flatMap((file) => file.statements.filter(ts.isClassDeclaration))
      .flatMap((controller) => this.readController(controller));
  }

  private readController(controller: ts.ClassDeclaration): StaticRoute[] {
    const prefix = this.decoratorArgument(controller, 'Controller');
    if (prefix === undefined) return [];
    return controller.members.filter(ts.isMethodDeclaration).flatMap((handler) => {
      for (const method of ['Get', 'Post', 'Put', 'Delete']) {
        const route = this.decoratorArgument(handler, method);
        if (route === undefined) continue;
        const name = `${controller.name?.text ?? '?'}.${handler.name.getText()}`;
        return [this.readHandler(handler, method.toUpperCase() as Method, `/api${prefix}${route}`, name)];
      }
      return [];
    });
  }

  private decoratorArgument(node: ts.HasDecorators, name: string): string | undefined {
    for (const { expression } of ts.getDecorators(node) ?? [])
      if (ts.isCallExpression(expression) && expression.expression.getText() === name)
        return literal(expression.arguments[0]) ?? '';
    return undefined;
  }

  private readHandler(handler: ts.MethodDeclaration, method: Method, route: string, name: string): StaticRoute {
    const inputs = new Map<InputSource, Set<string>>();
    const errors = new Map<string, IRouteError>();
    const guards = new Set<string>();
    const visited = new Set<string>();

    const visit = (declaration: ts.SignatureDeclaration, origins: Origins, depth: number): void => {
      const body = 'body' in declaration ? (declaration.body as ts.Node | undefined) : undefined;
      if (!body) return;
      const names = new Map(origins);
      const originOf = (expression: ts.Expression): 'request' | InputSource | undefined => {
        const node = unwrap(expression);
        if (ts.isIdentifier(node)) {
          const symbol = this.checker.getSymbolAtLocation(node);
          return symbol && names.get(symbol);
        }
        if (
          ts.isPropertyAccessExpression(node) &&
          originOf(node.expression) === 'request' &&
          INPUTS.has(node.name.text)
        )
          return node.name.text as InputSource;
        if (ts.isConditionalExpression(node)) return originOf(node.whenTrue) ?? originOf(node.whenFalse);
        if (ts.isObjectLiteralExpression(node))
          return node.properties
            .filter(ts.isSpreadAssignment)
            .map(({ expression }) => originOf(expression))
            .find(Boolean);
        // A helper that takes the input and gives back an open record, such as the request without its key.
        if (
          ts.isCallExpression(node) &&
          this.checker.getIndexInfosOfType(this.checker.getTypeAtLocation(node)).length > 0
        )
          return node.arguments.map(originOf).find(Boolean);
        return undefined;
      };
      const bind = (name: ts.BindingName, origin: 'request' | InputSource) => {
        if (ts.isIdentifier(name)) {
          const symbol = this.checker.getSymbolAtLocation(name);
          if (symbol) names.set(symbol, origin);
        } else if (origin !== 'request' && ts.isObjectBindingPattern(name))
          for (const element of name.elements)
            if (element.dotDotDotToken) bind(element.name, origin);
            else add(origin, (element.propertyName ?? element.name).getText());
      };
      const add = (source: InputSource, field: string) => {
        const fields = inputs.get(source) ?? new Set<string>();
        inputs.set(source, fields.add(field));
      };

      const walk = (node: ts.Node): void => {
        if (ts.isVariableDeclaration(node) && node.initializer) {
          const origin = originOf(node.initializer);
          if (origin) bind(node.name, origin);
        }
        if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
          const origin = originOf(node.expression);
          const field = ts.isPropertyAccessExpression(node)
            ? node.name.text
            : ts.isStringLiteralLike(node.argumentExpression)
              ? node.argumentExpression.text
              : undefined;
          if (origin && origin !== 'request' && field) add(origin, field);
        }
        const error = this.errorOf(node);
        if (error) errors.set(`${error.status} ${error.code ?? ''} ${error.message}`, error);
        const guard = this.guardOf(node);
        if (guard) guards.add(guard);
        if (ts.isCallExpression(node) && depth < MAX_DEPTH) follow(node);
        ts.forEachChild(node, walk);
      };

      const follow = (call: ts.CallExpression): void => {
        const callee = this.declarationOf(call);
        if (!callee) return;
        const next = new Map<ts.Symbol, 'request' | InputSource>();
        const destructured: string[] = [];
        call.arguments.forEach((argument, index) => {
          const origin = originOf(argument);
          const parameter = callee.parameters[index];
          if (!origin || !parameter) return;
          if (ts.isIdentifier(parameter.name)) {
            const symbol = this.checker.getSymbolAtLocation(parameter.name);
            if (symbol) next.set(symbol, origin);
          } else if (origin !== 'request' && ts.isObjectBindingPattern(parameter.name)) {
            for (const element of parameter.name.elements) {
              add(origin, (element.propertyName ?? element.name).getText());
              destructured.push(element.name.getText());
            }
          }
        });
        const key = `${callee.getSourceFile().fileName}:${callee.pos}:${[...next.values(), ...destructured].join()}`;
        if (visited.has(key)) return;
        visited.add(key);
        visit(callee, next, depth + 1);
      };

      walk(body);
    };

    const request = handler.parameters[0] && this.checker.getSymbolAtLocation(handler.parameters[0].name);
    visit(handler, new Map(request ? [[request, 'request' as const]] : []), 0);
    for (const [, field] of route.matchAll(/:(\w+)/g))
      inputs.set('params', (inputs.get('params') ?? new Set<string>()).add(field ?? ''));

    return {
      method,
      path: route.length > 1 ? route.replace(/\/$/, '') : route,
      handler: name,
      guards: [...guards].sort(),
      inputs: Object.fromEntries([...inputs].sort().map(([source, fields]) => [source, [...fields].sort()])),
      success: this.successOf(handler),
      errors: [...errors.values()].sort(
        (a, b) =>
          a.status - b.status || (a.code ?? '').localeCompare(b.code ?? '') || a.message.localeCompare(b.message),
      ),
      calls: this.callsOf(handler),
    };
  }

  private errorOf(node: ts.Node): IRouteError | undefined {
    if (ts.isNewExpression(node) && node.expression.getText() === 'HttpError') {
      const [status, message, , code] = node.arguments ?? [];
      if (!status || !ts.isNumericLiteral(status)) return undefined;
      const name = literal(code);
      return { status: Number(status.text), message: literal(message) ?? '', ...(name ? { code: name } : {}) };
    }
    if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) return undefined;
    if (node.expression.expression.getText() !== 'HttpError') return undefined;
    const factory = node.expression.name.text;
    const known = HTTP_ERRORS[factory];
    if (!known) return undefined;
    const position = CODE_ARGUMENT[factory];
    const code = (position === undefined ? undefined : literal(node.arguments[position])) ?? known.code;
    return { status: known.status, message: literal(node.arguments[0]) ?? '', ...(code ? { code } : {}) };
  }

  private guardOf(node: ts.Node): string | undefined {
    if (ts.isCallExpression(node) && node.expression.getText() === 'CommerceAccessService.require')
      return `${literal(node.arguments[1]) ?? 'finance | compliance'} permission`;
    if (
      ts.isIfStatement(node) &&
      /^!req\.user(\?\.id)?$/.test(node.expression.getText()) &&
      node.thenStatement.getText().includes('HttpError.unauthorized')
    )
      return SIGNED_IN;
    if (ts.isBinaryExpression(node) && /\brole$/.test(node.left.getText()) && /!==?/.test(node.operatorToken.getText()))
      return literal(node.right) === 'ADMIN' ? 'admin role' : undefined;
    return undefined;
  }

  private successOf(handler: ts.MethodDeclaration): IRoute['success'] {
    const found = new Map<string, IRoute['success'][number]>();
    const add = (status: number, kind: string, node?: ts.Expression) => {
      const entry = { status, kind, fields: node ? this.fieldsOf(node) : [] };
      found.set(JSON.stringify(entry), entry);
    };
    const walk = (node: ts.Node): void => {
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
        const { name, expression: target } = node.expression;
        if (name.text === 'sendSuccess') {
          const status = node.arguments[3];
          add(status && ts.isNumericLiteral(status) ? Number(status.text) : 200, 'envelope', node.arguments[1]);
        } else if (name.text === 'redirect') add(302, 'redirect');
        else if (['json', 'end', 'send'].includes(name.text) && /^res\b/.test(target.getText())) {
          const status = /status\((\d+)\)/.exec(target.getText())?.[1];
          add(status ? Number(status) : 200, name.text === 'end' ? 'empty' : 'json', node.arguments[0]);
        }
      }
      ts.forEachChild(node, walk);
    };
    if (handler.body) walk(handler.body);
    return [...found.values()];
  }

  /** Top-level fields of an answer, `[].x` for a list; empty when the shop's types do not say. */
  private fieldsOf(node: ts.Expression): string[] {
    const type = this.checker.getTypeAtLocation(node);
    const awaited = this.checker.getNonNullableType(this.checker.getAwaitedType(type) ?? type);
    const item = this.checker.isArrayType(awaited)
      ? this.checker.getTypeArguments(awaited as ts.TypeReference)[0]
      : undefined;
    return (item ?? awaited)
      .getProperties()
      .filter((property) => {
        const declaration = property.declarations?.[0];
        // Model instances also inherit Sequelize's own members, which are not part of an answer.
        return (
          declaration &&
          !ts.isMethodDeclaration(declaration) &&
          !declaration.getSourceFile().fileName.includes('/node_modules/')
        );
      })
      .map(({ name }) => (item ? `[].${name}` : name))
      .sort();
  }

  private callsOf(handler: ts.MethodDeclaration): string[] {
    const keys = new Set<string>();
    const walk = (node: ts.Node): void => {
      if (ts.isCallExpression(node)) {
        const key = this.keyOf(node);
        if (key?.startsWith('src/core/server/services/')) keys.add(key);
      }
      ts.forEachChild(node, walk);
    };
    if (handler.body) walk(handler.body);
    return [...keys].sort();
  }

  private declarationOf(call: ts.CallExpression): ts.SignatureDeclaration | undefined {
    const declaration = this.checker.getResolvedSignature(call)?.declaration;
    if (!declaration || ts.isJSDocSignature(declaration)) return undefined;
    const file = declaration.getSourceFile();
    return file.isDeclarationFile || file.fileName.includes('/node_modules/') ? undefined : declaration;
  }

  private keyOfDeclaration(declaration: ts.SignatureDeclaration): string | undefined {
    const owner = declaration.parent;
    const file = path.relative(this.appDir, declaration.getSourceFile().fileName);
    const name = declaration.name?.getText();
    if (ts.isClassLike(owner) && name) return `${file}#${owner.name?.text ?? 'default'}.${name}`;
    if (ts.isVariableDeclaration(owner)) return `${file}#${owner.name.getText()}`;
    return name ? `${file}#${name}` : undefined;
  }
}
