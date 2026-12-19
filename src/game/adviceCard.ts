// 建议卡 PNG 导出：使用离屏 Canvas 2D 绘制（不依赖第三方库，Chrome / Safari 均可用）
import type { Advice } from './engine';

const WIDTH = 1080;
const MARGIN = 72;
const CONTENT_W = WIDTH - MARGIN * 2;
const FONT_STACK =
  '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", "Noto Sans CJK SC", system-ui, sans-serif';

const C = {
  bgTop: '#10202c',
  bgBottom: '#0b141d',
  panel: '#14222f',
  panelStroke: '#2f4b60',
  accent: '#6fd6c4',
  amber: '#f5b84d',
  text: '#f2f6fa',
  subText: '#adc0d1',
  dark: '#0b1a20',
};

interface Section {
  label: string;
  text: string;
  lines: string[];
  fontSize: number;
  lineHeight: number;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/** 中文逐字换行，英文/数字串尽量保持完整 */
function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const tokens = text.match(/[A-Za-z0-9][A-Za-z0-9._\-/]*|[\s\S]/g) ?? [];
  const lines: string[] = [];
  let line = '';
  for (const token of tokens) {
    if (token === '\n') {
      lines.push(line);
      line = '';
      continue;
    }
    const candidate = line + token;
    if (ctx.measureText(candidate).width > maxWidth && line.length > 0) {
      lines.push(line);
      line = token.trimStart();
    } else {
      line = candidate;
    }
  }
  if (line.length > 0) lines.push(line);
  return lines.length > 0 ? lines : [''];
}

function drawLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  x: number,
  y: number,
  lineHeight: number,
): number {
  lines.forEach((line, index) => {
    ctx.fillText(line, x, y + index * lineHeight);
  });
  return y + lines.length * lineHeight;
}

