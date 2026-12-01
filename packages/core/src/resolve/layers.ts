import type {
  Condition,
  PropsLayer,
  ResolvedLook,
  StyleLayer,
} from '../ir/types.js';
import type { ResolvedClass } from './resolve-items.js';

type Layer = StyleLayer | PropsLayer;

/**
 * Forms the style and props layers: one per occurrence of a variant, plus one
 * for what is outside any variant, never merged (R15, D140), in the total
 * order of R16 (D136). No declaration, no layer. The conflict rule inside a
 * condition (R36, R37, R51) is a later stage; here a later declaration of a
 * property replaces the earlier one in the same layer.
 *
 * The occurrence is identified by `ResolvedClass.occurrence`: classes with
 * the same value belong to the same layer.
 */
export function assembleLayers(
  classes: readonly ResolvedClass[],
): Pick<ResolvedLook, 'style' | 'props'> {
  const styleLayers = new Map<number | undefined, StyleLayer>();
  const propsLayers = new Map<number | undefined, PropsLayer>();
  for (const { when, occurrence, declarations } of classes) {
    for (const declaration of declarations) {
      if (declaration.target === 'style') {
        addDeclaration(styleLayers, occurrence, when, declaration.ir);
      } else {
        addDeclaration(propsLayers, occurrence, when, declaration.ir);
      }
    }
  }
  return {
    style: { layers: inPrecedenceOrder([...styleLayers.values()]) },
    props: { layers: inPrecedenceOrder([...propsLayers.values()]) },
  };
}

function addDeclaration<L extends Layer>(
  layers: Map<number | undefined, L>,
  occurrence: number | undefined,
  when: Condition,
  declared: L['declarations'],
): void {
  const layer = layers.get(occurrence);
  // The cast is safe: each map only receives declarations of its own target.
  layers.set(occurrence, {
    when,
    declarations: { ...layer?.declarations, ...declared },
  } as L);
}

// R16: fewer atoms first; then no screen range, `medium`, `expanded`; then
// the order written, which the stable sort keeps (the map keeps first-write
// order).
function inPrecedenceOrder<L extends Layer>(layers: readonly L[]): L[] {
  return layers
    .filter((layer) => Object.keys(layer.declarations).length > 0)
    .sort(
      (a, b) =>
        a.when.length - b.when.length ||
        screenRank(a.when) - screenRank(b.when),
    );
}

const NO_SCREEN_RANK = 0;
const MEDIUM_RANK = 1;
const EXPANDED_RANK = 2;

function screenRank(condition: Condition): number {
  for (const atom of condition) {
    if (atom.kind !== 'screen') continue;
    return atom.from === 'expanded' ? EXPANDED_RANK : MEDIUM_RANK;
  }
  return NO_SCREEN_RANK;
}
