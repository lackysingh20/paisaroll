import { colors, radii, type ColorScheme, type ThemeColors } from '@paisaroll/design-tokens';

/**
 * Design tokens as CSS custom properties: `--c-ink`, `--c-surface-cool`, `--r-md`. Set through the
 * CSSOM, which the console's Content-Security-Policy (`default-src 'self'`, no inline styles) allows.
 */
export function themeVariables(scheme: ColorScheme): Record<string, string> {
  const palette: ThemeColors = colors[scheme];
  const vars: Record<string, string> = {};
  for (const [name, value] of Object.entries(palette)) {
    vars[`--c-${name.replace(/\./g, '-')}`] = value;
  }
  for (const [name, value] of Object.entries(radii)) vars[`--r-${name}`] = `${value}px`;
  return vars;
}

/** Follows the system light or dark setting, live. Returns a function that stops following. */
export function applyTheme(root: HTMLElement = document.documentElement): () => void {
  const query = window.matchMedia('(prefers-color-scheme: dark)');
  const apply = () => {
    const scheme: ColorScheme = query.matches ? 'dark' : 'light';
    for (const [name, value] of Object.entries(themeVariables(scheme))) {
      root.style.setProperty(name, value);
    }
    root.dataset.scheme = scheme;
  };
  apply();
  query.addEventListener('change', apply);
  return () => query.removeEventListener('change', apply);
}
