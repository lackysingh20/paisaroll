/**
 * The engine's semver, stamped on every stored assessment and monthly plan with benchmark_version
 * (engine-spec §1.4; master plan §6 data model). Major: a changed output for the same input (0.x:
 * minor). Minor: new outputs. Patch: no output change. Kept equal to package.json by a test.
 */
export const ENGINE_VERSION = '0.2.0';
