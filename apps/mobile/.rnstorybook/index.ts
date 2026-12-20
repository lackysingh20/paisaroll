// Keep this import first: it sets up polyfills that must run before any other Storybook package loads.
import { view } from './storybook.requires';
import { LiteUI } from '@storybook/react-native-ui-lite';

/** Storybook's on-device UI, lite (ADR 0310). Nothing is persisted: no storage on this phone. */
const StorybookUIRoot = view.getStorybookUI({
  CustomUIComponent: LiteUI,
  shouldPersistSelection: false,
});

export default StorybookUIRoot;
