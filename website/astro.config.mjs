import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'static',
  publicDir: './.generated/public',
  trailingSlash: 'always',
  build: {
    format: 'directory',
    inlineStylesheets: 'always',
  },
});
