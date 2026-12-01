export type {
  Color,
  Condition,
  ConditionAtom,
  Diagnostic,
  DiagnosticOrigin,
  Dimension,
  Percent,
  Position,
  PropsIR,
  PropsLayer,
  PropsMap,
  Ratio,
  ResolvedLook,
  ScreenSize,
  ShadowLayer,
  StyleIR,
  StyleLayer,
  StyleMap,
  ThemedColor,
} from './ir/types.js';
export { resolveLook } from './resolve/resolve-look.js';
export type { ShortcutValidation } from './shortcuts/validate-shortcuts.js';
export { validateShortcuts } from './shortcuts/validate-shortcuts.js';
export type { DefaultTheme } from './theme/default-theme.js';
export { defaultTheme } from './theme/default-theme.js';