export function renderAdviceCard(advice: Advice): HTMLCanvasElement {
  const measure = document.createElement('canvas').getContext('2d');
  if (!measure) throw new Error('当前浏览器不支持 Canvas 2D');

  const { point, choice, source, summary } = advice;
  const sourceText = `出处 ${source.id} · ${source.title}`;
  const sections: Section[] = [
    { label: '现状', text: advice.status, lines: [], fontSize: 30, lineHeight: 46 },
    { label: '依据', text: advice.basis, lines: [], fontSize: 30, lineHeight: 46 },
    { label: '建议', text: advice.suggestion, lines: [], fontSize: 30, lineHeight: 46 },
    { label: '责任方', text: advice.owner, lines: [], fontSize: 30, lineHeight: 46 },
  ];

  for (const section of sections) {
    measure.font = `500 ${section.fontSize}px ${FONT_STACK}`;
    section.lines = wrapText(measure, section.text, CONTENT_W);
  }
  measure.font = `500 24px ${FONT_STACK}`;
  const sourceLines = wrapText(measure, sourceText, CONTENT_W);
  const titleFont = 36;
  const pointTitle = `${point.shortName} · ${point.title}`;
  measure.font = `700 ${titleFont}px ${FONT_STACK}`;
  const pointTitleLines = wrapText(measure, pointTitle, CONTENT_W - 124);

  // 第一遍布局：计算高度
  let cursor = 196;
  cursor += pointTitleLines.length * 48;
  cursor += 12;
  cursor += sourceLines.length * 34;
  cursor += 22; // 分隔线
  cursor += 24;

  const sectionGap = 22;
  const labelBlock = 44;
  const sectionLayout = sections.map((section) => {
    const top = cursor;
    cursor += labelBlock + section.lines.length * section.lineHeight + sectionGap;
    return { ...section, top };
  });

  const summaryBoxH = 206;
  const summaryTop = cursor + 6;
  cursor = summaryTop + summaryBoxH + 34;
  const footerTop = cursor;
  const height = Math.max(1350, Math.ceil(footerTop + 68));

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('当前浏览器不支持 Canvas 2D');

  // 背景
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, C.bgTop);
  grad.addColorStop(1, C.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WIDTH, height);
  ctx.fillStyle = C.accent;
  ctx.fillRect(0, 0, WIDTH, 12);

  ctx.textBaseline = 'top';

  // 页眉
  ctx.fillStyle = C.accent;
  ctx.font = `600 26px ${FONT_STACK}`;
  ctx.fillText('一平方米 · 第一关 家 → 地铁站 · 数字原型', MARGIN, 62);
  ctx.fillStyle = C.text;
  ctx.font = `700 58px ${FONT_STACK}`;
  ctx.fillText('无障碍建议卡', MARGIN, 108);

  // 右上角：主要摩擦点标签或附件说明
  ctx.textAlign = 'right';
  if (advice.isMain) {
    ctx.font = `700 24px ${FONT_STACK}`;
    const tagText = '本趟主要摩擦点';
    const tagW = ctx.measureText(tagText).width + 32;
    const tagX = WIDTH - MARGIN - tagW;
    roundRect(ctx, tagX, 54, tagW, 42, 21);
    ctx.fillStyle = C.amber;
    ctx.fill();
    ctx.fillStyle = C.dark;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagText, tagX + tagW / 2, 76);
  } else {
    ctx.fillStyle = C.subText;
    ctx.font = `500 24px ${FONT_STACK}`;
    ctx.textBaseline = 'top';
    ctx.fillText('行程结算附件', WIDTH - MARGIN, 64);
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  // 摩擦点编号徽章
  const badgeY = 196;
  roundRect(ctx, MARGIN, badgeY, 104, 56, 12);
  ctx.fillStyle = C.accent;
  ctx.fill();
  ctx.fillStyle = C.dark;
  ctx.font = `700 32px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(point.id, MARGIN + 52, badgeY + 30);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  // 摩擦点标题
  ctx.fillStyle = C.text;
  ctx.font = `700 ${titleFont}px ${FONT_STACK}`;
  drawLines(ctx, pointTitleLines, MARGIN + 124, badgeY + 6, 48);

  // 出处
  ctx.fillStyle = C.subText;
  ctx.font = `500 24px ${FONT_STACK}`;
  const sourceY = badgeY + pointTitleLines.length * 48 + 6;
  drawLines(ctx, sourceLines, MARGIN, sourceY, 34);

  // 分隔线
  const dividerY = sourceY + sourceLines.length * 34 + 16;
  ctx.strokeStyle = C.panelStroke;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(MARGIN, dividerY);
  ctx.lineTo(WIDTH - MARGIN, dividerY);
  ctx.stroke();

  // 四个字段
  for (const section of sectionLayout) {
    ctx.fillStyle = C.accent;
    roundRect(ctx, MARGIN, section.top + 4, 6, 30, 3);
    ctx.fill();
    ctx.font = `700 30px ${FONT_STACK}`;
    ctx.fillStyle = C.accent;
    ctx.fillText(section.label, MARGIN + 20, section.top);
    ctx.fillStyle = C.text;
    ctx.font = `500 ${section.fontSize}px ${FONT_STACK}`;
    drawLines(ctx, section.lines, MARGIN, section.top + labelBlock, section.lineHeight);
  }

  // 本趟行程数据
  roundRect(ctx, MARGIN, summaryTop, CONTENT_W, summaryBoxH, 16);
  ctx.fillStyle = C.panel;
  ctx.fill();
  ctx.strokeStyle = C.panelStroke;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = C.accent;
  ctx.font = `600 24px ${FONT_STACK}`;
  ctx.fillText('本趟行程数据', MARGIN + 28, summaryTop + 20);

  ctx.fillStyle = C.text;
  ctx.font = `600 27px ${FONT_STACK}`;
  ctx.fillText(
    `实际用时 ${summary.tripMin} 分钟 · 参考 ${summary.baseMin} 分钟（+${summary.addedMin} 分钟，+${summary.addedPct}%）`,
    MARGIN + 28,
    summaryTop + 60,
  );
  ctx.fillText(
    `绕路 ${summary.detourM} 米 ｜ 等待 ${summary.waitMin} 分钟 ｜ 求助 ${summary.helpCount} 次`,
    MARGIN + 28,
    summaryTop + 102,
  );

  ctx.fillStyle = C.subText;
  ctx.font = `500 24px ${FONT_STACK}`;
  const routeLine =
    summary.route === 'B'
      ? '路线：B 路线 · F4-B 换 B 口直达站厅/站台（跳过 F5、F6，F3 不重复计费）'
      : '路线：A 路线 · 经 F5、F6 到站厅/站台';
  ctx.fillText(routeLine, MARGIN + 28, summaryTop + 144);

  ctx.fillStyle = C.amber;
  ctx.font = `600 23px ${FONT_STACK}`;
  ctx.fillText(
    `本次选择：${choice.label} · ${point.shortName}`,
    MARGIN + 28,
    summaryTop + 176,
  );

  // 页脚
  ctx.fillStyle = C.subText;
  ctx.font = `500 21px ${FONT_STACK}`;
  ctx.fillText(
    '由《一平方米》第一关数字原型生成 · 模板化文案 · 依据本趟行程真实选择',
    MARGIN,
    footerTop,
  );

  return canvas;
}

export interface ExportResult {
  blob: Blob;
  filename: string;
  width: number;
  height: number;
}

export function exportAdviceCardPng(advice: Advice): Promise<ExportResult> {
  const canvas = renderAdviceCard(advice);
  return new Promise<ExportResult>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('无法生成 PNG'));
        return;
      }
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = advice.filename;
      anchor.rel = 'noopener';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      resolve({
        blob,
        filename: advice.filename,
        width: canvas.width,
        height: canvas.height,
      });
    }, 'image/png');
  });
}
