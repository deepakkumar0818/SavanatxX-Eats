import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';

export default defineConfig([
  ...nextVitals,
  globalIgnores(['.next/**', 'out/**', 'build/**']),
  {
    rules: {
      // Dish photos are resized by Cloudinary (see utils/image.js), so plain <img> is intended
      '@next/next/no-img-element': 'off',
      'react/no-unescaped-entities': 'off',
      // Pages load their data when they open
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
]);
