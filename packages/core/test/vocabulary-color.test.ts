import { describe, expect, it } from 'vitest';
import { resolveLook } from '../src';

// Golden tests of the color vocabulary (task 025). Expected values are written
// by hand from the spec, never taken from the implementation:
// - docs/specs/tema.md sections 5.1 to 5.5 and 7.1 (theme values)
// - docs/specs/sintaxe.md R21 to R30, R55 to R57, sections 5.5, 7.2, 7.6
// - docs/specs/funcionamento-interno.md R30, R31, sections 5.1, 5.7, 5.9, 6

type Diag = readonly [code: string, start: number, end: number];

const EMPTY_LAYERS = { layers: [] } as const;

/** A theme color pair, light and dark, fully opaque unless told otherwise. */
function pair(light: string, dark: string, alpha = 1) {
  return {
    light: { rgb: light, alpha },
    dark: { rgb: dark, alpha },
  };
}

/** The single base layer of a look that is expected to produce one. */
function declarationsOf(look: string) {
  const { style } = resolveLook(look);
  expect(style.layers).toHaveLength(1);
  const [layer] = style.layers;
  expect(layer?.when).toStrictEqual([]);
  return layer?.declarations;
}

function diagsOf(look: string): Diag[] {
  return resolveLook(look).diagnostics.map((d) => [
    d.code,
    d.position.start,
    d.position.end,
  ]);
}

// ---------------------------------------------------------------------------
// tema.md 5.1: neutral backgrounds, texts and borders
// ---------------------------------------------------------------------------
describe('neutral tokens (tema.md 5.1, R7)', () => {
  it.each([
    ['bg-page', 'backgroundColor', '#F6F6F8', '#141416'],
    ['bg-surface', 'backgroundColor', '#FFFFFF', '#1E1E22'],
    ['bg-raised', 'backgroundColor', '#FFFFFF', '#28282D'],
    ['text-strong', 'color', '#141416', '#F2F2F4'],
    ['text-body', 'color', '#3B3B42', '#C9C9CF'],
    ['text-muted', 'color', '#6B6B74', '#8E8E96'],
    ['text-subtle', 'color', '#A1A1AA', '#5C5C64'],
    ['text-link', 'color', '#1D4FD8', '#8AB4FF'],
    ['border-subtle', 'borderColor', '#E3E3E8', '#34343A'],
    ['border-strong', 'borderColor', '#8E8E96', '#74747E'],
    ['border-focus', 'borderColor', '#2563EB', '#8AB4FF'],
  ])('%s -> %s', (look, prop, light, dark) => {
    expect(resolveLook(look)).toStrictEqual({
      style: {
        layers: [{ when: [], declarations: { [prop]: pair(light, dark) } }],
      },
      props: EMPTY_LAYERS,
      diagnostics: [],
    });
  });
});

// ---------------------------------------------------------------------------
// tema.md 5.2 and 5.3: colored roles, every variation, both schemes
// ---------------------------------------------------------------------------
interface Role {
  name: string;
  bg: [string, string];
  on: [string, string];
  hover: [string, string];
  soft: [string, string];
  onSoft: [string, string];
  text: [string, string] | undefined; // text-<role>, tema.md 5.5
}

