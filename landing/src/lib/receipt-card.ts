// Draws the shareable receipt straight onto a <canvas> (same approach as the Wrapped
// card, so the landing CSP stays untouched). Callers pass already-translated text.
import { fitText } from '@ext/wrapped-card';

export const RECEIPT_WIDTH = 640;
const MARGIN = 40;
const PAD = 36;
const LINE_HEIGHT = 34;
const TOOTH = 12;
const FONT_STACK = "ui-monospace, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace";
const INK = '#1c1b1a';
const INK_DIM = 'rgba(28,27,26,0.6)';

export interface ReceiptCardLine {
  label: string;
  value: string;
}

export interface ReceiptCardGroup {
  title: string;
  lines: ReceiptCardLine[];
  subtotal: ReceiptCardLine;
}

export interface ReceiptCardContent {
  heading: string;
  periodLabel: string;
  summaryLabel: string;
  groups: ReceiptCardGroup[];
  moreLine?: ReceiptCardLine;
  total: ReceiptCardLine;
  funLine: string;
  footer: string;
}

export function receiptCardHeight(content: ReceiptCardContent): number {
  const groupRows = content.groups.reduce((sum, group) => sum + group.lines.length + 2, 0);
  const rows = groupRows + (content.moreLine ? 1 : 0);
  return MARGIN * 2 + PAD * 2 + 290 + rows * LINE_HEIGHT;
}

export function renderReceiptCard(canvas: HTMLCanvasElement, content: ReceiptCardContent, scale = 2): void {
  const height = receiptCardHeight(content);
  canvas.width = RECEIPT_WIDTH * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  try {
    paint(ctx, content, height, scale);
  } catch {
    // A canvas draw should never crash the page.
  }
}

function paint(ctx: CanvasRenderingContext2D, content: ReceiptCardContent, height: number, scale: number): void {
  ctx.scale(scale, scale);
  ctx.textBaseline = 'alphabetic';
  const left = MARGIN + PAD;
  const right = RECEIPT_WIDTH - MARGIN - PAD;
  const innerWidth = right - left;

  ctx.fillStyle = '#12121a';
  ctx.fillRect(0, 0, RECEIPT_WIDTH, height);

  // Paper with torn zigzag top and bottom edges.
  ctx.fillStyle = '#f8f4e9';
  ctx.beginPath();
  ctx.moveTo(MARGIN, MARGIN);
  for (let x = MARGIN; x < RECEIPT_WIDTH - MARGIN; x += TOOTH) {
    ctx.lineTo(x + TOOTH / 2, MARGIN - 7);
    ctx.lineTo(Math.min(x + TOOTH, RECEIPT_WIDTH - MARGIN), MARGIN);
  }
  ctx.lineTo(RECEIPT_WIDTH - MARGIN, height - MARGIN);
  for (let x = RECEIPT_WIDTH - MARGIN; x > MARGIN; x -= TOOTH) {
    ctx.lineTo(x - TOOTH / 2, height - MARGIN + 7);
    ctx.lineTo(Math.max(x - TOOTH, MARGIN), height - MARGIN);
  }
  ctx.closePath();
  ctx.fill();

  const centered = (text: string, y: number, size: number, weight = 400, color = INK): void => {
    ctx.font = `${weight} ${size}px ${FONT_STACK}`;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.fillText(fitText(ctx, text, innerWidth), RECEIPT_WIDTH / 2, y);
  };
  const row = ({ label, value }: ReceiptCardLine, y: number, size = 22, weight = 400, color = INK): void => {
    ctx.font = `${weight} ${size}px ${FONT_STACK}`;
    ctx.fillStyle = color;
    ctx.textAlign = 'right';
    ctx.fillText(value, right, y);
    const valueWidth = ctx.measureText(value).width;
    ctx.textAlign = 'left';
    ctx.fillText(fitText(ctx, label, innerWidth - valueWidth - 16), left, y);
  };
  const rule = (y: number, isDashed = true): void => {
    ctx.strokeStyle = INK_DIM;
    ctx.lineWidth = 2;
    ctx.setLineDash(isDashed ? [8, 6] : []);
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
    ctx.setLineDash([]);
  };

  let y = MARGIN + PAD + 34;
  centered(content.heading, y, 32, 700);
  y += 36;
  centered(content.periodLabel, y, 20, 400, INK_DIM);
  y += 28;
  centered(content.summaryLabel, y, 18, 400, INK_DIM);
  y += 26;
  rule(y);
  y += LINE_HEIGHT;

  for (const group of content.groups) {
    row({ label: group.title.toUpperCase(), value: '' }, y, 20, 700);
    y += LINE_HEIGHT;
    for (const line of group.lines) {
      row(line, y);
      y += LINE_HEIGHT;
    }
    row(group.subtotal, y, 20, 700, INK_DIM);
    y += LINE_HEIGHT;
  }
  if (content.moreLine) {
    row(content.moreLine, y, 20, 400, INK_DIM);
    y += LINE_HEIGHT;
  }

  rule(y - 14, false);
  y += 14;
  row(content.total, y, 30, 700);
  y += 30;
  rule(y);
  y += 44;
  centered(content.funLine, y, 20);
  y += 34;
  centered(content.footer, y, 17, 400, INK_DIM);
}
