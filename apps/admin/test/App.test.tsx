import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../src/App';

describe('App', () => {
  it('renders the console heading and the audit notice', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'PaisaRoll admin' })).toBeDefined();
    expect(screen.getByText(/recorded in the audit log/)).toBeDefined();
  });
});
