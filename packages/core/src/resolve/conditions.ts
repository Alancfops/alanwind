import type { Condition, ConditionAtom } from '../ir/types.js';
import type { VariantName } from '../vocabulary/variants.js';
import { atomVariantName, variantNames } from '../vocabulary/variants.js';

/** Two variants that never apply together (R44, D138). */
export interface Contradiction {
  readonly first: VariantName;
  readonly second: VariantName;
}

/**
 * Adds an atom to a condition (logical AND) and keeps it canonical: no
 * repeated atom, redundancies simplified in silence (R44, R53), atoms in the
 * order of the variant table (R14). Impossible conditions are reported.
 */
export function addAtom(
  condition: Condition,
  atom: ConditionAtom,
): Condition | Contradiction {
  const name = atomVariantName(atom);
  const kept: ConditionAtom[] = [];
  for (const existing of condition) {
    const existingName = atomVariantName(existing);
    if (implies(existingName, name)) return condition;
    if (contradicts(existingName, name)) {
      return { first: existingName, second: name };
    }
    if (!implies(name, existingName)) kept.push(existing);
  }
  return [...kept, atom].sort((a, b) => rank(a) - rank(b));
}

export function isContradiction(
  result: Condition | Contradiction,
): result is Contradiction {
  return !Array.isArray(result);
}

function rank(atom: ConditionAtom): number {
  return variantNames.indexOf(atomVariantName(atom));
}

// `a` holding means `b` holds: same variant, a platform inside `native`, or a
// wider screen range inside a narrower one (R53, D37, D103).
function implies(a: VariantName, b: VariantName): boolean {
  if (a === b) return true;
  if (b === 'native') return a === 'ios' || a === 'android';
  return a === 'expanded' && b === 'medium';
}

// Different values of the same dimension that do not imply each other:
// scheme (`dark`, `light`) and platform (R15, D138).
function contradicts(a: VariantName, b: VariantName): boolean {
  if (implies(a, b) || implies(b, a)) return false;
  const dimension = dimensionOf(a);
  return dimension !== undefined && dimension === dimensionOf(b);
}

function dimensionOf(name: VariantName): 'scheme' | 'platform' | undefined {
  if (name === 'dark' || name === 'light') return 'scheme';
  if (['ios', 'android', 'web', 'native'].includes(name)) return 'platform';
  return undefined;
}
