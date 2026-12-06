import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { FlatCompat } = require('@eslint/eslintrc');
const compat = new FlatCompat({ baseDirectory: process.cwd() });

const eslintConfig = [
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  { ignores: ['.next/**', 'node_modules/**', '.vercel/**', 'next-env.d.ts'] },
];

export default eslintConfig;
