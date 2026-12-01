import type { ConditionAtom } from '../ir/types.js';
import type { DefaultTheme } from '../theme/default-theme.js';

/**
 * Variant names of phase 1 (sintaxe.md, 5.1, R8, D28), in the canonical order
 * of a condition (funcionamento-interno.md, R14). A bare name is `AW005`.
 */
export const variantNames = [
  'hover',
  'press',
  'focus',
  'disabled',
  'dark',
  'light',
  'ios',
  'android',
  'web',
  'native',
  'medium',
  'expanded',
] as const;

export type VariantName = (typeof variantNames)[number];

export function isVariantName(name: string): name is VariantName {
  return variantNames.some((variant) => variant === name);
}

/** The atom of a variant; `minWidth` comes from the theme (R18, D94). */
export function variantAtom(
  name: VariantName,
  theme: DefaultTheme,
): ConditionAtom {
  switch (name) {
    case 'hover':
    case 'press':
    case 'focus':
    case 'disabled':
      return { kind: 'state', state: name };
    case 'dark':
    case 'light':
      return { kind: 'scheme', scheme: name };
    case 'ios':
    case 'android':
    case 'web':
    case 'native':
      return { kind: 'platform', platform: name };
    case 'medium':
    case 'expanded':
      return {
        kind: 'screen',
        from: name,
        minWidth: theme.breakpoints[name],
      };
  }
}

/** The variant a condition atom came from. */
export function atomVariantName(atom: ConditionAtom): VariantName {
  switch (atom.kind) {
    case 'state':
      return atom.state;
    case 'scheme':
      return atom.scheme;
    case 'platform':
      return atom.platform;
    case 'screen':
      return atom.from;
  }
}
