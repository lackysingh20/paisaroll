import { ArtImage } from '../src';
import type { Story, StoryMeta } from './csf';

export default { title: 'Components/ArtImage', component: ArtImage } satisfies StoryMeta;

const square = (fill: string) => ({
  uri: `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 2"><path fill="${fill}" d="M0 0h3v2H0z"/></svg>`,
  )}`,
});

/** A plain shape for each theme: the app's own art is in apps/mobile/assets/art. */
export const LightAndDark: Story = {
  render: () => (
    <ArtImage
      source={{ light: square('rebeccapurple'), dark: square('plum') }}
      aspectRatio={1.5}
      width={150}
    />
  ),
};
