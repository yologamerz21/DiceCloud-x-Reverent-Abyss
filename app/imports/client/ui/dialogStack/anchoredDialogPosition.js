/**
 * RA: where to put a dialog that is attached to the element that opened it
 * (used for roll prompts, so they sit next to the stat instead of mid-screen).
 *
 * Centred horizontally on the source, below it if it fits, otherwise above it
 * if that fits, otherwise pinned to the top margin. Always kept inside the
 * viewport horizontally.
 *
 * @param {{left: number, top: number, width: number, height: number}} sourceRect
 * @param {{width: number, height: number}} dialogSize
 * @param {{width: number, height: number}} viewport
 * @returns {{left: number, top: number}} the dialog's top-left corner in px
 */
export default function anchoredDialogPosition(
  sourceRect, dialogSize, viewport, gap = 8, margin = 8,
) {
  const centredLeft = sourceRect.left + sourceRect.width / 2 - dialogSize.width / 2;
  const maxLeft = Math.max(margin, viewport.width - margin - dialogSize.width);
  const left = Math.min(Math.max(centredLeft, margin), maxLeft);

  const below = sourceRect.top + sourceRect.height + gap;
  const above = sourceRect.top - gap - dialogSize.height;
  let top;
  if (below + dialogSize.height <= viewport.height - margin) {
    top = below;
  } else if (above >= margin) {
    top = above;
  } else {
    top = margin;
  }
  // Keep it on screen even if the source is scrolled partly out of view
  const maxTop = Math.max(margin, viewport.height - margin - dialogSize.height);
  top = Math.min(Math.max(top, margin), maxTop);
  return { left, top };
}
