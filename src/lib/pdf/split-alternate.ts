import { rgb, type PDFPage, type PDFFont } from "pdf-lib";
type Rect = { x: number; y: number; width: number; height: number };
function clean(value: unknown) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, "")
    .trim();
}

export function splitRect(rect: Rect) {
  return [
    { ...rect, width: rect.width / 2 },
    { ...rect, x: rect.x + rect.width / 2, width: rect.width / 2 },
  ] as const;
}

export function drawCentered(
  page: PDFPage,
  rect: Rect,
  value: unknown,
  font: PDFFont,
  size = 6.3,
) {
  const text = clean(value);
  if (!text) return;
  let selected = size;
  while (
    selected > 4.5 &&
    font.widthOfTextAtSize(text, selected) > rect.width - 3
  ) {
    selected -= 0.2;
  }
  const width = font.widthOfTextAtSize(text, selected);
  page.drawText(text, {
    x: rect.x + Math.max(1.5, (rect.width - width) / 2),
    y: rect.y + rect.height / 2 - selected * 0.34,
    size: selected,
    font,
    color: rgb(0, 0, 0),
  });
}

export function drawSplitField(
  page: PDFPage,
  rect: Rect,
  leftValue: unknown,
  rightValue: unknown,
  font: PDFFont,
) {
  page.drawRectangle({
    ...rect,
    color: rgb(1, 1, 1),
    borderColor: rgb(0.15, 0.15, 0.15),
    borderWidth: 0.45,
  });
  const [left, right] = splitRect(rect);
  page.drawLine({
    start: { x: right.x, y: rect.y },
    end: { x: right.x, y: rect.y + rect.height },
    thickness: 0.45,
    color: rgb(0.15, 0.15, 0.15),
  });
  drawCentered(page, left, leftValue, font, 8.5);
  drawCentered(page, right, rightValue, font, 8.5);
}
