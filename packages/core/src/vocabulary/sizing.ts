// Size classes: `w`, `h` and `size` (sintaxe.md 5.4, R17, R61; D98, D125).
import type { Dimension, ScreenSize } from '../ir/types.js';
import type { FreeValue } from '../parser/syntax-tree.js';
import type { DefaultTheme } from '../theme/default-theme.js';
import { defaultTheme } from '../theme/default-theme.js';
import type {
  ClassDefinition,
  ClassFamily,
  Declaration,
  FreeFormDefinition,
  FreeValueAcceptance,
  Rejection,
} from './types.js';

type SizeKey = keyof DefaultTheme['size'];
type SizeValue = Dimension | ScreenSize;
type Axis = 'width' | 'height';

interface SizeClass {
  readonly prefix: string;
  readonly axes: readonly Axis[];
  /** `size` is the least specific; `w` and `h` override it (5.9, D58). */
  readonly specificity: 1 | 2;
}

const SIZE_CLASSES: readonly SizeClass[] = [
  { prefix: 'w', axes: ['width'], specificity: 2 },
  { prefix: 'h', axes: ['height'], specificity: 2 },
  { prefix: 'size', axes: ['width', 'height'], specificity: 1 },
];

// R19: no negative size.
const FREE_SIZE: FreeValueAcceptance = {
  number: true,
  percent: true,
  negative: false,
  color: false,
};

const NUMERIC_CLASS = new RegExp(
  `^(${SIZE_CLASSES.map(({ prefix }) => prefix).join('|')})-(0|[1-9]\\d*)$`,
);

function declareAxes(
  axes: readonly Axis[],
  value: SizeValue,
): readonly Declaration[] {
  return axes.map((axis) => ({
    target: 'style',
    property: axis,
    ir: { [axis]: value },
  }));
}

function toSizeValue(value: Extract<FreeValue, { kind: 'number' }>): SizeValue {
  return value.percent ? { unit: 'percent', value: value.value } : value.value;
}

function sizeClasses({ prefix, axes, specificity }: SizeClass) {
  return (Object.keys(defaultTheme.size) as SizeKey[]).map(
    (key): ClassDefinition => ({
      name: `${prefix}-${key}`,
      specificity,
      declare: (theme) => declareAxes(axes, theme.size[key]),
    }),
  );
}

function sizeFreeForm({
  prefix,
  axes,
  specificity,
}: SizeClass): FreeFormDefinition {
  return {
    family: prefix,
    accepts: FREE_SIZE,
    specificity,
    declare: (value) =>
      value.kind === 'number' ? declareAxes(axes, toSizeValue(value)) : [],
  };
}

// `w-17`: an integer without leading zero outside the scale (R71, R72). Every
// integer outside the scale is above it, so the closest step is the last one.
function rejectOutOfScale(
  name: string,
  theme: DefaultTheme,
): Rejection | undefined {
  const match = NUMERIC_CLASS.exec(name);
  if (match === null) return undefined;
  const [, family = '', number = ''] = match;
  if (number in theme.size) return undefined;
  const lastStep = Math.max(...Object.keys(theme.spacing).map(Number));
  return {
    code: 'AW103',
    args: [number, family],
    suggestion: `${family}-${lastStep}`,
  };
}

export const sizingFamily: ClassFamily = {
  classes: SIZE_CLASSES.flatMap(sizeClasses),
  freeForms: SIZE_CLASSES.map(sizeFreeForm),
  reject: rejectOutOfScale,
};