const ROLES: Role[] = [
  {
    name: 'primary',
    bg: ['#2563EB', '#8AB4FF'],
    on: ['#FFFFFF', '#0A1F4D'],
    hover: ['#1D4FD8', '#A6C6FF'],
    soft: ['#E1EAFD', '#14306B'],
    onSoft: ['#1E3FA8', '#B3CCFF'],
    text: ['#2563EB', '#8AB4FF'],
  },
  {
    name: 'secondary',
    bg: ['#E9E9EE', '#34343A'],
    on: ['#25252B', '#F2F2F4'],
    hover: ['#DCDCE2', '#3E3E45'],
    soft: ['#F1F1F4', '#232328'],
    onSoft: ['#3B3B42', '#C9C9CF'],
    text: undefined, // text-secondary does not exist (R56, D129)
  },
  {
    name: 'success',
    bg: ['#15803D', '#5FD68E'],
    on: ['#FFFFFF', '#052E16'],
    hover: ['#116932', '#7CE2A4'],
    soft: ['#DCFCE7', '#123A22'],
    onSoft: ['#14532D', '#A7F0C4'],
    text: ['#15803D', '#5FD68E'],
  },
  {
    name: 'warning',
    bg: ['#F2B200', '#FFD166'],
    on: ['#3B2A00', '#3B2A00'],
    hover: ['#D99F00', '#FFDD8A'],
    soft: ['#FEF3C7', '#3A2C06'],
    onSoft: ['#713F12', '#FDE68A'],
    text: ['#8A5A00', '#FFD166'], // adjusted tone in light (R9, D92)
  },
  {
    name: 'danger',
    bg: ['#D02424', '#FF8A80'],
    on: ['#FFFFFF', '#450A0A'],
    hover: ['#B91C1C', '#FFA59D'],
    soft: ['#FEE2E2', '#4A1515'],
    onSoft: ['#991B1B', '#FECACA'],
    text: ['#D02424', '#FF8A80'],
  },
  {
    name: 'info',
    bg: ['#0B63B6', '#7CC4FF'],
    on: ['#FFFFFF', '#04203D'],
    hover: ['#09529A', '#9BD2FF'],
    soft: ['#E0EFFF', '#0E2E4F'],
    onSoft: ['#0B4A8B', '#B8DCFF'],
    text: ['#0B63B6', '#7CC4FF'],
  },
];

type Row = [look: string, prop: string, light: string, dark: string];

const roleRows: Row[] = ROLES.flatMap((r): Row[] => [
  [`bg-${r.name}`, 'backgroundColor', ...r.bg],
  [`bg-${r.name}-hover`, 'backgroundColor', ...r.hover],
  [`bg-${r.name}-soft`, 'backgroundColor', ...r.soft],
  [`text-on-${r.name}`, 'color', ...r.on],
  [`text-on-${r.name}-soft`, 'color', ...r.onSoft],
  // border-<role> uses the role color, same as bg-<role> (R57, D95)
  [`border-${r.name}`, 'borderColor', ...r.bg],
]);

describe('colored roles (tema.md 5.2, 5.3; sintaxe R57, R55)', () => {
  it.each(roleRows)('%s -> %s', (look, prop, light, dark) => {
    expect(resolveLook(look)).toStrictEqual({
      style: {
        layers: [{ when: [], declarations: { [prop]: pair(light, dark) } }],
      },
      props: EMPTY_LAYERS,
      diagnostics: [],
    });
  });
});

describe('text-<role> with automatic tone (tema.md 5.5, R9, D92)', () => {
  const rows = ROLES.flatMap((r): Row[] =>
    r.text === undefined ? [] : [[`text-${r.name}`, 'color', ...r.text]],
  );

  it.each(rows)('%s -> %s', (look, prop, light, dark) => {
    expect(resolveLook(look)).toStrictEqual({
      style: {
        layers: [{ when: [], declarations: { [prop]: pair(light, dark) } }],
      },
      props: EMPTY_LAYERS,
      diagnostics: [],
    });
  });

  it('text-warning differs from bg-warning in light only (R9)', () => {
    expect(declarationsOf('text-warning')).toStrictEqual({
      color: pair('#8A5A00', '#FFD166'),
    });
    expect(declarationsOf('bg-warning')).toStrictEqual({
      backgroundColor: pair('#F2B200', '#FFD166'),
    });
  });

  it('on-warning is dark text in both schemes (R8, D47)', () => {
    expect(declarationsOf('text-on-warning')).toStrictEqual({
      color: pair('#3B2A00', '#3B2A00'),
    });
  });

  it('secondary hover uses on-secondary as text (tema.md 5.2 note)', () => {
    expect(declarationsOf('text-on-secondary')).toStrictEqual({
      color: pair('#25252B', '#F2F2F4'),
    });
  });
});

