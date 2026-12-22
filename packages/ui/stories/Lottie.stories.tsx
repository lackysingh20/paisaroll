import { Lottie, type LottieSource } from '../src';
import type { Story, StoryMeta } from './csf';

export default { title: 'Components/Lottie', component: Lottie } satisfies StoryMeta;

const still = <T,>(k: T) => ({ a: 0, k });

/** A dot that grows once, drawn here: the app's own files are in apps/mobile/assets/art/lottie. */
const dot: LottieSource = {
  v: '5.5.9',
  fr: 30,
  ip: 0,
  op: 30,
  w: 100,
  h: 100,
  assets: [],
  layers: [
    {
      ind: 1,
      ty: 4,
      nm: 'dot',
      sr: 1,
      ip: 0,
      op: 60,
      st: 0,
      ks: {
        o: still(100),
        r: still(0),
        p: still([50, 50, 0]),
        a: still([0, 0, 0]),
        s: {
          a: 1,
          k: [
            { t: 0, s: [20, 20, 100], i: { x: [0.5], y: [1] }, o: { x: [0.5], y: [0] } },
            { t: 29, s: [100, 100, 100] },
          ],
        },
      },
      shapes: [
        { ty: 'el', nm: 'dot', p: still([0, 0]), s: still([80, 80]) },
        { ty: 'fl', nm: 'fill', c: still([0.36, 0.27, 0.88, 1]), o: still(100), r: 1 },
      ],
    },
  ],
};

export const Once: Story = { render: () => <Lottie source={dot} size={96} /> };
export const Paused: Story = { render: () => <Lottie source={dot} size={96} paused /> };
