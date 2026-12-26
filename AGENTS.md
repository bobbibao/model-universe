# Code guidelines

For `apps/server`, `apps/admin`, `apps/storefront`, `packages/*` and `tooling/*`. `apps/web-ecommerce` and
`apps/agent-service` keep the conventions in `CLAUDE.md` and their own docs. New to the server? Start with `apps/server/README.md`.

These are defaults, not laws: follow them unless the situation calls for something else, and then say why in the pull
request. Judgement beats blind rule-following.

## Commands

```
pnpm install --frozen-lockfile
pnpm check          # lint + layers, type-check, unit tests, build, formatting, unused code
pnpm test:db        # tests on disposable containers (needs Docker)
pnpm contracts      # writes the OpenAPI document and the typed client; commit the result
```

## Reuse first

1. Look for the rule, service, test or contract that already exists in this repository and move or adapt it with its
   tests. Write something new only where neither the repository nor a good library has it, and say why.
2. Prefer a widely used, maintained, safe and light library over hand-written plumbing. Check the licence before copying
   code and keep its notice.
3. Prefer the patterns of each library's current major version. Read the docs of the version in the lockfile before
   using an API.

## Design

4. Use cases, handlers, adapters and repositories depend on interfaces and `implements` them (`IPaymentGateway`,
   `IUnitOfWork`, `IEventPublisher`). Bind them with Nest custom providers: `{ provide: TOKEN, useClass }` and
   `@Inject(TOKEN)`.
5. Keep it simple: no layers, wrappers, base classes, factories or generic helpers the feature does not need.
6. A rule, mapping or UI piece used twice moves to its shared home (`apps/server/src/common`, `apps/server/test`,
   `packages/domain`, `packages/ui`) instead of being copied.
7. SOLID: one job per class; extend by adding a class (adapter, handler, policy), not by editing a switch; fakes and
   real adapters implement the same small interface.
8. Share behaviour through a base class only when several modules really repeat it; otherwise compose.
9. Folders go by business area, module, layer, then aggregate: `modules/growth/marketing/domain/ads/`.
10. The admin builds its screens from the atoms, molecules, organisms and templates of `packages/ui`; add a variant
    instead of copying a component. The storefront keeps the look of today's shop with components of its own.

## Inside a server module

```
modules/<area>/<module>/
  <module>.module.ts   wiring: interfaces -> classes
  index.ts             facade and types: the only import other modules may use
  domain/              no Nest, Sequelize or fetch
    <name>.entity.ts       the main object: a class with its rules
    <name>.policy.ts       a rule of its own; small types that belong to one of these have no suffix
  application/
    commands/<action>/     <action>.command.ts + <action>.handler.ts
    queries/<question>/    <question>.query.ts + <question>.handler.ts
    queries/<name>.view.ts an answer several handlers share
    event-handlers/        <action>-on-<event>.handler.ts
    ports/                 interfaces that other code implements for this module
    services/              steps that several handlers share
  infrastructure/      one folder per outside system: payos/, persistence/ (models, repositories)
  presentation/        admin/, customer/, webhooks/ controllers; dto/ (zod)
```

- That is most modules. A larger one is divided by aggregate, the group of objects that change together (an ad with its
  budget), and never by kind of file. Three rules keep it readable:
  1. Divide a layer only when it holds more than ten files; the others stay flat.
  2. No folder for one or two files. A small aggregate joins the nearest one; what several share lies directly in the
     layer. Inside an aggregate of `application/` only `commands/` and `queries/` are folders; `ports/` and `services/`
     come back when more than ten files lie beside them.
  3. No folder holds more than ten files. `test/module-folders.test.ts` checks the second and the third rule.

  ```
  modules/growth/marketing/
    domain/ads/                       ad.entity.ts, budget.policy.ts
    application/ads/                  commands/pause-ads/, ad.closer.ts, ad.repository.interface.ts
    infrastructure/persistence/ads/   ad-campaign.model.ts, ad.repository.ts
    ... the same for campaigns/ and posts/
  ```