// ---------------------------------------------------------------------------
// sintaxe.md 7.2, funcionamento-interno.md 5.1 and 5.7: look -> IR
// ---------------------------------------------------------------------------
describe('role classes in the IR (sintaxe 7.2, interno 5.1, 5.7)', () => {
  it.each([
    ['bg-primary', { backgroundColor: pair('#2563EB', '#8AB4FF') }],
    ['bg-primary-hover', { backgroundColor: pair('#1D4FD8', '#A6C6FF') }],
    ['bg-primary-soft', { backgroundColor: pair('#E1EAFD', '#14306B') }],
    ['text-on-primary', { color: pair('#FFFFFF', '#0A1F4D') }],
    ['text-on-danger-soft', { color: pair('#991B1B', '#FECACA') }],
    ['text-danger', { color: pair('#D02424', '#FF8A80') }],
    ['border-subtle', { borderColor: pair('#E3E3E8', '#34343A') }],
    ['border-danger', { borderColor: pair('#D02424', '#FF8A80') }],
  ])('%s', (look, declarations) => {
    expect(resolveLook(look)).toStrictEqual({
      style: { layers: [{ when: [], declarations }] },
      props: EMPTY_LAYERS,
      diagnostics: [],
    });
  });

  it('bg, text and border together share one base layer', () => {
    expect(resolveLook('bg-surface text-body border-subtle')).toStrictEqual({
      style: {
        layers: [
          {
            when: [],
            declarations: {
              backgroundColor: pair('#FFFFFF', '#1E1E22'),
              color: pair('#3B3B42', '#C9C9CF'),
              borderColor: pair('#E3E3E8', '#34343A'),
            },
          },
        ],
      },
      props: EMPTY_LAYERS,
      diagnostics: [],
    });
  });

  it('extra whitespace between color classes changes nothing', () => {
    expect(
      resolveLook('  bg-primary \t text-on-primary  ').style,
    ).toStrictEqual(resolveLook('bg-primary text-on-primary').style);
  });

  it('is deterministic (same input, same output)', () => {
    expect(resolveLook('bg-primary-50 text-danger')).toStrictEqual(
      resolveLook('bg-primary-50 text-danger'),
    );
  });
});

// ---------------------------------------------------------------------------
// D23, R25: text- is only color
// ---------------------------------------------------------------------------
describe('text- never sets a font size (D23, R25)', () => {
  const textClasses = [
    'text-strong',
    'text-body',
    'text-muted',
    'text-subtle',
    'text-link',
    ...ROLES.flatMap((r) => [`text-on-${r.name}`, `text-on-${r.name}-soft`]),
    ...ROLES.filter((r) => r.text).map((r) => `text-${r.name}`),
  ];

  it.each(textClasses)('%s declares only color', (look) => {
    expect(Object.keys(declarationsOf(look) ?? {})).toStrictEqual(['color']);
  });

  it.each([['text-xs'], ['text-lg'], ['text-base']])(
    '%s is not a text size: AW102, nothing declared',
    (look) => {
      const result = resolveLook(look);
      expect(result.style).toStrictEqual(EMPTY_LAYERS);
      expect(diagsOf(look)).toStrictEqual([['AW102', 0, look.length]]);
    },
  );

  // R75 (D199): a rest starting with a digit is an unknown class, not a role
  it('text-2xl is an unknown class: AW101 over the whole token', () => {
    const result = resolveLook('text-2xl');
    expect(result.style).toStrictEqual(EMPTY_LAYERS);
    expect(diagsOf('text-2xl')).toStrictEqual([['AW101', 0, 8]]);
  });
});

