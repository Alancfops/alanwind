import type { StyleMap } from '../ir/types.js';
import type {
  ClassDefinition,
  ClassFamily,
  Declaration,
  Specificity,
} from './types.js';

// Abstract properties of the layout family (sintaxe.md, 5.10).
const DIRECTION = 'direction';
const PLACE_X = 'place.x';
const PLACE_Y = 'place.y';
const PLACE_MAIN = 'place.main';
const WRAP = 'wrap';
const FILL = 'fill';

function style(property: string, ir: StyleMap): Declaration {
  return { target: 'style', property, ir };
}

function definition(
  name: string,
  specificity: Specificity,
  ...declarations: readonly Declaration[]
): ClassDefinition {
  return { name, specificity, declare: () => declarations };
}

// Without a declared direction it is `column` (D62), so `place.x` is the cross
// axis (`alignItems`) and `place.y` the main one (`justifyContent`). Flipping
// them for `row` is done once the final direction is known.
const placeX = (value: 'flex-start' | 'center' | 'flex-end'): Declaration =>
  style(PLACE_X, { alignItems: value });
const placeY = (value: 'flex-start' | 'center' | 'flex-end'): Declaration =>
  style(PLACE_Y, { justifyContent: value });

// D139, D140: `center` is level 1; the one-axis classes are level 2.
export const layoutFamily: ClassFamily = {
  classes: [
    definition('row', 1, style(DIRECTION, { flexDirection: 'row' })),
    definition('col', 1, style(DIRECTION, { flexDirection: 'column' })),
    definition('center', 1, placeX('center'), placeY('center')),
    definition('center-x', 2, placeX('center')),
    definition('x-start', 2, placeX('flex-start')),
    definition('x-end', 2, placeX('flex-end')),
    definition('center-y', 2, placeY('center')),
    definition('y-start', 2, placeY('flex-start')),
    definition('y-end', 2, placeY('flex-end')),
    definition(
      'between',
      2,
      style(PLACE_MAIN, { justifyContent: 'space-between' }),
    ),
    definition('wrap', 1, style(WRAP, { flexWrap: 'wrap' })),
    definition('fill', 1, style(FILL, { flex: 1 })),
  ],
  freeForms: [],
};
