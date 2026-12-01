import type { DefaultTheme } from '../theme/default-theme.js';
import { borderFamily } from './border.js';
import { colorFamily } from './color.js';
import { layoutFamily } from './layout.js';
import { opacityFamily } from './opacity.js';
import { radiusFamily } from './radius.js';
import { shadowFamily } from './shadow.js';
import { sizingFamily } from './sizing.js';
import { spacingFamily } from './spacing.js';
import type {
  ClassDefinition,
  ClassFamily,
  ClassPattern,
  FreeFormDefinition,
  FreeValueAcceptance,
  Rejection,
} from './types.js';
import { typographyFamily } from './typography.js';

export interface Vocabulary {
  /**
   * Class names that `name` may have meant (R51): every listed class, plus
   * the one each pattern builds from `name`.
   */
  suggestionCandidates: (name: string) => readonly string[];
  /** Every text accepted before `=`, as candidates for suggestions. */
  readonly freeFamilies: readonly string[];
  findClass: (name: string) => ClassDefinition | undefined;
  /**
   * The free forms of a family, one per kind of value it takes (R21); empty
   * when the family takes no `=`.
   */
  findFreeForms: (family: string) => readonly FreeFormDefinition[];
  /** Whether `text` is a class name or the start of one, cut at a hyphen. */
  isFamily: (text: string) => boolean;
  rejectClass: (name: string, theme: DefaultTheme) => Rejection | undefined;
}

/**
 * Joins the families into one registry. Throws when a class name repeats
 * (D18) or when two forms of one family take the same kind of value.
 */
export function createVocabulary(families: readonly ClassFamily[]): Vocabulary {
  const classes = new Map<string, ClassDefinition>();
  const freeForms = new Map<string, FreeFormDefinition[]>();
  const patterns: ClassPattern[] = [];
  const prefixes = new Set<string>();
  for (const family of families) {
    for (const pattern of family.patterns ?? []) {
      patterns.push(pattern);
      prefixes.add(pattern.family);
    }
    for (const definition of family.classes) {
      if (classes.has(definition.name)) {
        throw new Error(`Class ${definition.name} is defined twice.`);
      }
      classes.set(definition.name, definition);
      addPrefixes(prefixes, definition.name);
    }
    for (const form of family.freeForms) addFreeForm(freeForms, form);
  }
  return {
    suggestionCandidates: (name) => [
      ...classes.keys(),
      ...patterns.flatMap((pattern) => pattern.candidates(name)),
    ],
    freeFamilies: [...freeForms.keys()],
    findClass: (name) => classes.get(name) ?? findByPattern(patterns, name),
    findFreeForms: (family) => freeForms.get(family) ?? [],
    isFamily: (text) => prefixes.has(text),
    rejectClass: (name, theme) => {
      for (const family of families) {
        const rejection = family.reject?.(name, theme);
        if (rejection !== undefined) return rejection;
      }
      return undefined;
    },
  };
}

function addFreeForm(
  freeForms: Map<string, FreeFormDefinition[]>,
  form: FreeFormDefinition,
): void {
  const forms = freeForms.get(form.family) ?? [];
  if (forms.some((other) => sharesKind(other.accepts, form.accepts))) {
    throw new Error(`Free form ${form.family}= is defined twice.`);
  }
  freeForms.set(form.family, [...forms, form]);
}

function sharesKind(a: FreeValueAcceptance, b: FreeValueAcceptance): boolean {
  return (
    (a.number && b.number) || (a.percent && b.percent) || (a.color && b.color)
  );
}

function findByPattern(
  patterns: readonly ClassPattern[],
  name: string,
): ClassDefinition | undefined {
  for (const pattern of patterns) {
    const definition = pattern.match(name);
    if (definition !== undefined) return definition;
  }
  return undefined;
}

// `pad-x-4` adds `pad`, `pad-x` and `pad-x-4`.
function addPrefixes(prefixes: Set<string>, name: string): void {
  let end = name.indexOf('-');
  while (end !== -1) {
    prefixes.add(name.slice(0, end));
    end = name.indexOf('-', end + 1);
  }
  prefixes.add(name);
}

/** Each family has its own file; a new one is added to this list only. */
export const vocabulary: Vocabulary = createVocabulary([
  layoutFamily,
  spacingFamily,
  sizingFamily,
  colorFamily,
  typographyFamily,
  borderFamily,
  radiusFamily,
  opacityFamily,
  shadowFamily,
]);