- `presentation -> application -> domain`; `infrastructure` implements `application/ports`.
- `src/database/` holds the connection, transactions and migrations; only `infrastructure` needs it. A module never
  imports a migration.
- Adapters live in `infrastructure/`, in the folder of the system they talk to; there is no `adapters/` folder.
- An interface lives with its owner: a port in `ports/`, options next to the only class that takes them, the shape of a
  business object in `domain/`. No general `interfaces/` folder.
- Create a folder when its first file arrives. A file of a few lines belongs in the file it serves.
- When a module grows long, ask first whether it holds two businesses: money that comes in is `sales/payments`, money
  that goes back is `sales/refunds`.
- Tests live in `apps/server/test/`, which mirrors `src/`: `test/<area>/<module>/{unit,db}/`. Packages and
  `apps/admin` keep theirs in `tests/`.
- Read another module's data: its facade. React to a change in another module: a domain event through the outbox.
  Change several modules atomically: the owning use case passes its transaction along.
  SQL counts too: `test/table-owners.test.ts` lists the few tables a module may read of a neighbour, and why.
- A simple module keeps what it reads and writes in one place and has few rules of its own. It has no layers, but every
  file has its folder; only `index.ts`, `<module>.module.ts` and a facade lie outside one:

  ```
  modules/<area>/<module>/
    controllers/   dto/   services/   models/
    policies/      pure rules: no Nest, Sequelize or fetch
    interfaces/    what another module implements for this one
    event-handlers/, repositories/, reports/, messages/, channels/ when the module has them
  ```

- Take the layers above instead when money, stock or permissions depend on the module, when it talks to an outside
  system, or when it changes several things in one transaction. `sales/payments` shows them, `catalog/categories` the
  simple shape.
- `sales/payments` is the reference module: copy its shape for a new one.

## Inside a front end

```
src/features/<feature>/
  pages/        <name>-page.tsx: one component per page of the site
  components/   the parts of these pages
  hooks/        use-<name>.ts
  utils/        the rest: types, calls to the server, rules, texts
  styles/       CSS files, where utility classes are not enough
```

- No file lies directly in a feature. A route (`src/app/`) reads the address, loads the data, sets the metadata and
  shows one page.
- What several features share: `src/components/<group>/` (`forms`, `icons`, `feedback`...), `src/hooks/` and
  `src/lib/<group>/` (`api`, `utils`...). What only one feature uses lies in that feature.
- Shared CSS of the storefront: `src/styles/base/` (colours, fonts, page), `src/styles/components/` (shared components)
  and `src/styles/shop/` (rules of several pages). The layout loads them; their order decides, so keep it.
- Storefront: components are drawn on the server. `'use client'` stands only in the file where the server hands over to
  the browser, because of a state, an effect or an event; everything that file imports belongs to the browser anyway.
  Hand over as low as possible: the clock of a sale, not its page. `useTranslations` and `Link` work on both sides.

## Types, interfaces and classes

| Need                                                                   | Use                                                                                  |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Contract a class implements; injected port                             | `interface IXxx` + `Symbol` token in the same file                                   |
| Data at a boundary (request, webhook, event payload, job, environment) | zod schema; `type X = z.infer<typeof xSchema>`; parse before use                     |
| Other object shape                                                     | `interface IXxx`                                                                     |
| Union, mapped or function type                                         | `type`                                                                               |
| Fixed set of values                                                    | `as const` object or tuple + derived union type; no `enum`                           |
| Provider with behaviour                                                | `class` with a role suffix, depends on interfaces                                    |
| Command, query                                                         | `class` extending `Command<T>` / `Query<T>`                                          |
| Business object with rules                                             | `class` in `domain/`, private constructor + `create()` that validates                |
| Pure rule                                                              | `function` in `@mu/domain`, or in the module's `domain/` when only it needs the rule |
| Business error                                                         | `class XxxError extends DomainError` with a contract error code                      |

