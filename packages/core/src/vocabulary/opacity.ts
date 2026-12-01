import { defaultTheme } from '../theme/default-theme.js';
import type { ClassFamily } from './types.js';

// Opacity of the element (sintaxe.md 5.8, R32, D98). One level only (5.9) and
// no free value: `opacity=V` is not in the spec.

type OpacityLevel = keyof typeof defaultTheme.opacity;

// The names of the scale; the values are read from the theme in use.
const levels = Object.keys(defaultTheme.opacity).map(Number) as OpacityLevel[];

const outOfScalePattern = /^opacity-([1-9]\d*)$/; // R72 (D194): no leading zero

export const opacityFamily: ClassFamily = {
  classes: levels.map((level) => ({
    name: `opacity-${level}`,
    specificity: 1,
    declare: (theme) => [
      {
        target: 'style',
        property: 'opacity',
        ir: { opacity: theme.opacity[level] },
      },
    ],
  })),
  freeForms: [],
  // Only the levels of the scale reach here, so `opacity-30` is out of it.
  reject: (name) => {
    const [, level] = outOfScalePattern.exec(name) ?? [];
    if (level === undefined) return undefined;
    return { code: 'AW103', args: [level, 'opacity'] };
  },
};
