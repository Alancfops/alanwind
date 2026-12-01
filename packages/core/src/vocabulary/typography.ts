// Text classes (sintaxe.md 5.7). Every class has the same specificity: the
// family has no levels (5.9, D58).
import type { StyleMap } from '../ir/types.js';
import { defaultTheme } from '../theme/default-theme.js';
import type {
  ClassDefinition,
  ClassFamily,
  Declaration,
  FreeFormDefinition,
  Rejection,
} from './types.js';

const SPECIFICITY = 1;

const TYPE_PREFIX = 'type-';
const LINES_PREFIX = 'lines-';
const EXTRA_LARGE_SIZE = /^[1-9]\d*xl$/;
const POSITIVE_INTEGER = /^[1-9]\d*$/;
const TRAILING_INTEGER = /[1-9]\d*$/;

function styleClass(
  name: string,
  property: string,
  ir: StyleMap,
): ClassDefinition {
  const declarations: readonly Declaration[] = [
    { target: 'style', property, ir },
  ];
  return { name, specificity: SPECIFICITY, declare: () => declarations };
}

const typeClasses = Object.entries(defaultTheme.fontSize).map(([size, px]) =>
  styleClass(`${TYPE_PREFIX}${size}`, 'type', { fontSize: px }),
);

const weightClasses = Object.entries(defaultTheme.fontWeight).map(
  ([weight, value]) =>
    styleClass(`weight-${weight}`, 'weight', { fontWeight: value }),
);

// D98, R33: the ratio is not multiplied by `type-*` here; the emitter does it.
const leadingClasses = Object.entries(defaultTheme.lineHeight).map(
  ([leading, value]) =>
    styleClass(`leading-${leading}`, 'leading', {
      lineHeight: { unit: 'ratio', value },
    }),
);

const otherClasses = [
  styleClass('align-left', 'align', { textAlign: 'left' }),
  styleClass('align-center', 'align', { textAlign: 'center' }),
  styleClass('align-right', 'align', { textAlign: 'right' }),
  styleClass('font-sans', 'font', { fontFamily: 'sans' }),
  styleClass('font-serif', 'font', { fontFamily: 'serif' }),
  styleClass('font-mono', 'font', { fontFamily: 'mono' }),
  styleClass('italic', 'italic', { fontStyle: 'italic' }),
  styleClass('underline', 'underline', { textDecorationLine: 'underline' }),
  // `upper` and `lower` fight over the same property, `case` (5.9).
  styleClass('upper', 'case', { textTransform: 'uppercase' }),
  styleClass('lower', 'case', { textTransform: 'lowercase' }),
];

// R27: `lines-N` is a prop of the component, not style.
function linesClass(name: string, count: number): ClassDefinition {
  const declarations: readonly Declaration[] = [
    {
      target: 'props',
      property: 'lines',
      ir: { numberOfLines: count },
    },
  ];
  return { name, specificity: SPECIFICITY, declare: () => declarations };
}

const NUMBER_ONLY = {
  number: true,
  percent: false,
  negative: false,
  color: false,
} as const;

const freeForms: readonly FreeFormDefinition[] = [
  {
    family: 'type',
    accepts: NUMBER_ONLY,
    specificity: SPECIFICITY,
    declare: (value) =>
      value.kind === 'number'
        ? [{ target: 'style', property: 'type', ir: { fontSize: value.value } }]
        : [],
  },
  {
    family: 'leading',
    accepts: NUMBER_ONLY,
    specificity: SPECIFICITY,
    declare: (value) =>
      value.kind === 'number'
        ? [
            {
              target: 'style',
              property: 'leading',
              ir: { lineHeight: { unit: 'ratio', value: value.value } },
            },
          ]
        : [],
  },
];

// D127: a size outside the scale (`type-4xl`) and `lines-0` (D144) are `AW103`.
// Only called for names that matched no class.
function rejectOutOfScale(name: string): Rejection | undefined {
  // D196, R73: only the `Nxl` shape is out of the scale; `type-lgg` is `AW101`.
  const size = name.slice(TYPE_PREFIX.length);
  if (name.startsWith(TYPE_PREFIX) && EXTRA_LARGE_SIZE.test(size)) {
    return { code: 'AW103', args: [size, 'type'] };
  }
  // D194, R72: only `0` is an integer out of the scale; `lines-01` is `AW101`.
  if (name === `${LINES_PREFIX}0`) {
    return { code: 'AW103', args: ['0', 'lines'] };
  }
  return undefined;
}

function matchLines(name: string): ClassDefinition | undefined {
  if (!name.startsWith(LINES_PREFIX)) return undefined;
  const count = name.slice(LINES_PREFIX.length);
  return POSITIVE_INTEGER.test(count)
    ? linesClass(name, Number(count))
    : undefined;
}

// `line-2` and `lines2` may have meant `lines-2` (R51).
function linesCandidates(name: string): readonly string[] {
  const count = TRAILING_INTEGER.exec(name)?.[0];
  return count === undefined ? [] : [`${LINES_PREFIX}${count}`];
}

export const typographyFamily: ClassFamily = {
  classes: [
    ...typeClasses,
    ...weightClasses,
    ...leadingClasses,
    ...otherClasses,
  ],
  patterns: [
    { family: 'lines', match: matchLines, candidates: linesCandidates },
  ],
  freeForms,
  reject: rejectOutOfScale,
};
