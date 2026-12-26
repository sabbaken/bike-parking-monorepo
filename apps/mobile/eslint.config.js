const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  // eslint-plugin-react can't detect the version with ESLint 10.
  { settings: { react: { version: require('react').version } } },
  { ignores: ['android/**', 'ios/**', 'dist/**'] },
]);