// ---------------------------------------------------------------------------
// R27, R31: opacity suffix
// ---------------------------------------------------------------------------
describe('opacity suffix on roles (R27, R31, interno 5.1)', () => {
  it.each([
    ['bg-primary-0', 'backgroundColor', '#2563EB', '#8AB4FF', 0],
    ['bg-primary-25', 'backgroundColor', '#2563EB', '#8AB4FF', 0.25],
    ['bg-primary-50', 'backgroundColor', '#2563EB', '#8AB4FF', 0.5],
    ['bg-primary-75', 'backgroundColor', '#2563EB', '#8AB4FF', 0.75],
    ['bg-primary-100', 'backgroundColor', '#2563EB', '#8AB4FF', 1],
    // the suffix is the last segment, after the variation
    ['bg-primary-hover-50', 'backgroundColor', '#1D4FD8', '#A6C6FF', 0.5],
    ['text-strong-50', 'color', '#141416', '#F2F2F4', 0.5],
    ['border-danger-75', 'borderColor', '#D02424', '#FF8A80', 0.75],
  ] as const)('%s', (look, prop, light, dark, alpha) => {
    expect(resolveLook(look)).toStrictEqual({
      style: {
        layers: [
          { when: [], declarations: { [prop]: pair(light, dark, alpha) } },
        ],
      },
      props: EMPTY_LAYERS,
      diagnostics: [],
    });
  });

  it('puts the alpha in both colors, keeping rgb', () => {
    const decl = declarationsOf('bg-primary-50');
    expect(decl?.backgroundColor?.light.alpha).toBe(0.5);
    expect(decl?.backgroundColor?.dark.alpha).toBe(0.5);
    expect(decl?.backgroundColor?.light.rgb).toBe('#2563EB');
    expect(decl?.backgroundColor?.dark.rgb).toBe('#8AB4FF');
  });
});

// ---------------------------------------------------------------------------
// R21, R22, R23, R30, R31: free hex color
// ---------------------------------------------------------------------------
describe('free hex color (R22, R23, R30, R31)', () => {
  it.each([
    ['bg=#e11d48', 'backgroundColor', '#E11D48', 1],
    ['bg=#E11D48', 'backgroundColor', '#E11D48', 1],
    ['bg=#aBcDeF', 'backgroundColor', '#ABCDEF', 1],
    ['bg=#e11d48/0', 'backgroundColor', '#E11D48', 0],
    ['bg=#e11d48/25', 'backgroundColor', '#E11D48', 0.25],
    ['bg=#e11d48/50', 'backgroundColor', '#E11D48', 0.5],
    ['bg=#e11d48/75', 'backgroundColor', '#E11D48', 0.75],
    ['bg=#e11d48/100', 'backgroundColor', '#E11D48', 1],
    // 3 digits are expanded (R31, interno section 6)
    ['bg=#fff', 'backgroundColor', '#FFFFFF', 1],
    ['bg=#f00', 'backgroundColor', '#FF0000', 1],
    ['bg=#E1F', 'backgroundColor', '#EE11FF', 1],
    ['bg=#e1f', 'backgroundColor', '#EE11FF', 1],
    ['bg=#fff/50', 'backgroundColor', '#FFFFFF', 0.5],
    // 8 digits: alpha = byte / 255, not rounded (R31)
    ['bg=#e11d4880', 'backgroundColor', '#E11D48', 128 / 255],
    ['bg=#e11d48ff', 'backgroundColor', '#E11D48', 1],
    ['bg=#e11d4800', 'backgroundColor', '#E11D48', 0],
    ['bg=#e11d4801', 'backgroundColor', '#E11D48', 1 / 255],
    ['bg=#E11D48CC', 'backgroundColor', '#E11D48', 204 / 255],
    // R21: also in text= and border=
    ['text=#e11d48', 'color', '#E11D48', 1],
    ['text=#fff/25', 'color', '#FFFFFF', 0.25],
    ['text=#e11d4880', 'color', '#E11D48', 128 / 255],
    ['border=#e11d48', 'borderColor', '#E11D48', 1],
    ['border=#e1f/75', 'borderColor', '#EE11FF', 0.75],
  ] as const)('%s', (look, prop, rgb, alpha) => {
    expect(resolveLook(look)).toStrictEqual({
      style: {
        layers: [
          {
            when: [],
            declarations: {
              [prop]: {
                light: { rgb, alpha },
                dark: { rgb, alpha },
              },
            },
          },
        ],
      },
      props: EMPTY_LAYERS,
      diagnostics: [],
    });
  });

  it('8-digit alpha is the exact byte/255 (0x80 = 128 -> 0.50196...)', () => {
    const color = declarationsOf('bg=#e11d4880')?.backgroundColor;
    expect(color?.light.alpha).toBe(128 / 255);
    expect(color?.light.alpha).not.toBe(0.5);
  });

  it('free color has identical light and dark (R30)', () => {
    const color = declarationsOf('bg=#e11d48')?.backgroundColor;
    expect(color?.light).toStrictEqual(color?.dark);
  });
});

