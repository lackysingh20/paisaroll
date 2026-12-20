import { createRef } from 'react';
import { screen } from '@testing-library/react-native';

import { Heading, type HeadingRef } from '../src';
import { renderThemed } from './utils';

describe('Heading', () => {
  it('is a header named by its text, or by its own label', async () => {
    await renderThemed(<Heading text="Your salary" />);
    expect(screen.getByRole('header', { name: 'Your salary' })).toBeOnTheScreen();
    await renderThemed(
      <Heading text="Your salary" accessibilityLabel="Step 1 of 5. Your salary" />,
    );
    expect(screen.getByRole('header', { name: 'Step 1 of 5. Your salary' })).toBeOnTheScreen();
  });

  it('takes a ref, so focus can be moved to it', async () => {
    const ref = createRef<HeadingRef>();
    await renderThemed(<Heading text="Hello" ref={ref} />);
    expect(ref.current).not.toBeNull();
  });
});
