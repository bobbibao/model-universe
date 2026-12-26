import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { type IRoute, type Method, type Role } from './route.interface.ts';
import { readCoverage } from './read-coverage.ts';
import { RouteReader, SIGNED_IN } from './read-routes.ts';

const appDir = path.resolve(import.meta.dirname, '../../../../apps/web-ecommerce');

// The shop's own access tables, so the inventory cannot disagree with them.
interface IAccessTables {
  readonly protectedRoutes: readonly string[];
  readonly adminRoutes: readonly string[];
}
const { protectedRoutes, adminRoutes } = (await import(
  path.join(appDir, 'src/core/server/routes/Auth.Route.ts')
)) as IAccessTables;
const { staffMayCall } = (await import(path.join(appDir, 'src/shared/staff-access.ts'))) as {
  staffMayCall: (method: Method, path: string) => boolean;
};

const isUnder = (route: string, prefix: string) => route === prefix || route.startsWith(`${prefix}/`);

const accessOf = (method: Method, route: string): readonly Role[] => {
  const below = route.replace(/^\/api/, '');
  if (isUnder(below, '/agent/v1')) return ['agent'];
  if (adminRoutes.some((prefix) => isUnder(below, prefix)))
    // The staff table matches numeric ids; `1` stands for any of them.
    return staffMayCall(method, below.replace(/:\w+/g, '1')) ? ['staff', 'admin'] : ['admin'];
  if (protectedRoutes.some((prefix) => isUnder(below, prefix))) return ['customer', 'staff', 'admin'];
  return ['guest', 'customer', 'staff', 'admin'];
};

const patternOf = (route: string, segment: string) =>
  new RegExp(`^${route.replace(/:\w+/g, segment).replace(/\/\*$/, '/.+')}$`);

const NO_COVERAGE: ReturnType<typeof readCoverage> = { requests: [], serviceCalls: new Map() };

const listFiles = (directory: string): string[] =>
  readdirSync(path.join(appDir, directory), { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file))
    .map((file) => path.join(appDir, directory, file));

/**
 * Every route of today's shop, read from its code. Needs no installed dependencies of the shop. Which tests cover a
 * route is read only on request, because that takes several times as long.
 */
export const readShopRoutes = ({ hasCoverage = true } = {}): readonly IRoute[] => {
  const config = ts.readConfigFile(path.join(appDir, 'tsconfig.json'), (file) => readFileSync(file, 'utf8'));
  const { options } = ts.parseJsonConfigFileContent(config.config, ts.sys, appDir);
  const tests = hasCoverage ? [...listFiles('tests'), ...listFiles('e2e')] : [];
  const program = ts.createProgram([...listFiles('src/app/api'), ...tests], {
    ...options,
    noEmit: true,
  });
  const reader = new RouteReader(program, appDir);
  const coverage = hasCoverage ? readCoverage(program, reader, appDir) : NO_COVERAGE;
  const found = reader.read();

  return found.map(({ calls, ...route }, index): IRoute => {
    const pattern = patternOf(route.path, '[^/]+');
    const http = coverage.requests
      .filter(({ method, path: requested }) => method === route.method && pattern.test(requested))
      // A request belongs to the first route that matches it, as in Express.
      .filter(({ path: requested }) =>
        found
          .slice(0, index)
          .every((earlier) => earlier.method !== route.method || !patternOf(earlier.path, '[^/]+').test(requested)),
      )
      .map(({ file }) => file);
    const service = calls.flatMap((call) => [...(coverage.serviceCalls.get(call) ?? [])]);
    const shadow = found
      .slice(0, index)
      .find((earlier) => earlier.method === route.method && patternOf(earlier.path, '[^/]+').test(route.path));
    return {
      ...route,
      // A handler may be stricter than the tables in front of it.
      access: accessOf(route.method, route.path).filter(
        (role, _index, roles) =>
          (role !== 'guest' || !route.guards.includes(SIGNED_IN)) &&
          (role !== 'staff' || roles.includes('customer') || !route.guards.includes('admin role')),
      ),
      guards: route.guards.filter((guard) => guard !== SIGNED_IN),
      coverage: http.length > 0 ? 'http' : service.length > 0 ? 'service' : 'none',
      tests: [...new Set([...http, ...service])].sort(),
      ...(shadow ? { shadowedBy: `${shadow.method} ${shadow.path}` } : {}),
    };
  });
};