// ---------------------------------------------------------------------------
// sintaxe 7.6, interno 5.9: errors
// ---------------------------------------------------------------------------
describe('color errors (sintaxe 7.6, R23, R24, R26, R27, R29, R56)', () => {
  it.each<[string, Diag[]]>([
    ['bg-primry', [['AW102', 0, 9]]],
    ['bg-banana', [['AW102', 0, 9]]],
    ['text-secondary', [['AW102', 0, 14]]],
    ['bg-primary-30', [['AW103', 0, 13]]],
    ['bg-primary/50', [['AW107', 0, 13]]],
    ['bg=#e11d4880/50', [['AW008', 0, 15]]],
    ['bg=#e11d48/30', [['AW008', 0, 13]]],
    ['bg-red-600', [['AW102', 0, 10]]],
    // R75 (D198): a number where the role should be is an unknown class
    ['bg-30', [['AW101', 0, 5]]],
    ['text-0', [['AW101', 0, 6]]],
    ['bg-1.5', [['AW101', 0, 6]]],
    ['bg-030', [['AW101', 0, 6]]],
    // R62: border-<n> stays a thickness, so the scale error holds
    ['border-3', [['AW103', 0, 8]]],
    // same rules in the other prefixes
    ['text-banana', [['AW102', 0, 11]]],
    ['border-banana', [['AW102', 0, 13]]],
    ['text-primary-30', [['AW103', 0, 15]]],
    ['border-danger-30', [['AW103', 0, 16]]],
    ['bg-primary-hover-30', [['AW103', 0, 19]]],
    ['text-strong/50', [['AW107', 0, 14]]],
    ['border-danger/50', [['AW107', 0, 16]]],
    ['text=#e11d4880/50', [['AW008', 0, 17]]],
    ['border=#e11d48/30', [['AW008', 0, 17]]],
    ['bg=#e11d48/101', [['AW008', 0, 14]]],
    ['bg=#12', [['AW008', 0, 6]]],
    ['bg=#abcd', [['AW008', 0, 8]]],
    ['bg=#ggg', [['AW008', 0, 7]]],
  ])('%s gives only the diagnostic, no declaration', (look, expected) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY_LAYERS);
    expect(result.props).toStrictEqual(EMPTY_LAYERS);
    expect(diagsOf(look)).toStrictEqual(expected);
    for (const d of result.diagnostics) {
      expect(d.severity).toBe('error');
    }
  });

  it('bg-primry suggests bg-primary (R29)', () => {
    expect(resolveLook('bg-primry').diagnostics[0]?.suggestion).toBe(
      'bg-primary',
    );
  });

  it('bg-banana has no suggestion (R29)', () => {
    expect(resolveLook('bg-banana').diagnostics[0]?.suggestion).toBeUndefined();
  });

  it('bg-primary/50 suggests bg-primary-50 (R24)', () => {
    expect(resolveLook('bg-primary/50').diagnostics[0]?.suggestion).toBe(
      'bg-primary-50',
    );
  });

  it('AW102 on text-secondary has no color declared (R56)', () => {
    expect(resolveLook('text-secondary').style).toStrictEqual(EMPTY_LAYERS);
  });

  it('a valid color survives an invalid one (R42)', () => {
    const result = resolveLook('bg-primary bg-banana');
    expect(result.style).toStrictEqual({
      layers: [
        {
          when: [],
          declarations: { backgroundColor: pair('#2563EB', '#8AB4FF') },
        },
      ],
    });
    expect(diagsOf('bg-primary bg-banana')).toStrictEqual([['AW102', 11, 20]]);
  });

  it('positions are of the original string with extra whitespace (R38)', () => {
    expect(diagsOf('  bg-banana')).toStrictEqual([['AW102', 2, 11]]);
    expect(diagsOf('text-body\tbg-banana')).toStrictEqual([['AW102', 10, 19]]);
  });

  it('two invalid colors give two diagnostics in order', () => {
    expect(diagsOf('bg-banana text-secondary')).toStrictEqual([
      ['AW102', 0, 9],
      ['AW102', 10, 24],
    ]);
  });

  it('pad-4 bg-banana reports AW102[6,15) and declares no color (interno 5.9)', () => {
    const result = resolveLook('pad-4 bg-banana');
    const colorDiags = result.diagnostics
      .filter((d) => d.code === 'AW102')
      .map((d) => [d.code, d.position.start, d.position.end]);
    expect(colorDiags).toStrictEqual([['AW102', 6, 15]]);
    for (const layer of result.style.layers) {
      expect(layer.declarations.backgroundColor).toBeUndefined();
    }
  });

  it('pad-4 bg-banana keeps PAD(16) and has only AW102[6,15) (interno 5.9)', () => {
    const result = resolveLook('pad-4 bg-banana');
    expect(result.style).toStrictEqual({
      layers: [
        {
          when: [],
          declarations: {
            paddingTop: 16,
            paddingRight: 16,
            paddingBottom: 16,
            paddingLeft: 16,
          },
        },
      ],
    });
    expect(diagsOf('pad-4 bg-banana')).toStrictEqual([['AW102', 6, 15]]);
  });
});

