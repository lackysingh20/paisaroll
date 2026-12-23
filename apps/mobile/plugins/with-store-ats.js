/**
 * Store builds only (`EXPO_PUBLIC_APP_ENV=prod` at prebuild; conflict-log 107, M8): removes
 * `NSAllowsLocalNetworking`, which Expo's template sets, so iOS allows no plain HTTP at all. Other
 * builds keep it: Metro and the nightly's local api are reached over HTTP.
 */
const { withInfoPlist } = require('expo/config-plugins');

function dropLocalNetworking(plist) {
  delete plist.NSAppTransportSecurity?.NSAllowsLocalNetworking;
  return plist;
}

module.exports = function withStoreAts(config) {
  if (process.env.EXPO_PUBLIC_APP_ENV !== 'prod') return config;
  return withInfoPlist(config, (mod) => {
    mod.modResults = dropLocalNetworking(mod.modResults);
    return mod;
  });
};
module.exports.dropLocalNetworking = dropLocalNetworking;
