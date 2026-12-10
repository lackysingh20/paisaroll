/**
 * Engine values the api needs before WS1 provides them. Delete each one when the engine exports it.
 *
 * ENGINE_VERSION: engine-spec.md §1.4 says the package exports a semver `ENGINE_VERSION`; it doesn't
 * yet. Until then the package.json version is stamped on every assessment (requested from WS1).
 */
export const ENGINE_VERSION = '0.1.0';
