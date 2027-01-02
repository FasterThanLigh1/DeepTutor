/**
 * Writes text sizes in rem instead of px, so the reader's text size setting
 * (the root font size) reaches every label. At the normal size, 16px, nothing
 * changes. `--ui-min-font-size` keeps small labels readable in larger sizes.
 */
const ROOT_FONT_SIZE_PX = 16;
/** Smaller values are drawings or hidden text, not labels to read. */
const SMALLEST_LABEL_PX = 8;
const PX_LENGTH = /(?<![\w.-])(\d*\.?\d+)px\b/g;
const SINGLE_PX_LENGTH = /^\d*\.?\d+px$/;

function toRem(value) {
  return value.replace(PX_LENGTH, (length, pixels) =>
    Number(pixels) < SMALLEST_LABEL_PX ? length : `${Number(pixels) / ROOT_FONT_SIZE_PX}rem`,
  );
}

function scaleFontSize(declaration) {
  const scaled = toRem(declaration.value);
  const isPlainLabelSize =
    scaled !== declaration.value && SINGLE_PX_LENGTH.test(declaration.value.trim());
  declaration.value = isPlainLabelSize
    ? `max(var(--ui-min-font-size, 0px), ${scaled.trim()})`
    : scaled;
}

const scalableText = () => ({
  postcssPlugin: "scalable-text",
  OnceExit(root) {
    root.walkDecls("font-size", scaleFontSize);
    root.walkDecls(/^(font|line-height)$/, (declaration) => {
      declaration.value = toRem(declaration.value);
    });
  },
});
scalableText.postcss = true;

module.exports = scalableText;
