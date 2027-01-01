import { serverConfig } from '@mu/eslint-config/server';
import { defineConfig } from 'eslint/config';

export default defineConfig(serverConfig(import.meta.dirname), {
  files: ['src/*.ts', 'src/platform/**/*.ts', 'test/**/*.ts'],
  // Nest and nestjs-cls declare plain option objects as classes.
  rules: { '@typescript-eslint/no-unsafe-class-instance-assignment': 'off' },
});
