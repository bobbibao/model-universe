import { baseConfig } from '@mu/eslint-config';

export default [{ ignores: ['.artifacts/**'] }, ...baseConfig(import.meta.dirname)];
