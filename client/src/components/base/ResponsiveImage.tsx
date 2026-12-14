import { useState, type CSSProperties } from 'react';
import { buildSrcSet, variantUrl, type ImageSlot } from '../../utils/imageDelivery';

type ResponsiveImageProps = {
  src: string;
  alt: string;
  slot?: ImageSlot;
  sizes?: string;
  priority?: boolean;
  className?: string;
  width?: number;
  height?: number;
  style?: CSSProperties;
  fallbackSrc?: string;
  onError?: () => void;
};

export default function ResponsiveImage({
  src,
  alt,
  slot = 'medium',
  sizes,
  priority = false,
  className,
  width,
  height,
  style,
  fallbackSrc,
  onError,
}: ResponsiveImageProps) {
  const [useOriginal, setUseOriginal] = useState(false);
  const [useFallback, setUseFallback] = useState(false);
  const preferred = variantUrl(src, slot);
  const srcSet = buildSrcSet(src);
  const canUseVariant = !useOriginal && !useFallback && !!preferred && !!srcSet;
  const resolvedSrc = useFallback && fallbackSrc ? fallbackSrc : (canUseVariant ? preferred : src);

  return (
    <img
      src={resolvedSrc}
      srcSet={canUseVariant ? srcSet : undefined}
      sizes={canUseVariant ? sizes : undefined}
      alt={alt}
      width={width}
      height={height}
      style={style}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={priority ? 'high' : 'low'}
      className={className}
      onError={() => {
        if (!useOriginal && !useFallback && preferred) {
          setUseOriginal(true);
          return;
        }
        if (fallbackSrc && !useFallback) {
          setUseFallback(true);
          return;
        }
        onError?.();
      }}
    />
  );
}
