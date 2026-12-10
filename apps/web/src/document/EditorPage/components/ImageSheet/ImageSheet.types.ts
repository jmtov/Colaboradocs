import type { SheetLayerProps } from '@colaboradocs/review-ui';

/** La imagen elegida y su texto alternativo; sin resultado si se cancela. */
export type ImageResult = { file: File; alt: string };

export type ImageSheetProps = SheetLayerProps<ImageResult>;
