import { createDiagnostic } from '../diagnostics/diagnostics.js';
import type { Diagnostic } from '../ir/types.js';
import type { Declaration } from '../vocabulary/types.js';
import type { ResolvedClass } from './resolve-items.js';

export interface ConflictOutcome {
  /** In the order written; per condition, each property is kept only once. */
  readonly classes: readonly ResolvedClass[];
  /** `AW201` for each class discarded by a tie. Unsorted. */
  readonly diagnostics: readonly Diagnostic[];
}

interface Winner {
  readonly index: number;
  readonly specificity: number;
}

/**
 * The conflict rule, applied once (R7, R39, D82). Each class competes only
 * for the abstract properties it defines (R35). Among classes with the same
 * condition, the higher specificity wins whatever the order (R36); on a tie
 * the last one written wins and the one dropped gets `AW201` (R37, R38).
 * Occurrences of a variant with the same condition compete as one (D145).
 * `source` is the `look` the positions refer to.
 */
export function resolveConflicts(
  classes: readonly ResolvedClass[],
  source: string,
): ConflictOutcome {
  const winners = findWinners(classes);
  const diagnostics: Diagnostic[] = [];
  const kept = classes.map((item, index) => {
    const declarations: Declaration[] = [];
    let tiedWith: Winner | undefined;
    for (const declaration of item.declarations) {
      const winner = winners.get(disputeKey(item, declaration));
      if (winner?.index === index) {
        declarations.push(declaration);
      } else if (winner?.specificity === item.specificity) {
        tiedWith ??= winner;
      }
    }
    if (tiedWith !== undefined) {
      diagnostics.push(
        createDiagnostic({
          code: 'AW201',
          position: item.position,
          args: [
            sliceOf(source, item),
            sliceOf(source, classes[tiedWith.index]),
          ],
        }),
      );
    }
    return { ...item, declarations };
  });
  return { classes: kept, diagnostics };
}

// Per condition and property: the class with the highest specificity, the last
// written among equals. The condition is canonical (R14), so its JSON is a key.
function findWinners(
  classes: readonly ResolvedClass[],
): ReadonlyMap<string, Winner> {
  const winners = new Map<string, Winner>();
  classes.forEach((item, index) => {
    for (const declaration of item.declarations) {
      const key = disputeKey(item, declaration);
      const current = winners.get(key);
      if (current === undefined || item.specificity >= current.specificity) {
        winners.set(key, { index, specificity: item.specificity });
      }
    }
  });
  return winners;
}

function disputeKey(item: ResolvedClass, declaration: Declaration): string {
  return `${JSON.stringify(item.when)}|${declaration.property}`;
}

function sliceOf(source: string, item: ResolvedClass | undefined): string {
  return item === undefined
    ? ''
    : source.slice(item.position.start, item.position.end);
}
