// Shape of the vocabulary registry: the single source of what each class does
// (funcionamento-interno.md R43, D83, D90). A family file only fills these in.
import type { DiagnosticInput } from '../diagnostics/diagnostics.js';
import type { PropsMap, StyleMap } from '../ir/types.js';
import type { FreeValue } from '../parser/syntax-tree.js';
import type { DefaultTheme } from '../theme/default-theme.js';

/** Conflict level among classes that define the same property (5.9, D58). */
export type Specificity = 1 | 2 | 3;

/**
 * One abstract property (sintaxe.md, 5.10) and the IR it produces. `target`
 * says whether it goes to `style` or to `props` (R27). The conflict rule
 * compares `property`; `ir` is what remains in the layer.
 */
export type Declaration =
  | {
      readonly target: 'style';
      readonly property: string;
      readonly ir: StyleMap;
    }
  | {
      readonly target: 'props';
      readonly property: string;
      readonly ir: PropsMap;
    };

/** A diagnostic of the class itself, still without the position of the token. */
export type Rejection = Omit<DiagnosticInput, 'position'>;

/** A class written by name, like `pad-x-4` or `row`. */
export interface ClassDefinition {
  readonly name: string;
  readonly specificity: Specificity;
  readonly declare: (theme: DefaultTheme) => readonly Declaration[];
}

/** Which free values a family takes (R19, R21). */
export interface FreeValueAcceptance {
  readonly number: boolean;
  readonly percent: boolean;
  readonly negative: boolean;
  readonly color: boolean;
}

/** A family that takes `=`, like `pad-x=10`; `family` is the text before `=`. */
export interface FreeFormDefinition {
  readonly family: string;
  readonly accepts: FreeValueAcceptance;
  readonly specificity: Specificity;
  readonly declare: (
    value: FreeValue,
    theme: DefaultTheme,
  ) => readonly Declaration[];
  /** Extra checks of the family, after `accepts` (e.g. opacity scale). */
  readonly reject?: (
    value: FreeValue,
    theme: DefaultTheme,
  ) => Rejection | undefined;
}

/**
 * Classes whose last part is a number: an open one (`lines-3`) that cannot be
 * listed one by one, or a closed scale kept out of the class table for speed
 * (the opacity of colors, `bg-primary-50`). `family` is the text before the
 * number (`lines`) or the prefix (`bg`).
 */
export interface ClassPattern {
  readonly family: string;
  readonly match: (name: string) => ClassDefinition | undefined;
  /** Valid class names `name` may have meant (`line-2` -> `lines-2`). */
  readonly candidates: (name: string) => readonly string[];
}

export interface ClassFamily {
  readonly classes: readonly ClassDefinition[];
  readonly patterns?: readonly ClassPattern[];
  readonly freeForms: readonly FreeFormDefinition[];
  /** Names the family recognizes but refuses (`pad-17`, `bg-banana`...). */
  readonly reject?: (
    name: string,
    theme: DefaultTheme,
  ) => Rejection | undefined;
}
