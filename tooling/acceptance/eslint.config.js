import { baseConfig } from '@mu/eslint-config';

export default [{ ignores: ['reports/**'] }, ...baseConfig(import.meta.dirname)];
