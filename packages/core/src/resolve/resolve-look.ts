import { sortDiagnostics } from '../diagnostics/diagnostics.js';
import type { PropsLayer, ResolvedLook, StyleLayer } from '../ir/types.js';
import { parseLook } from '../parser/parse-look.js';
import type { DefaultTheme } from '../theme/default-theme.js';
import { defaultTheme } from '../theme/default-theme.js';
import { vocabulary } from '../vocabulary/index.js';
import type { ResolvedClass } from './resolve-items.js';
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
  return {
    ...assembleLayers(resolved.classes),
    diagnostics: sortDiagnostics([
      ...parsed.diagnostics,
      ...resolved.diagnostics,
    ]),
  };
}

// Provisional: one layer per occurrence of a variant, plus one for what is
// outside any variant, in order of appearance and never merged (R15); no
// declaration, no layer. Ordering (R16) and the conflict rule (R36, R37) have
// their own stage; here a later declaration of a property replaces the
// earlier one in the same layer.
function assembleLayers(
  classes: readonly ResolvedClass[],
): Pick<ResolvedLook, 'style' | 'props'> {
  const styleLayers = new Map<number | undefined, StyleLayer>();
  const propsLayers = new Map<number | undefined, PropsLayer>();
  for (const { when, occurrence: key, declarations } of classes) {
    for (const declaration of declarations) {
      if (declaration.target === 'style') {
        const layer = styleLayers.get(key) ?? { when, declarations: {} };
        styleLayers.set(key, {
          when,
          declarations: { ...layer.declarations, ...declaration.ir },
        });
      } else {
        const layer = propsLayers.get(key) ?? { when, declarations: {} };
        propsLayers.set(key, {
          when,
          declarations: { ...layer.declarations, ...declaration.ir },
        });
      }
    }
  }
  return {
    style: { layers: [...styleLayers.values()].filter(hasDeclarations) },
    props: { layers: [...propsLayers.values()].filter(hasDeclarations) },
  };
}

function hasDeclarations(layer: StyleLayer | PropsLayer): boolean {
  return Object.keys(layer.declarations).length > 0;
}
