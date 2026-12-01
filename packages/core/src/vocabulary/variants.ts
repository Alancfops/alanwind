// Variant names of phase 1 (sintaxe.md, 5.1, D28). A bare name is `AW005`.
const variantNames = [
  'hover',
  'press',
  'focus',
  'disabled',
  'dark',
  'light',
  'ios',
  'android',
  'web',
  'native',
  'medium',
  'expanded',
] as const;

export function isVariantName(name: string): boolean {
  return variantNames.some((variant) => variant === name);
}
