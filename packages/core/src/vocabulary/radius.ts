import type { StyleMap } from '../ir/types.js';
import { defaultTheme } from '../theme/default-theme.js';
import type {
  ClassDefinition,
  ClassFamily,
  Declaration,
  FreeFormDefinition,
  Specificity,
} from './types.js';

// Corner radius (sintaxe.md 5.8, R63, D44, D124). The scale is the theme's.

type Corner = 'top-left' | 'top-right' | 'bottom-right' | 'bottom-left';

// The IR keeps one radius per corner, never a single `borderRadius` (R12).
const cornerProperties = {
  'top-left': 'borderTopLeftRadius',
  'top-right': 'borderTopRightRadius',
  'bottom-right': 'borderBottomRightRadius',
  'bottom-left': 'borderBottomLeftRadius',
} as const satisfies Record<Corner, keyof StyleMap>;

interface Region {
  /** The class family: `round`, `round-top`, `round-top-left`... */
  readonly family: string;
  readonly corners: readonly Corner[];
  readonly specificity: Specificity;
}

const allCorners: readonly Corner[] = [
  'top-left',
  'top-right',
  'bottom-right',
  'bottom-left',
];

// 5.9: `round` < `round-<side>` < `round-<corner>`.
const regions: readonly Region[] = [
  { family: 'round', corners: allCorners, specificity: 1 },
  { family: 'round-top', corners: ['top-left', 'top-right'], specificity: 2 },
  {
    family: 'round-bottom',
    corners: ['bottom-left', 'bottom-right'],
    specificity: 2,
  },
  {
    family: 'round-left',
    corners: ['top-left', 'bottom-left'],
    specificity: 2,
  },
  {
    family: 'round-right',
    corners: ['top-right', 'bottom-right'],
    specificity: 2,
  },
  { family: 'round-top-left', corners: ['top-left'], specificity: 3 },
  { family: 'round-top-right', corners: ['top-right'], specificity: 3 },
  { family: 'round-bottom-left', corners: ['bottom-left'], specificity: 3 },
  { family: 'round-bottom-right', corners: ['bottom-right'], specificity: 3 },
];

type RadiusSize = keyof typeof defaultTheme.radius;

// The names of the scale; the values are read from the theme in use.
const radiusSizes = Object.keys(defaultTheme.radius) as RadiusSize[];

function declareRadius(
  corners: readonly Corner[],
  radius: number,
): readonly Declaration[] {
  return corners.map((corner) => ({
    target: 'style',
    property: `round.${corner}`,
    ir: { [cornerProperties[corner]]: radius },
  }));
}

function radiusClasses({
  family,
  corners,
  specificity,
}: Region): readonly ClassDefinition[] {
  return radiusSizes.map((size) => ({
    name: `${family}-${size}`,
    specificity,
    declare: (theme) => declareRadius(corners, theme.radius[size]),
  }));
}

// `round=V` and its forms by side and by corner (R21).
function radiusFreeForm({
  family,
  corners,
  specificity,
}: Region): FreeFormDefinition {
  return {
    family,
    accepts: { number: true, percent: false, negative: false, color: false },
    specificity,
    declare: (value) =>
      value.kind === 'number' ? declareRadius(corners, value.value) : [],
  };
}

// R72 (D194): a well-written integer or the `Nxl` format (like R73 for `type`);
// anything else is a misspelled name (`AW101`).
const outOfScalePattern =
  /^(round(?:-(?:top|bottom)(?:-left|-right)?|-left|-right)?)-((?:0|[1-9]\d*)(?:xl)?)$/;

export const radiusFamily: ClassFamily = {
  classes: regions.flatMap(radiusClasses),
  freeForms: regions.map(radiusFreeForm),
  // `round-2xl`: a size from another scale, not a misspelled name.
  reject: (name) => {
    const [, family, size] = outOfScalePattern.exec(name) ?? [];
    if (family === undefined || size === undefined) return undefined;
    return { code: 'AW103', args: [size, family] };
  },
};
