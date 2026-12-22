import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const SERVER = join(import.meta.dirname, '../../apps/server');
const MODULES = join(SERVER, 'src/modules');
const MODULE_DIR = `${MODULES}/{{area}}/{{module}}`;
const MODULE_FILE = `${MODULE_DIR}/{{module}}.module.ts`;
const FEATURE_MODULES = join(SERVER, 'src/feature-modules.ts');
const EVENT_NAME = /^(?<source>[a-z][a-zA-Z]*)\.(?<event>[A-Z][a-zA-Z]*)\.v\d+$/;

const kebab = (label) => (value) => /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(value) || `${label} is kebab-case.`;
const directories = (path) =>
  existsSync(path)
    ? readdirSync(path, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map(({ name }) => name)
    : [];
const existingModules = () =>
  directories(MODULES).flatMap((area) => directories(join(MODULES, area)).map((module) => `${area}/${module}`));

const askModule = { type: 'list', name: 'target', message: 'Module', choices: existingModules() };
const ask = (name, message) => ({ type: 'input', name, message, validate: kebab(message) });

/** Adds the class to the module's `providers` and imports it. */
const register = (className, file) => [
  { type: 'modify', path: MODULE_FILE, pattern: /providers: \[/, template: `providers: [\n    ${className},` },
  { type: 'modify', path: MODULE_FILE, pattern: /^/, template: `import { ${className} } from './${file}.js';\n` },
];
const format = ({ area, module }) => {
  execFileSync('pnpm', ['exec', 'prettier', '--write', join(MODULES, area, module), FEATURE_MODULES], {
    cwd: import.meta.dirname,
  });
  return 'formatted';
};
const inModule = (answers) => {
  [answers.area, answers.module] = answers.target.split('/');
  return answers;
};

export default function generators(plop) {
  plop.setGenerator('module', {
    description: 'An empty business module, registered in both processes',
    prompts: [ask('area', 'Area (catalog, sales, ...)'), ask('module', 'Module')],
    actions: () => [
      { type: 'addMany', destination: MODULE_DIR, base: 'templates/module', templateFiles: 'templates/module/*.hbs' },
      { type: 'modify', path: FEATURE_MODULES, pattern: /= \[/, template: '= [{{pascalCase module}}Module, ' },
      {
        type: 'modify',
        path: FEATURE_MODULES,
        pattern: /^/,
        template: "import { {{pascalCase module}}Module } from './modules/{{area}}/{{module}}/index.js';\n",
      },
      format,
    ],
  });

  for (const kind of ['command', 'query'])
    plop.setGenerator(kind, {
      description: `A ${kind} with its handler and test`,
      prompts: [askModule, ask('name', kind === 'command' ? 'Action (verb first)' : 'Question (verb first)')],
      actions: (answers) => {
        inModule(answers);
        const folder = kind === 'command' ? 'commands' : 'queries';
        return [
          {
            type: 'addMany',
            destination: MODULE_DIR,
            base: `templates/${kind}`,
            templateFiles: `templates/${kind}/**/*.hbs`,
          },
          ...register('{{pascalCase name}}Handler', `application/${folder}/{{name}}/{{name}}.handler`),
          format,
        ];
      },
    });

  plop.setGenerator('event-handler', {
    description: 'Runs an existing command when an event of another module arrives',
    prompts: [
      askModule,
      {
        type: 'input',
        name: 'eventName',
        message: 'Event (orders.OrderCancelled.v1)',
        validate: (value) => EVENT_NAME.test(value) || 'An event is <module>.<PastTense>.v<n>.',
      },
      ask('name', 'Command to run (verb first)'),
    ],
    actions: (answers) => {
      Object.assign(inModule(answers), EVENT_NAME.exec(answers.eventName).groups);
      return [
        {
          type: 'addMany',
          destination: MODULE_DIR,
          base: 'templates/event-handler',
          templateFiles: 'templates/event-handler/**/*.hbs',
        },
        ...register(
          '{{pascalCase name}}On{{event}}Handler',
          'application/event-handlers/{{name}}-on-{{kebabCase event}}.handler',
        ),
        format,
      ];
    },
  });
}
