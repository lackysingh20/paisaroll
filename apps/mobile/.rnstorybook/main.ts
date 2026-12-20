import type { StorybookConfig } from '@storybook/react-native';

/** The UI kit's stories: every component, and the six hero screens (ADR 0310, gate G1). */
const main: StorybookConfig = {
  stories: ['../../../packages/ui/stories/**/*.stories.?(ts|tsx)'],
};

export default main;