// ---------------------------------------------------------------------------
// sintaxe R72, R73, R29, R51, R74 and 7.6 (round 2)
// ---------------------------------------------------------------------------
describe('malformed suffix and empty names (R72, R73, R29, R51)', () => {
  it.each<[string, string, number, string | undefined]>([
    // malformed suffix: AW101, not AW103 (R72)
    ['bg-primary-030', 'AW101', 14, 'bg-primary-0'],
    ['bg-primary-1.5', 'AW101', 14, 'bg-primary-100'],
    // misspelled role: AW102, suggestion without the out-of-scale suffix
    ['bg-primry-30', 'AW102', 12, 'bg-primary'],
    ['bg-primry-50', 'AW102', 12, 'bg-primary-50'],
    // the slash does not hide the unknown role
    ['bg-banana/50', 'AW102', 12, undefined],
    // empty names (R73 by analogy, spec 7.6 AW101)
    ['bg-', 'AW101', 3, undefined],
    ['text-', 'AW101', 5, undefined],
    ['border-', 'AW101', 7, undefined],
  ])('%s -> %s[0,%d)', (look, code, end, suggestion) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY_LAYERS);
    expect(diagsOf(look)).toStrictEqual([[code, 0, end]]);
    if (suggestion !== undefined) {
      expect(result.diagnostics[0]?.suggestion).toBe(suggestion);
    }
  });

  it('bg-primry-30 does not suggest the out-of-scale suffix (R29)', () => {
    expect(
      resolveLook('bg-primry-30').diagnostics[0]?.suggestion,
    ).not.toContain('30');
  });
});

