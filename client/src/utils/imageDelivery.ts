export type ImageSlot = 'thumb' | 'medium' | 'large';

const RASTER = /\.(jpe?g|png|webp)(\?.*)?$/i;
const ALREADY_VARIANT = /__(thumb|medium|large)\.webp(\?.*)?$/i;

export function variantUrl(src: string, slot: ImageSlot): string | null {
  if (!src || ALREADY_VARIANT.test(src) || !RASTER.test(src)) return null;
  return src.replace(/\.(jpe?g|png|webp)(\?.*)?$/i, `__${slot}.webp$2`);
}

export function buildSrcSet(src: string): string | null {
  const thumb = variantUrl(src, 'thumb');
  const medium = variantUrl(src, 'medium');
  const large = variantUrl(src, 'large');
  if (!thumb || !medium || !large) return null;
  return `${thumb} 480w, ${medium} 960w, ${large} 1600w`;
}

export const imageSizes = {
  card: '(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw',
  content: '(min-width: 1024px) 50vw, 100vw',
  hero: '100vw',
} as const;
