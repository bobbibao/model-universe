import { baseConfig } from '@mu/eslint-config';
import { defineConfig } from 'eslint/config';

export default defineConfig({ ignores: ['src/shop-api.ts'] }, baseConfig(import.meta.dirname));