describe('border color and width together (R21, R57, interno 5.7)', () => {
  it('border=#fff border=3 apply both', () => {
    expect(resolveLook('border=#fff border=3')).toStrictEqual({
      style: {
        layers: [
          {
            when: [],
            declarations: {
              borderColor: pair('#FFFFFF', '#FFFFFF'),
              borderTopWidth: 3,
              borderRightWidth: 3,
              borderBottomWidth: 3,
              borderLeftWidth: 3,
            },
          },
        ],
      },
      props: EMPTY_LAYERS,
      diagnostics: [],
    });
  });

  it('border-danger border=3 apply both', () => {
    expect(declarationsOf('border-danger border=3')).toStrictEqual({
      borderColor: pair('#D02424', '#FF8A80'),
      borderTopWidth: 3,
      borderRightWidth: 3,
      borderBottomWidth: 3,
      borderLeftWidth: 3,
    });
  });

  it('border-3 is AW103[0,8) suggesting border=3 (sintaxe 7.6)', () => {
    const result = resolveLook('border-3');
    expect(result.style).toStrictEqual(EMPTY_LAYERS);
    expect(diagsOf('border-3')).toStrictEqual([['AW103', 0, 8]]);
    expect(result.diagnostics[0]?.suggestion).toBe('border=3');
  });
});

// ---------------------------------------------------------------------------
// R2: never throws
// ---------------------------------------------------------------------------
describe('robustness (R2)', () => {
  it.each([
    ['bg-'],
    ['text-'],
    ['border-'],
    ['bg-primary-'],
    ['bg-primary--50'],
    ['bg-primary-50-50'],
    ['bg=#'],
    ['bg=#e11d48/'],
    ['bg=#e11d48//50'],
    ['bg=/50'],
    ['text-on-'],
    ['text-on-primary-soft-soft'],
    ['bg-primary-hover-soft'],
    ['bg-primary/'],
    ['bg-primary-50/50'],
    ['BG-PRIMARY'],
    ['bg-primary(50)'],
    ['bg=(#fff)'],
    ['bg=#ffffffffff'],
    ['bg=#fffffff'],
    ['bg=#f'],
  ])('%j does not throw and stays well formed', (look) => {
    expect(() => resolveLook(look)).not.toThrow();
    const result = resolveLook(look);
    expect(Array.isArray(result.style.layers)).toBe(true);
    for (const d of result.diagnostics) {
      expect(d.position.start).toBeGreaterThanOrEqual(0);
      expect(d.position.end).toBeLessThanOrEqual(look.length);
      expect(d.position.end).toBeGreaterThan(d.position.start);
    }
  });

  it.each([
    ['bg=#fffffffff'], // 9 digits
    ['bg=#fffffff'], // 7 digits
    ['bg=#f'], // 1 digit
    ['bg=#'], // none
  ])('%j (wrong hex length) is never a valid color (R18)', (look) => {
    expect(resolveLook(look).style).toStrictEqual(EMPTY_LAYERS);
    expect(resolveLook(look).diagnostics.length).toBeGreaterThan(0);
  });

  it('deep nesting of invalid color does not blow up', () => {
    const look = `${'bg-banana '.repeat(200)}bg-primary`;
    const result = resolveLook(look);
    expect(result.diagnostics).toHaveLength(200);
    expect(result.style.layers[0]?.declarations.backgroundColor).toStrictEqual(
      pair('#2563EB', '#8AB4FF'),
    );
  });
});

// ---------------------------------------------------------------------------
// sintaxe.md R51: the suggestion also covers a typo in the class prefix when
// the class carries an opacity suffix. Distance is Damerau-Levenshtein (OSA),
// so one missing letter or one swapped pair counts 1.
// ---------------------------------------------------------------------------
describe('suggestion for a typo with an opacity suffix (R51)', () => {
  it.each<[string, string]>([
    // look, suggestion
    ['bgprimary-50', 'bg-primary-50'], // missing hyphen: distance 1
    ['txet-strong-50', 'text-strong-50'], // swapped letters: distance 1
    ['bordr-primary-50', 'border-primary-50'], // missing letter: distance 1
  ])('%s -> AW101 suggesting %s', (look, suggestion) => {
    const { diagnostics } = resolveLook(look);
    expect(
      diagnostics.map((d) => [d.code, d.position.start, d.position.end]),
    ).toStrictEqual([['AW101', 0, look.length]]);
    expect(diagnostics[0]?.suggestion).toBe(suggestion);
  });
});
