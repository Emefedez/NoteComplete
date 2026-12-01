const { version } = require('../desktop/package.json');
const versionCode = (version) => {
  const [major, minor, patch] = String(version).split('.').map((n) => Number.parseInt(n, 10));
  if (![major, minor, patch].every((n) => Number.isInteger(n) && n >= 0 && n < 100)) throw Error(`Version ${version} must be major.minor.patch, each below 100`);
  return major * 10000 + minor * 100 + patch;
};
module.exports = ({ config }) => ({
  ...config,
  version,
  android: { ...config.android, versionCode: versionCode(version) },
  plugins: [...(config.plugins || []), './plugins/with-reader.cjs'],
});
module.exports.versionCode = versionCode;
