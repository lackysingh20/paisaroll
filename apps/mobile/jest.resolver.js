const reanimated = require('react-native-reanimated/jest/resolver');

/**
 * Reanimated's own Jest resolver, which picks its JavaScript build and that of its worklets. It looks
 * for "react-native-worklets" anywhere in a file's folder, and pnpm puts that name in the folder of
 * every package that has it as a peer, so the resolver only sees the part after `node_modules/`.
 *
 * @type {import('jest-resolve').SyncResolver}
 */
module.exports = (request, options) =>
  reanimated(request, {
    ...options,
    basedir: options.basedir.replace(/^.*\/node_modules\//, ''),
    defaultResolver: (r, o) => options.defaultResolver(r, { ...o, basedir: options.basedir }),
  });
