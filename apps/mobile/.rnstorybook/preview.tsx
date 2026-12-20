import { BothThemes, InTheme } from '@paisaroll/ui/stories/themes';
import type { Preview } from '@storybook/react-native';
import { ScrollView } from 'react-native';

/**
 * Every story in light and dark, one above the other (components.md rule 2); a story pinned to
 * one theme (`parameters.scheme`: the sheets and the hero screens) shows that theme only.
 */
const preview: Preview = {
  decorators: [
    (Story, { parameters }) =>
      parameters.scheme ? (
        <InTheme scheme={parameters.scheme}>
          <Story />
        </InTheme>
      ) : (
        <ScrollView>
          <BothThemes>{() => <Story />}</BothThemes>
        </ScrollView>
      ),
  ],
};

export default preview;
