// Color classes: `bg-`, `text-` and `border-<role>`, and the free colors
// `bg=`, `text=` and `border=` (sintaxe.md 5.5, R21 to R30, R55 to R57).
// Every value comes from the theme; nothing is copied here (R30).
import { suggestClosest } from '../diagnostics/diagnostics.js';
import type { Color, StyleMap, ThemedColor } from '../ir/types.js';
import type { FreeValue } from '../parser/syntax-tree.js';
import type { DefaultTheme } from '../theme/default-theme.js';
import { defaultTheme } from '../theme/default-theme.js';
import type {
  ClassDefinition,
  ClassFamily,
  ClassPattern,
  Declaration,
  FreeFormDefinition,
  Rejection,
} from './types.js';

type ColorPrefix = 'bg' | 'text' | 'border';

/** A theme color as written there: `#RRGGBB`, one per color scheme. */
interface ThemeColor {
  readonly light: string;
  readonly dark: string;
}

interface PrefixDefinition {
  /** Abstract property they compete for (sintaxe.md 5.9). */
  readonly property: string;
  readonly paint: (color: ThemedColor) => StyleMap;
  /** Class name without the prefix, to the theme color it paints. */
  readonly colors: (theme: DefaultTheme) => ReadonlyMap<string, ThemeColor>;
}

// R25: `bg-` paints the background, `text-` only the text color (D23).
const prefixes: Readonly<Record<ColorPrefix, PrefixDefinition>> = {
  bg: {
    property: 'bg',
    paint: (backgroundColor) => ({ backgroundColor }),
    colors: ({ colors }) =>
      new Map<string, ThemeColor>([
        ...Object.entries(colors.backgrounds),
        ...Object.entries(colors.roles).flatMap(([role, parts]) => [
          [role, parts.base] as const,
          [`${role}-hover`, parts.hover] as const,
          [`${role}-soft`, parts.soft] as const,
        ]),
      ]),
  },
  text: {
    property: 'text',
    paint: (color) => ({ color }),
    // R55, D131: `on-<role>` over the strong color, `on-<role>-soft` over
    // `-soft`. R56, D129: `roleTexts` has no `secondary`.
    colors: ({ colors }) =>
      new Map<string, ThemeColor>([
        ...Object.entries(colors.texts),
        ...Object.entries(colors.roleTexts),
        ...Object.entries(colors.roles).flatMap(([role, parts]) => [
          [`on-${role}`, parts.on] as const,
          [`on-${role}-soft`, parts.onSoft] as const,
        ]),
      ]),
  },
  border: {
    property: 'border.color',
    paint: (borderColor) => ({ borderColor }),
    colors: ({ colors }) =>
      new Map<string, ThemeColor>([
        ...Object.entries(colors.borders),
        ...Object.entries(colors.roles).map(
          ([role, parts]) => [role, parts.base] as const,
        ),
      ]),
  },
};

// The tables depend only on the theme, so each is built once per theme.
const tables = new WeakMap<
  DefaultTheme,
  Partial<Record<ColorPrefix, ReadonlyMap<string, ThemeColor>>>
>();

function colorsOf(
  prefix: ColorPrefix,
  theme: DefaultTheme,
): ReadonlyMap<string, ThemeColor> {
  const ofTheme = tables.get(theme) ?? {};
  tables.set(theme, ofTheme);
  const table = ofTheme[prefix] ?? prefixes[prefix].colors(theme);
  ofTheme[prefix] = table;
  return table;
}

const prefixNames = Object.keys(prefixes) as readonly ColorPrefix[];

// `border-top`, `border-x`: thickness, not color (sintaxe.md 4.2).
const THICKNESS_SEGMENT = /^(?:x|y|top|bottom|left|right)$/;
const STARTS_WITH_DIGIT = /^\d/;
// R72, D194: an integer without leading zero.
const OPACITY_SUFFIX = /^(.+)-(0|[1-9]\d*)$/;
// A last segment that starts with a digit but is not such an integer
// (`030`, `1.5`, `2xl`) is a misspelled name: AW101, not a role error.
const MALFORMED_SUFFIX = /-(?!(?:0|[1-9]\d*)$)\d[^-]*$/;

function opacityAlpha(
  theme: DefaultTheme,
  percent: string,
): number | undefined {
  const scale: Readonly<Record<string, number>> = theme.opacity;
  return Object.hasOwn(scale, percent) ? scale[percent] : undefined;
}

function solid(source: ThemeColor, alpha: number): ThemedColor {
  return {
    light: { rgb: source.light, alpha },
    dark: { rgb: source.dark, alpha },
  };
}

function colorClass(
  prefix: ColorPrefix,
  key: string,
  name: string,
  alpha: number,
): ClassDefinition {
  const { property, paint } = prefixes[prefix];
  return {
    name,
    specificity: 1,
    declare: (theme): readonly Declaration[] => {
      const source = colorsOf(prefix, theme).get(key);
      if (source === undefined) return [];
      return [{ target: 'style', property, ir: paint(solid(source, alpha)) }];
    },
  };
}

function buildClasses(prefix: ColorPrefix): readonly ClassDefinition[] {
  return [...colorsOf(prefix, defaultTheme).keys()].map((key) =>
    colorClass(prefix, key, `${prefix}-${key}`, 1),
  );
}

