const { execFileSync } = require('node:child_process');

// Shown in the app to tell builds apart. "-dirty" means that the build had uncommitted changes.
function readCommit() {
  try {
    return execFileSync('git', ['describe', '--always', '--dirty', '--exclude=*'], { cwd: __dirname, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return undefined;
  }
}

module.exports = ({ config: appConfig }) => {
  const config = { ...appConfig, extra: { ...appConfig.extra, commit: readCommit() } };
  const mapsKey = process.env.GOOGLE_MAPS_ANDROID_KEY;
  if (!mapsKey) {
    return config;
  }
  return {
    ...config,
    android: {
      ...config.android,
      config: { ...config.android?.config, googleMaps: { apiKey: mapsKey } },
    },
    extra: { ...config.extra, googleMapsConfigured: true },
  };
};
