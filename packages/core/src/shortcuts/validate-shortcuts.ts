import { createDiagnostic } from '../diagnostics/diagnostics.js';
import type { Diagnostic, Position } from '../ir/types.js';
import { parseLook } from '../parser/parse-look.js';
import type { SyntaxItem } from '../parser/syntax-tree.js';
import { vocabulary } from '../vocabulary/index.js';
import { isVariantName } from '../vocabulary/variants.js';

/** Starts with a lowercase letter; lowercase, digits and hyphen (R32, R64). */
const SHORTCUT_NAME_FORMAT = /^[a-z][a-z0-9-]*$/;

export interface ShortcutValidation {
  /** Shortcuts that passed, in `define` order. Discarded ones are absent. */
  readonly shortcuts: ReadonlyMap<string, string>;
  /**
   * Load errors (AW301, AW302, AW304): name errors first, then cycles, each
   * group in `define` order (D144).
   */
  readonly diagnostics: readonly Diagnostic[];
}

interface Reference {
  readonly target: string;
  /** Inside the text of the shortcut that makes the reference. */
  readonly position: Position;
}

/**
 * Validates the `define` object (name -> classes) when the theme is loaded
 * (tema.md, R25, R26, R32). A shortcut with a load error is discarded, and
 * using it in a `look` gives AW101 (D144). Pure; never throws. A class that
 * does not exist inside a shortcut is accepted here; it is reported on
 * expansion (tema.md, section 8).
 */
export function validateShortcuts(
  define: Readonly<Record<string, string>>,
): ShortcutValidation {
  const diagnostics: Diagnostic[] = [];
  const named = new Map<string, string>();
  for (const [name, text] of Object.entries(define)) {
    const code = nameProblemCode(name);
    if (code === undefined) {
      named.set(name, text);
      continue;
    }
    // A name error has no span in the text; it covers the whole text.
    const position = { start: 0, end: text.length };
    diagnostics.push(
      createDiagnostic({
        code,
        position,
        args: [name],
        origin: { shortcut: name, position },
      }),
    );
  }

  const references = new Map(
    [...named].map(([name, text]) => [name, findReferences(text, named)]),
  );
  const shortcuts = new Map<string, string>();
  for (const [name, text] of named) {
    const cycle = findCycleReference(name, references);
    if (cycle === undefined) {
      shortcuts.set(name, text);
      continue;
    }
    diagnostics.push(
      createDiagnostic({
        code: 'AW301',
        position: cycle.position,
        args: [name, cycle.target],
        origin: { shortcut: name, position: cycle.position },
      }),
    );
  }
  return { shortcuts, diagnostics };
}

function nameProblemCode(name: string): 'AW302' | 'AW304' | undefined {
  if (!SHORTCUT_NAME_FORMAT.test(name)) return 'AW304';
  if (isVariantName(name) || vocabulary.findClass(name) !== undefined) {
    return 'AW302';
  }
  return undefined;
}

// Shortcuts used by the text, inside variants too (R24), in source order.
function findReferences(
  text: string,
  named: ReadonlyMap<string, string>,
): readonly Reference[] {
  const references: Reference[] = [];
  const pending: SyntaxItem[] = [...parseLook(text).items].reverse();
  for (let item = pending.pop(); item !== undefined; item = pending.pop()) {
    if (item.kind === 'variant') {
      pending.push(...[...item.items].reverse());
    } else if (item.kind === 'class' && named.has(item.name)) {
      references.push({ target: item.name, position: item.position });
    }
  }
  return references;
}

// The first reference of `name` that leads back to `name`, if any.
function findCycleReference(
  name: string,
  references: ReadonlyMap<string, readonly Reference[]>,
): Reference | undefined {
  return references
    .get(name)
    ?.find((reference) => reaches(reference.target, name, references));
}

function reaches(
  from: string,
  goal: string,
  references: ReadonlyMap<string, readonly Reference[]>,
): boolean {
  const visited = new Set<string>();
  const pending = [from];
  for (let name = pending.pop(); name !== undefined; name = pending.pop()) {
    if (name === goal) return true;
    if (visited.has(name)) continue;
    visited.add(name);
    for (const { target } of references.get(name) ?? []) pending.push(target);
  }
  return false;
}
