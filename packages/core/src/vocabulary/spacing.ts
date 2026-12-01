// Spacing classes: `pad`, `margin` and `gap` (sintaxe.md 5.2, 5.3, 5.9; R17 to
// R21, R31, R33, R60). The IR always has explicit sides (R12): `pad-4` is four
// declarations, one per side, so the conflict rule can compare each one.
import type { Dimension, StyleMap } from '../ir/types.js';
import type { FreeValue } from '../parser/syntax-tree.js';
import type { DefaultTheme } from '../theme/default-theme.js';
import { defaultTheme } from '../theme/default-theme.js';
import type {
  ClassDefinition,
  ClassFamily,
  Declaration,
  FreeFormDefinition,
  Rejection,
  Specificity,
} from './types.js';

type StepKey = `${keyof DefaultTheme['spacing']}`;

/** One side or axis of a family, like `top` for `pad` or `x` for `gap`. */
interface Edge {
  readonly name: string;
  readonly style: (value: Dimension) => StyleMap;
  /** Only margin edges have it (R33). */
  readonly auto?: StyleMap;
}

/** `pad-x` writes the edges `left` and `right`, at level 2 (5.9). */
interface Form {
  /** Text between the family and the value; empty for `pad-4`. */
  readonly suffix: string;
  readonly specificity: Specificity;
  readonly edges: readonly string[];
}

interface SpacingKind {
  readonly prefix: 'pad' | 'margin' | 'gap';
  readonly edges: readonly Edge[];
  readonly forms: readonly Form[];
  /** Margin alone takes `auto` and a negative free value (R19, R33). */
  readonly isMargin: boolean;
}

// D58, D87, D107: four sides, two axes, one side.
const sideForms: readonly Form[] = [
  { suffix: '', specificity: 1, edges: ['top', 'right', 'bottom', 'left'] },
  { suffix: 'x', specificity: 2, edges: ['left', 'right'] },
  { suffix: 'y', specificity: 2, edges: ['top', 'bottom'] },
  { suffix: 'top', specificity: 3, edges: ['top'] },
  { suffix: 'bottom', specificity: 3, edges: ['bottom'] },
  { suffix: 'left', specificity: 3, edges: ['left'] },
  { suffix: 'right', specificity: 3, edges: ['right'] },
];

const paddingKind: SpacingKind = {
  prefix: 'pad',
  isMargin: false,
  forms: sideForms,
  edges: [
    { name: 'top', style: (v) => ({ paddingTop: v }) },
    { name: 'right', style: (v) => ({ paddingRight: v }) },
    { name: 'bottom', style: (v) => ({ paddingBottom: v }) },
    { name: 'left', style: (v) => ({ paddingLeft: v }) },
  ],
};

const marginKind: SpacingKind = {
  prefix: 'margin',
  isMargin: true,
  forms: sideForms,
  edges: [
    {
      name: 'top',
      style: (v) => ({ marginTop: v }),
      auto: { marginTop: 'auto' },
    },
    {
      name: 'right',
      style: (v) => ({ marginRight: v }),
      auto: { marginRight: 'auto' },
    },
    {
      name: 'bottom',
      style: (v) => ({ marginBottom: v }),
      auto: { marginBottom: 'auto' },
    },
    {
      name: 'left',
      style: (v) => ({ marginLeft: v }),
      auto: { marginLeft: 'auto' },
    },
  ],
};

// D125: `gap-x` is the space between columns, `gap-y` between rows.
const gapKind: SpacingKind = {
  prefix: 'gap',
  isMargin: false,
  forms: [
    { suffix: '', specificity: 1, edges: ['x', 'y'] },
    { suffix: 'x', specificity: 2, edges: ['x'] },
    { suffix: 'y', specificity: 2, edges: ['y'] },
  ],
  edges: [
    { name: 'x', style: (v) => ({ columnGap: v }) },
    { name: 'y', style: (v) => ({ rowGap: v }) },
  ],
};

const kinds: readonly SpacingKind[] = [paddingKind, marginKind, gapKind];

