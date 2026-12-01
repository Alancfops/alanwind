import { sortDiagnostics } from '../diagnostics/diagnostics.js';
import type { ResolvedLook } from '../ir/types.js';
import { parseLook } from '../parser/parse-look.js';
import type { DefaultTheme } from '../theme/default-theme.js';
import { defaultTheme } from '../theme/default-theme.js';
import { vocabulary } from '../vocabulary/index.js';
import { resolveConflicts } from './conflict.js';
import { assembleLayers } from './layers.js';
import { resolveItems } from './resolve-items.js';

/**
 * `look` and theme in, IR out. Pure and deterministic; it never throws and
 * always returns the diagnostics, whatever the environment (R1 to R4, R41).
 */
export function resolveLook(
  look: string,
  theme: DefaultTheme = defaultTheme,
): ResolvedLook {
  const parsed = parseLook(look);
  const resolved = resolveItems(parsed.items, theme, vocabulary);
  const conflicts = resolveConflicts(resolved.classes, look);
  return {
    ...assembleLayers(conflicts.classes),
    diagnostics: sortDiagnostics([
      ...parsed.diagnostics,
      ...resolved.diagnostics,
      ...conflicts.diagnostics,
    ]),
  };
}
