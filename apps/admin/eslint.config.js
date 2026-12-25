import { baseConfig, frontEndFolders } from '@mu/eslint-config';
import { defineConfig } from 'eslint/config';

export default defineConfig(baseConfig(import.meta.dirname), frontEndFolders);
