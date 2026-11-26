import { sortDiagnostics } from '../diagnostics/diagnostics.js';
import type {
  PropsLayer,
  PropsMap,
  ResolvedLook,
  StyleLayer,
  StyleMap,
} from '../ir/types.js';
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

// Items without a variant form one layer with an empty condition; no
// declaration, no layer (R15). The conflict rule (R36, R37) has its own
// stage; here a later declaration of a property replaces the earlier one.
function assembleLayers(
  classes: readonly ResolvedClass[],
): Pick<ResolvedLook, 'style' | 'props'> {
  let style: StyleMap = {};
  let props: PropsMap = {};
  for (const { declarations } of classes) {
    for (const declaration of declarations) {
      if (declaration.target === 'style') {
        style = { ...style, ...declaration.ir };
      } else {
        props = { ...props, ...declaration.ir };
      }
    }
  }
  const styleLayers: StyleLayer[] = isEmpty(style)
    ? []
    : [{ when: [], declarations: style }];
  const propsLayers: PropsLayer[] = isEmpty(props)
    ? []
    : [{ when: [], declarations: props }];
  return {
    style: { layers: styleLayers },
    props: { layers: propsLayers },
  };
}

function isEmpty(map: StyleMap | PropsMap): boolean {
  return Object.keys(map).length === 0;
}