function edgesOf(kind: SpacingKind, form: Form): readonly Edge[] {
  return kind.edges.filter((edge) => form.edges.includes(edge.name));
}

function formName(kind: SpacingKind, form: Form): string {
  return form.suffix === '' ? kind.prefix : `${kind.prefix}-${form.suffix}`;
}

function sized(
  kind: SpacingKind,
  form: Form,
  value: Dimension,
): readonly Declaration[] {
  return edgesOf(kind, form).map((edge) => ({
    target: 'style',
    property: `${kind.prefix}.${edge.name}`,
    ir: edge.style(value),
  }));
}

function automatic(kind: SpacingKind, form: Form): readonly Declaration[] {
  return edgesOf(kind, form).flatMap((edge) =>
    edge.auto === undefined
      ? []
      : [
          {
            target: 'style' as const,
            property: `${kind.prefix}.${edge.name}`,
            ir: edge.auto,
          },
        ],
  );
}

function isStepKey(key: string): key is StepKey {
  return Object.hasOwn(defaultTheme.spacing, key);
}

const stepKeys = Object.keys(defaultTheme.spacing).filter(isStepKey);

function classesOf(kind: SpacingKind): readonly ClassDefinition[] {
  return kind.forms.flatMap((form) => {
    const base = formName(kind, form);
    const scale = stepKeys.map((step) => ({
      name: `${base}-${step}`,
      specificity: form.specificity,
      declare: (theme: DefaultTheme) => sized(kind, form, theme.spacing[step]),
    }));
    if (!kind.isMargin) return scale;
    return [
      ...scale,
      {
        name: `${base}-auto`,
        specificity: form.specificity,
        declare: () => automatic(kind, form),
      },
    ];
  });
}

// `accepts` already refused colors, so only a number or a percentage is left.
function freeDimension(value: FreeValue): Dimension | undefined {
  if (value.kind === 'color') return undefined;
  return value.percent ? { unit: 'percent', value: value.value } : value.value;
}

function freeFormsOf(kind: SpacingKind): readonly FreeFormDefinition[] {
  return kind.forms.map((form) => ({
    family: formName(kind, form),
    accepts: {
      number: true,
      percent: true,
      negative: kind.isMargin,
      color: false,
    },
    specificity: form.specificity,
    declare: (value) => {
      const size = freeDimension(value);
      return size === undefined ? [] : sized(kind, form, size);
    },
  }));
}

// The only way out of the scale for a valid integer is above it (R71).
const highestStep = Math.max(...stepKeys.map(Number));

// `pad-17` is out of the scale (AW103, tema.md R13, R71); `margin-top--8` is a
// negative margin written as a class (AW104, R20). Other names are not ours,
// including a badly written number like `pad-017` (R72).
function rejectOf(kind: SpacingKind): (name: string) => Rejection | undefined {
  const suffixes = kind.forms.map((form) => form.suffix).filter(Boolean);
  const pattern = new RegExp(
    `^(${kind.prefix}(?:-(?:${suffixes.join('|')}))?)-(-?\\d+)$`,
  );
  return (name) => {
    const [, family = '', amount = ''] = pattern.exec(name) ?? [];
    if (family === '') return undefined;
    if (amount.startsWith('-')) {
      return kind.isMargin
        ? { code: 'AW104', suggestion: `${family}=${amount}` }
        : undefined;
    }
    if (amount.length > 1 && amount.startsWith('0')) return undefined;
    if (isStepKey(amount)) return undefined;
    return {
      code: 'AW103',
      args: [amount, kind.prefix],
      suggestion: `${family}-${highestStep}`,
    };
  };
}

const rejections = kinds.map(rejectOf);

export const spacingFamily: ClassFamily = {
  classes: kinds.flatMap(classesOf),
  freeForms: kinds.flatMap(freeFormsOf),
  reject: (name) => {
    for (const reject of rejections) {
      const rejection = reject(name);
      if (rejection !== undefined) return rejection;
    }
    return undefined;
  },
};
