import type { StorybookConfig } from '@storybook/react-native';

/** The UI kit's stories (every component, the six hero screens; ADR 0310, gate G1), and the bridge's. */
const main: StorybookConfig = {
  stories: [
    '../../../packages/ui/stories/**/*.stories.?(ts|tsx)',
    '../src/features/bridge/**/*.stories.?(ts|tsx)',
  ],
};

export default main;
