// The root config, plus the vendored paisaroll.com scripts, which must stay byte-identical.
import root from '../../eslint.config.mjs';

export default [...root, { ignores: ['test/parity/site/**'] }];