// R27: opacity is a suffix, always the last segment. It is a pattern, not a
// class per scale step, so the suggestion search stays small.
function buildPattern(prefix: ColorPrefix): ClassPattern {
  const roles = colorsOf(prefix, defaultTheme);
  return {
    family: prefix,
    match: (name) => {
      const [, role, percent] = OPACITY_SUFFIX.exec(name) ?? [];
      const alpha =
        percent === undefined ? undefined : opacityAlpha(defaultTheme, percent);
      if (role === undefined || alpha === undefined) return undefined;
      const key = role.slice(prefix.length + 1);
      if (!role.startsWith(`${prefix}-`) || !roles.has(key)) return undefined;
      return colorClass(prefix, key, name, alpha);
    },
    candidates: (name) => {
      // `bgprimary-50`: every role of the prefix with the same step (R51).
      const [, , percent] = OPACITY_SUFFIX.exec(name) ?? [];
      if (
        percent !== undefined &&
        opacityAlpha(defaultTheme, percent) !== undefined
      ) {
        return [...roles.keys()].map((key) => `${prefix}-${key}-${percent}`);
      }
      // `bg-primary-030`: the same role with each step of the scale.
      const role = name.replace(MALFORMED_SUFFIX, '');
      return roles.has(role.slice(prefix.length + 1)) &&
        role.startsWith(`${prefix}-`)
        ? Object.keys(defaultTheme.opacity).map((step) => `${role}-${step}`)
        : [];
    },
  };
}

function rejectClass(name: string, theme: DefaultTheme): Rejection | undefined {
  const prefix = prefixNames.find((candidate) =>
    name.startsWith(`${candidate}-`),
  );
  if (prefix === undefined) return undefined;
  const rest = name.slice(prefix.length + 1);
  // Empty (`bg-`) and malformed suffixes are unknown classes (AW101). So is
  // a number where the role should be (`bg-30`, R75, D198): a number is not a
  // role name. `border-<n>` is thickness and is left to the border family.
  if (
    rest === '' ||
    MALFORMED_SUFFIX.test(rest) ||
    STARTS_WITH_DIGIT.test(rest)
  ) {
    return undefined;
  }
  if (prefix === 'border' && THICKNESS_SEGMENT.test(rest.split('-')[0] ?? '')) {
    return undefined;
  }
  const colors = colorsOf(prefix, theme);

  // R24: `bg-primary/50` is a role with a bar; the suffix form is the fix.
  const [barRole = '', barOpacity] = rest.split('/');
  if (barOpacity !== undefined) {
    return colors.has(barRole)
      ? {
          code: 'AW107',
          suggestion:
            opacityAlpha(theme, barOpacity) === undefined
              ? undefined
              : `${prefix}-${barRole}-${barOpacity}`,
        }
      : unknownRole(prefix, barRole, colors, undefined, theme);
  }

  const suffix = OPACITY_SUFFIX.exec(rest);
  const role = suffix?.[1] ?? rest;
  const opacity = suffix?.[2];
  if (colors.has(role) && opacity !== undefined) {
    return { code: 'AW103', args: [opacity, 'opacity'] };
  }
  return unknownRole(prefix, role, colors, opacity, theme);
}

// The suggestion keeps the opacity suffix only when it is on the scale.
function unknownRole(
  prefix: ColorPrefix,
  role: string,
  colors: ReadonlyMap<string, ThemeColor>,
  opacity: string | undefined,
  theme: DefaultTheme,
): Rejection {
  const closest = suggestClosest(
    `${prefix}-${role}`,
    [...colors.keys()].map((key) => `${prefix}-${key}`),
  );
  const keepsOpacity =
    opacity !== undefined && opacityAlpha(theme, opacity) !== undefined;
  return {
    code: 'AW102',
    args: [role, prefix],
    suggestion:
      closest === undefined
        ? undefined
        : `${closest}${keepsOpacity ? `-${opacity}` : ''}`,
  };
}

/**
 * `#e11d48`, `#e11d48/50`, `#E1F`, `#e11d4880` (R30, R31). Undefined when the
 * opacity is off the scale or is combined with an 8-digit hex (R23).
 */
function freeColor(value: FreeValue, theme: DefaultTheme): Color | undefined {
  if (value.kind !== 'color') return undefined;
  const digits = value.hex.slice(1).toUpperCase();
  const full =
    digits.length === 3
      ? [...digits].map((digit) => `${digit}${digit}`).join('')
      : digits;
  const rgb = `#${full.slice(0, 6)}`;
  if (full.length === 8) {
    if (value.opacity !== undefined) return undefined;
    return { rgb, alpha: Number.parseInt(full.slice(6), 16) / 255 };
  }
  if (value.opacity === undefined) return { rgb, alpha: 1 };
  const alpha = opacityAlpha(theme, String(value.opacity));
  return alpha === undefined ? undefined : { rgb, alpha };
}

function buildFreeForm(prefix: ColorPrefix): FreeFormDefinition {
  const { property, paint } = prefixes[prefix];
  return {
    family: prefix,
    accepts: { number: false, percent: false, negative: false, color: true },
    specificity: 1,
    declare: (value, theme) => {
      const color = freeColor(value, theme);
      if (color === undefined) return [];
      return [
        {
          target: 'style',
          property,
          ir: paint({ light: color, dark: color }),
        },
      ];
    },
    reject: (value, theme) => {
      if (value.kind !== 'color' || freeColor(value, theme) !== undefined) {
        return undefined;
      }
      const text =
        value.opacity === undefined
          ? value.hex
          : `${value.hex}/${value.opacity}`;
      return { code: 'AW008', args: [text, prefix] };
    },
  };
}

export const colorFamily: ClassFamily = {
  classes: prefixNames.flatMap(buildClasses),
  patterns: prefixNames.map(buildPattern),
  freeForms: prefixNames.map(buildFreeForm),
  reject: rejectClass,
};
