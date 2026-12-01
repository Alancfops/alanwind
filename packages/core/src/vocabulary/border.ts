import type { StyleMap } from '../ir/types.js';
import type {
  ClassDefinition,
  ClassFamily,
  Declaration,
  FreeFormDefinition,
  Specificity,
} from './types.js';

// Border width (sintaxe.md 5.6, R62, D123, D139). Color is the color family.

/** Width of a bare `border`, `border-x`, `border-top`... (R62). */
const DEFAULT_WIDTH = 1;
/** The widths that exist as classes; any other goes by free value (R62). */
const CLASS_WIDTHS = [0, 2, 4] as const;

type Side = 'top' | 'right' | 'bottom' | 'left';

// The IR keeps one width per side, never an axis or a shortcut (R12).
const sideProperties = {
  top: 'borderTopWidth',
  right: 'borderRightWidth',
  bottom: 'borderBottomWidth',
  left: 'borderLeftWidth',
} as const satisfies Record<Side, keyof StyleMap>;

interface Region {
  /** The class family: `border`, `border-x`, `border-top`... */
  readonly family: string;
  readonly sides: readonly Side[];
  readonly specificity: Specificity;
}

// 5.9: `border` < `border-x`/`border-y` < `border-<side>`.
const regions: readonly Region[] = [
  {
    family: 'border',
    sides: ['top', 'right', 'bottom', 'left'],
    specificity: 1,
  },
  { family: 'border-x', sides: ['left', 'right'], specificity: 2 },
  { family: 'border-y', sides: ['top', 'bottom'], specificity: 2 },
  { family: 'border-top', sides: ['top'], specificity: 3 },
  { family: 'border-bottom', sides: ['bottom'], specificity: 3 },
  { family: 'border-left', sides: ['left'], specificity: 3 },
  { family: 'border-right', sides: ['right'], specificity: 3 },
];

function declareWidth(
  sides: readonly Side[],
  width: number,
): readonly Declaration[] {
  return sides.map((side) => ({
    target: 'style',
    property: `border.width.${side}`,
    ir: { [sideProperties[side]]: width },
  }));
}

function widthClasses({
  family,
  sides,
  specificity,
}: Region): readonly ClassDefinition[] {
  return [
    {
      name: family,
      specificity,
      declare: () => declareWidth(sides, DEFAULT_WIDTH),
    },
    ...CLASS_WIDTHS.map((width) => ({
      name: `${family}-${width}`,
      specificity,
      declare: () => declareWidth(sides, width),
    })),
  ];
}

function widthFreeForm({
  family,
  sides,
  specificity,
}: Region): FreeFormDefinition {
  return {
    family,
    accepts: { number: true, percent: false, negative: false, color: false },
    specificity,
    declare: (value) =>
      value.kind === 'number' ? declareWidth(sides, value.value) : [],
  };
}

// R72 (D194): an integer without leading zero, or it is a misspelled name.
const outOfScalePattern =
  /^(border(?:-(?:x|y|top|bottom|left|right))?)-([1-9]\d*)$/;

export const borderFamily: ClassFamily = {
  classes: regions.flatMap(widthClasses),
  freeForms: regions.map(widthFreeForm),
  // Only the widths of the scale reach here, so `border-3` is out of it and
  // the way out is the free value (R62, D139).
  reject: (name) => {
    const [, family, number] = outOfScalePattern.exec(name) ?? [];
    if (family === undefined || number === undefined) return undefined;
    return {
      code: 'AW103',
      args: [number, family],
      suggestion: `${family}=${number}`,
    };
  },
};