- Named exports only; one exported class per file, named like the file. Exception: the general business errors share
  `common/domain/errors.ts`, because each is one line.
- In `apps/server`, import another top folder as `#common/...`, `#platform/...`, `#database/...`, `#events/...`,
  `#modules/...` (tests only) or `#test/...`; use relative paths inside one module or folder.
- `readonly` data by default; `unknown` instead of `any`; `satisfies` for config; no `!` outside tests; `undefined` for
  optional fields, `null` only for nullable columns. Generics only with two real uses.

## Naming

| Thing                      | Convention                                                 | Example                                                                        |
| -------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Files                      | kebab-case + role suffix                                   | `create-payment-link.command.ts`, `payment-link.entity.ts`, `payos.gateway.ts` |
| Classes                    | PascalCase, end with the role of the file suffix           | `PayosGateway`, `PaymentLinkRepository`                                        |
| Interfaces                 | start with `I`                                             | `IPaymentGateway`                                                              |
| Functions, variables       | camelCase; verbs for functions                             | `minimumDepositVnd()`                                                          |
| Booleans                   | `is`, `has`, `can`, `should`                               | `isSettled`                                                                    |
| Constants, DI tokens       | UPPER_SNAKE_CASE                                           | `MIN_DEPOSIT_PERCENT`, `EVENT_PUBLISHER`                                       |
| Event names                | `<module>.<PastTense>.v<n>`                                | `payments.PaymentConfirmed.v1`                                                 |
| Command and query handlers | `<Action>Handler`, `<Question>Handler`                     | `CreatePaymentLinkHandler`                                                     |
| Event handlers             | `<Action>On<Event>Handler`; inbox name `<module>.<action>` | `payments.cancelPaymentLinks`                                                  |
| Queues, URLs               | kebab-case                                                 | `/payment-link`                                                                |
| Schemas, tables, columns   | snake_case                                                 | `payments.payment_link`                                                        |
| Money                      | whole VND `number`, name ends in `Vnd`                     | `amountVnd`                                                                    |

An adapter carries the name of an outside system (`PayosGateway`), never that of a library (`Sequelize`, `Bcrypt`): the class
behind `IAdRepository` is `AdRepository` in `ad.repository.ts`, and its folder `persistence/` says the rest.

Use the words of `docs/GLOSSARY.md`; avoid abbreviations and vague names (`data`, `info`, `manager`, `utils`). Code,
comments and logs are English; text for people is Vietnamese, plus English on the storefront.

## Server rules

- Environment only through the config module, validated by zod at startup; a wrong value stops the process.
- Time is `timestamptz` in UTC; business days, reports and schedules are computed in `Asia/Ho_Chi_Minh` with a time zone
  library, never with hand-written offsets.
- One exception filter maps `DomainError` to `{ error, code, reason?, retryable? }`; no stack traces to clients, no
  swallowed errors.
- A command handler writes its data and its outbox events in one transaction, and is safe to call twice; a test proves
  both. No transaction stays open during a call to an outside service.
- Every endpoint has an access decorator, a 401/403 test, and an other-owner test when it takes a resource id.
- Money rows are append-only, enforced by the database.
- Logs redact passwords, tokens, phone numbers and full addresses.

## Short and clear

- Short functions with guard clauses; the shortest clear code wins.
- Comment a non-obvious reason or business rule, never what the code already says.
- No dead or commented-out code, unused exports, `console.log`, `any`, `@ts-ignore`, `as unknown as`, catch blocks that
  only log or rethrow, checks for impossible states, TODOs without an issue, or emoji.
- Add no markdown, script or configuration file unless a tool or a person needs it; a module gets no README of its own.
- Small pull requests; Conventional Commits (commitlint).
