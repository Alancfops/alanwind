import {
  createDiagnostic,
  suggestClosest,
} from '../diagnostics/diagnostics.js';
import type { Condition, Diagnostic, Position } from '../ir/types.js';
import type { SyntaxItem, VariantNode } from '../parser/syntax-tree.js';
import type { DefaultTheme } from '../theme/default-theme.js';
import {
  classifyFreeValue,
  describeInvalidValue,
  type FreeValue,
  suggestFreeValue,
} from '../vocabulary/free-value.js';
import type { Vocabulary } from '../vocabulary/index.js';
import type {
  Declaration,
  FreeValueAcceptance,
  Specificity,
} from '../vocabulary/types.js';
import {
  isVariantName,
  variantAtom,
  variantNames,
} from '../vocabulary/variants.js';
import { addAtom, isContradiction } from './conditions.js';

/** A class or free token that the vocabulary understood. */
export interface ResolvedClass {
  /** Canonical condition of the variants around the item (R13, R14). */
  readonly when: Condition;
  /**
   * Where the innermost variant around the item starts: each occurrence of a
   * variant is its own layer (R15). `undefined` outside any variant.
   */
  readonly occurrence?: number;
  readonly position: Position;
  readonly specificity: Specificity;
  readonly declarations: readonly Declaration[];
}

// What the vocabulary knows of an item; the variants around it add the scope.
type UnplacedClass = Omit<ResolvedClass, 'when' | 'occurrence'>;

/** The variants around an item. */
interface Scope {
  readonly when: Condition;
  readonly occurrence?: number;
}

export interface ResolvedItems {
  /** In the order written. */
  readonly classes: readonly ResolvedClass[];
  /** Unsorted. */
  readonly diagnostics: readonly Diagnostic[];
}

/**
 * Looks each item up in the vocabulary. A token it does not understand is
 * dropped with a diagnostic and the rest goes on (R42). Variants add their
 * atom to the condition of the items inside them.
 */
export function resolveItems(
  items: readonly SyntaxItem[],
  theme: DefaultTheme,
  vocabulary: Vocabulary,
  scope: Scope = { when: [] },
): ResolvedItems {
  const classes: ResolvedClass[] = [];
  const diagnostics: Diagnostic[] = [];
  for (const item of items) {
    if (item.kind === 'variant') {
      const inner = resolveVariant(item, theme, vocabulary, scope.when);
      classes.push(...inner.classes);
      diagnostics.push(...inner.diagnostics);
      continue;
    }
    const outcome =
      item.kind === 'class'
        ? resolveClass(item.name, item.position, theme, vocabulary)
        : resolveFreeToken(item, theme, vocabulary);
    if ('code' in outcome) diagnostics.push(outcome);
    else classes.push({ ...outcome, ...scope });
  }
  return { classes, diagnostics };
}

// An unknown variant is dropped whole (R50); an impossible condition is
// dropped with `AW202` on the innermost variant (R44, D138). A dropped variant
// reports only itself, so the syntax errors inside it go too (R76, D200).
function resolveVariant(
  variant: VariantNode,
  theme: DefaultTheme,
  vocabulary: Vocabulary,
  outer: Condition,
): ResolvedItems {
  const { name, position } = variant;
  if (!isVariantName(name)) {
    return {
      classes: [],
      diagnostics: [
        createDiagnostic({
          code: 'AW004',
          position,
          args: [name],
          suggestion: suggestClosest(name, variantNames),
        }),
      ],
    };
  }
  const when = addAtom(outer, variantAtom(name, theme));
  if (isContradiction(when)) {
    return {
      classes: [],
      diagnostics: [
        createDiagnostic({
          code: 'AW202',
          position,
          args: [when.first, when.second],
        }),
      ],
    };
  }
  const inner = resolveItems(variant.items, theme, vocabulary, {
    when,
    occurrence: position.start,
  });
  return {
    classes: inner.classes,
    diagnostics: [...(variant.diagnostics ?? []), ...inner.diagnostics],
  };
}

function resolveClass(
  name: string,
  position: Position,
  theme: DefaultTheme,
  vocabulary: Vocabulary,
): UnplacedClass | Diagnostic {
  const definition = vocabulary.findClass(name);
  if (definition !== undefined) {
    return {
      position,
      specificity: definition.specificity,
      declarations: definition.declare(theme),
    };
  }
  if (isVariantName(name)) {
    return createDiagnostic({
      code: 'AW005',
      position,
      args: [name],
      suggestion: `${name}(...)`,
    });
  }
  const rejection = vocabulary.rejectClass(name, theme);
  if (rejection !== undefined)
    return createDiagnostic({ ...rejection, position });
  return createDiagnostic({
    code: 'AW101',
    position,
    args: [name],
    suggestion: suggestClosest(name, vocabulary.suggestionCandidates(name)),
  });
}

function resolveFreeToken(
  token: Extract<SyntaxItem, { kind: 'free' }>,
  theme: DefaultTheme,
  vocabulary: Vocabulary,
): UnplacedClass | Diagnostic {
  const { family, value: rawValue, position } = token;
  // R74: the family is checked before the value.
  const forms = vocabulary.findFreeForms(family);
  if (forms.length === 0) {
    return resolveUnknownFreeFamily(family, rawValue, position, vocabulary);
  }
  const value = classifyFreeValue(rawValue);
  const form =
    value === undefined
      ? undefined
      : forms.find((candidate) => isAccepted(value, candidate.accepts));
  if (value === undefined || form === undefined) {
    return invalidValueDiagnostic(position, family, rawValue);
  }
  const rejection = form.reject?.(value, theme);
  if (rejection !== undefined)
    return createDiagnostic({ ...rejection, position });
  return {
    position,
    specificity: form.specificity,
    declarations: form.declare(value, theme),
  };
}

// `weight=600`: the family exists but takes no free value (R21); otherwise
// the family itself is unknown.
function resolveUnknownFreeFamily(
  family: string,
  rawValue: string,
  position: Position,
  vocabulary: Vocabulary,
): Diagnostic {
  if (vocabulary.isFamily(family)) {
    return createDiagnostic({ code: 'AW009', position, args: [family] });
  }
  const closest = suggestClosest(family, vocabulary.freeFamilies);
  return createDiagnostic({
    code: 'AW101',
    position,
    args: [`${family}=${rawValue}`],
    suggestion: closest === undefined ? undefined : `${closest}=${rawValue}`,
  });
}

function invalidValueDiagnostic(
  position: Position,
  family: string,
  rawValue: string,
): Diagnostic {
  const problem = describeInvalidValue(rawValue);
  const fixed = suggestFreeValue(rawValue);
  return createDiagnostic({
    code: 'AW008',
    position,
    args:
      problem === undefined ? [rawValue, family] : [rawValue, family, problem],
    ...(fixed === undefined ? {} : { suggestion: `${family}=${fixed}` }),
  });
}

function isAccepted(value: FreeValue, accepts: FreeValueAcceptance): boolean {
  if (value.kind === 'color') return accepts.color;
  if (value.value < 0 && !accepts.negative) return false;
  return value.percent ? accepts.percent : accepts.number;
}
