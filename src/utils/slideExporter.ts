import { MemberProfile } from '../types';
import { UNICORN_LOGO_URL } from '../components/UnicornMark';
import {
  canvasToBlob,
  exportRecapPosterBlob,
  triggerBlobDownload,
} from './posterExporter';

const W = 1080;
const H = 1920;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawAsymmetricCardPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  topLeftRadius: number,
  otherRadius: number
) {
  ctx.beginPath();
  ctx.moveTo(x + topLeftRadius, y);
  ctx.lineTo(x + w - otherRadius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + otherRadius);
  ctx.lineTo(x + w, y + h - otherRadius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - otherRadius, y + h);
  ctx.lineTo(x + otherRadius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - otherRadius);
  ctx.lineTo(x, y + topLeftRadius);
  ctx.quadraticCurveTo(x, y, x + topLeftRadius, y);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function fitSingleLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 3 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function drawThermalRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rot: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, rx * 0.05, 0, 0, rx);
  g.addColorStop(0.0, 'rgba(224, 242, 254, 0.96)');
  g.addColorStop(0.22, 'rgba(59, 130, 246, 0.92)');
  g.addColorStop(0.42, 'rgba(101, 163, 13, 0.88)');
  g.addColorStop(0.6, 'rgba(251, 191, 36, 0.85)');
  g.addColorStop(0.78, 'rgba(248, 113, 113, 0.78)');
  g.addColorStop(1.0, 'rgba(20, 20, 20, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

async function drawMemberPortrait(
  ctx: CanvasRenderingContext2D,
  member: MemberProfile,
  x: number,
  y: number,
  size: number,
  circular = false,
  cornerRadius = 24
) {
  ctx.save();
  if (circular) {
    ctx.beginPath();
    ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
    ctx.closePath();
  } else {
    drawRoundedRect(ctx, x, y, size, size, cornerRadius);
  }
  ctx.clip();

  if (member.portraitUrl) {
    try {
      const img = await loadImage(member.portraitUrl);
      const minSide = Math.min(img.width, img.height);
      const cropSide = circular ? minSide * 0.92 : minSide;
      const sx = (img.width - cropSide) / 2;
      const sy = (img.height - cropSide) / 2;
      ctx.drawImage(img, sx, sy, cropSide, cropSide, x, y, size, size);
      ctx.restore();
      return;
    } catch {
      // fall through to generated portrait
    }
  }

  const [c1, c2, c3] = member.avatarPalette;
  const fg = ctx.createLinearGradient(x, y, x + size, y + size);
  fg.addColorStop(0, c1);
  fg.addColorStop(0.55, c2);
  fg.addColorStop(1, '#141418');
  ctx.fillStyle = fg;
  ctx.fillRect(x, y, size, size);

  ctx.fillStyle = 'rgba(20,20,24,0.88)';
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size * 0.4, size * 0.165, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(
    x + size / 2,
    y + size * 0.96,
    size * 0.31,
    size * 0.255,
    0,
    Math.PI,
    Math.PI * 2
  );
  ctx.fill();

  const initials = member.name
    .split(' ')
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  ctx.fillStyle = c3 || '#FFFFFF';
  ctx.font = `800 ${Math.round(size * 0.145)}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials, x + size / 2, y + size * 0.41);
  ctx.restore();
}

async function drawUnicornBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  borderColor = 'rgba(255,255,255,0.35)'
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  try {
    const logoImg = await loadImage(UNICORN_LOGO_URL);
    const cropSize = Math.min(logoImg.width, logoImg.height) / 1.38;
    const cropX = (logoImg.width - cropSize) / 2;
    const cropY = (logoImg.height - cropSize) / 2;
    ctx.drawImage(
      logoImg,
      cropX,
      cropY,
      cropSize,
      cropSize,
      cx - radius,
      cy - radius,
      radius * 2,
      radius * 2
    );
  } catch {
    ctx.fillStyle = '#120b18';
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  }
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}

async function drawBrandFooter(
  ctx: CanvasRenderingContext2D,
  accentColor = '#FCA5A5',
  tag = 'UNICORN WRAPPED 2026'
) {
  const logoR = 44;
  const logoCx = 88 + logoR;
  const logoCy = 1806;

  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(88, 1730);
  ctx.lineTo(W - 88, 1730);
  ctx.stroke();
  ctx.restore();

  await drawUnicornBadge(ctx, logoCx, logoCy, logoR, 'rgba(255,255,255,0.38)');

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(tag, logoCx + logoR + 24, 1802);

  ctx.fillStyle = accentColor;
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('UNICORN.COM/WRAPPED', logoCx + logoR + 24, 1834);
}

function applyFilmGrain(ctx: CanvasRenderingContext2D) {
  const grainCanvas = document.createElement('canvas');
  grainCanvas.width = 256;
  grainCanvas.height = 256;
  const gctx = grainCanvas.getContext('2d');
  if (!gctx) return;

  const imgData = gctx.createImageData(256, 256);
  for (let i = 0; i < imgData.data.length; i += 4) {
    const n = (Math.random() + Math.random()) * 0.5 * 255;
    imgData.data[i] = n;
    imgData.data[i + 1] = n;
    imgData.data[i + 2] = n;
    imgData.data[i + 3] = 24;
  }
  gctx.putImageData(imgData, 0, 0);
  const pattern = ctx.createPattern(grainCanvas, 'repeat');
  if (pattern) {
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
}

async function renderSlide1Intro(ctx: CanvasRenderingContext2D, member: MemberProfile) {
  ctx.fillStyle = '#141414';
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.filter = 'blur(28px)';
  drawThermalRing(ctx, 220, 200, 520, 340, -0.3);
  drawThermalRing(ctx, 880, 260, 500, 360, 0.35);
  drawThermalRing(ctx, 540, 540, 520, 340, -0.1);
  ctx.filter = 'none';
  const scrim = ctx.createLinearGradient(0, 580, 0, 1280);
  scrim.addColorStop(0, 'rgba(20,20,20,0)');
  scrim.addColorStop(0.55, 'rgba(20,20,20,0.92)');
  scrim.addColorStop(1, '#141414');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 580, W, 1340);
  ctx.restore();

  const pSize = 580;
  const px = (W - pSize) / 2;
  const py = 240;
  const pRadius = pSize / 2;
  const pcx = px + pRadius;
  const pcy = py + pRadius;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 24;
  ctx.beginPath();
  ctx.arc(pcx, pcy, pRadius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.fillStyle = '#1d1d20';
  ctx.fill();
  ctx.restore();

  await drawMemberPortrait(ctx, member, px, py, pSize, true);

  ctx.save();
  ctx.beginPath();
  ctx.arc(pcx, pcy, pRadius, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#D9F99D';
  ctx.font = '800 36px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Khoảnh khắc khởi đầu 2026 của', W / 2, 956);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 88px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(fitSingleLine(ctx, member.name, 920), W / 2, 1068);

  ctx.fillStyle = '#F4F4F5';
  ctx.font = '700 34px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    fitSingleLine(ctx, `${member.role} · ${member.department}`, 920),
    W / 2,
    1136
  );

  ctx.fillStyle = '#F4F4F5';
  ctx.font = '700 42px "Plus Jakarta Sans", sans-serif';
  const headLines = wrapLines(ctx, member.introHeadline, 860, 2);
  headLines.forEach((line, i) => {
    ctx.fillText(line, W / 2, 1252 + i * 56);
  });

  ctx.fillStyle = 'rgba(244,244,245,0.85)';
  ctx.font = '500 32px "Plus Jakarta Sans", sans-serif';
  const subLines = wrapLines(ctx, member.introSubline, 840, 3);
  subLines.forEach((line, i) => {
    ctx.fillText(line, W / 2, 1412 + i * 46);
  });

  await drawBrandFooter(ctx, '#D9F99D', `${member.name.toUpperCase()} · KHỞI ĐẦU`);
}

async function renderSlide2Days(ctx: CanvasRenderingContext2D, member: MemberProfile) {
  ctx.fillStyle = '#141414';
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.filter = 'blur(28px)';
  drawThermalRing(ctx, 540, 120, 620, 320, 0.08);
  drawThermalRing(ctx, 840, 1780, 580, 340, -0.25);
  ctx.filter = 'none';
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#A5B4FC';
  ctx.font = '700 44px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Đỉnh nóc kịch trần', W / 2, 680);

  ctx.save();
  ctx.shadowColor = 'rgba(165, 180, 252, 0.45)';
  ctx.shadowBlur = 46;
  ctx.fillStyle = '#A5B4FC';
  ctx.font = '800 260px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`${member.daysTogether}`, W / 2, 956);
  ctx.restore();

  ctx.fillStyle = '#A5B4FC';
  ctx.font = '800 50px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('ngày đồng hành cùng Unicorn', W / 2, 1054);

  ctx.fillStyle = 'rgba(165, 180, 252, 0.85)';
  ctx.font = '500 36px "Plus Jakarta Sans", sans-serif';
  const subLines = wrapLines(ctx, member.daysSubline, 760, 3);
  subLines.forEach((line, i) => {
    ctx.fillText(line, W / 2, 1168 + i * 52);
  });

  await drawBrandFooter(ctx, '#A5B4FC', `${member.name.toUpperCase()} · ${member.daysTogether} NGÀY`);
}

async function renderSlide3Personality(
  ctx: CanvasRenderingContext2D,
  member: MemberProfile
) {
  ctx.fillStyle = '#151422';
  ctx.fillRect(0, 0, W, H);

  // Aurora ribbons
  ctx.save();
  ctx.filter = 'blur(60px)';
  const g1 = ctx.createRadialGradient(260, 480, 40, 260, 480, 520);
  g1.addColorStop(0, 'rgba(139, 92, 246, 0.72)');
  g1.addColorStop(1, 'transparent');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, H);

  const g2 = ctx.createRadialGradient(840, 860, 40, 840, 860, 500);
  g2.addColorStop(0, 'rgba(6, 182, 212, 0.65)');
  g2.addColorStop(1, 'transparent');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, W, H);

  const g3 = ctx.createRadialGradient(480, 1280, 40, 480, 1280, 520);
  g3.addColorStop(0, 'rgba(236, 72, 153, 0.55)');
  g3.addColorStop(1, 'transparent');
  ctx.fillStyle = g3;
  ctx.fillRect(0, 0, W, H);
  ctx.filter = 'none';
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#A5B4FC';
  ctx.font = '800 40px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Thẻ tính cách 2026 của bạn', W / 2, 210);

  // Centered asymmetric card
  const cw = 780;
  const ch = 1120;
  const cx = (W - cw) / 2;
  const cy = 286;

  ctx.save();
  drawAsymmetricCardPath(ctx, cx, cy, cw, ch, 190, 32);
  const cardGrad = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch);
  cardGrad.addColorStop(0, '#FDE68A');
  cardGrad.addColorStop(0.24, '#BAE6FD');
  cardGrad.addColorStop(0.56, '#818CF8');
  cardGrad.addColorStop(0.82, '#4F46E5');
  cardGrad.addColorStop(1, '#312E81');
  ctx.fillStyle = cardGrad;
  ctx.fill();
  ctx.clip();

  // Contained subtle diagonal metallic sheen inside card frame
  const sheen = ctx.createLinearGradient(cx, cy, cx + cw * 0.85, cy + ch * 0.65);
  sheen.addColorStop(0, 'rgba(255,255,255,0.20)');
  sheen.addColorStop(0.45, 'rgba(255,255,255,0.06)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(cx, cy, cw, ch);

  // Right vertical strip
  const stripW = 110;
  ctx.fillStyle = 'rgba(255,255,255,0.24)';
  ctx.fillRect(cx + cw - stripW, cy, stripW, ch);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + cw - stripW, cy);
  ctx.lineTo(cx + cw - stripW, cy + ch);
  ctx.stroke();

  await drawUnicornBadge(ctx, cx + cw - stripW / 2, cy + 84, 40, 'rgba(10,10,10,0.35)');

  ctx.save();
  ctx.translate(cx + cw - stripW / 2, cy + ch / 2);
  ctx.rotate(Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0A0A0A';
  ctx.font = '900 38px "Barlow Condensed", "Plus Jakarta Sans", sans-serif';
  ctx.fillText('2026 WRAPPED  ·  TÍNH CÁCH', 0, 0);
  ctx.restore();

  // Circular portrait inside top-left curve
  const pSize = 440;
  const px = cx + 64;
  const py = cy + 68;
  ctx.save();
  ctx.beginPath();
  ctx.arc(px + pSize / 2, py + pSize / 2, pSize / 2 + 6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fill();
  ctx.restore();
  await drawMemberPortrait(ctx, member, px, py, pSize, true);

  // Archetype + tagline + stats
  const contentX = cx + 64;
  const contentMaxW = cw - stripW - 110;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 62px "Plus Jakarta Sans", sans-serif';
  const archLines = wrapLines(ctx, member.personality.archetype, contentMaxW, 2);
  archLines.forEach((line, idx) => {
    ctx.fillText(line, contentX, cy + 640 + idx * 72);
  });

  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
  const tagLines = wrapLines(ctx, member.personality.tagline, contentMaxW, 2);
  tagLines.forEach((line, idx) => {
    ctx.fillText(line, contentX, cy + 790 + idx * 40);
  });

  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(contentX, cy + 892);
  ctx.lineTo(contentX + contentMaxW, cy + 892);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(member.personality.topTraitLabel, contentX, cy + 946);
  ctx.fillText(member.personality.energyScoreLabel, contentX + 290, cy + 946);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 56px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(member.personality.topTraitValue, contentX, cy + 1018);
  ctx.fillText(member.personality.energyScoreValue, contentX + 290, cy + 1018);

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(member.personality.badgeText, contentX + 290, cy + 1060);

  ctx.restore();

  ctx.save();
  drawAsymmetricCardPath(ctx, cx, cy, cw, ch, 190, 32);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  await drawBrandFooter(ctx, '#A5B4FC', `${member.name.toUpperCase()} · ${member.personality.code}`);
}

async function renderSlide4Projects(
  ctx: CanvasRenderingContext2D,
  member: MemberProfile
) {
  ctx.fillStyle = '#141414';
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.filter = 'blur(28px)';
  drawThermalRing(ctx, 540, 140, 620, 320, 0.05);
  drawThermalRing(ctx, 220, 1760, 420, 280, 0.25);
  ctx.filter = 'none';
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#D9F99D';
  ctx.font = '800 54px "Plus Jakarta Sans", sans-serif';
  const titleLines = wrapLines(ctx, 'Dự án bạn đã góp sức nhiều nhất', 880, 2);
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, W / 2, 330 + idx * 70);
  });

  const listX = 96;
  const listW = W - 192;
  let startY = 480;
  const rowH = 204;

  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(listX, startY);
  ctx.lineTo(listX + listW, startY);
  ctx.stroke();

  const projects = member.projects.slice(0, 5);
  for (let idx = 0; idx < projects.length; idx++) {
    const proj = projects[idx];
    const rowMidY = startY + rowH / 2;
    const [c1, c2] = proj.palette;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = idx === 0 ? '#FFFFFF' : 'rgba(217, 249, 157, 0.88)';
    ctx.font = '800 42px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`${idx + 1}`, listX, rowMidY);

    // Thumbnail square (uploaded image or gradient + initials fallback)
    const thumbSize = 112;
    const tx = listX + 64;
    const ty = rowMidY - thumbSize / 2;
    ctx.save();
    drawRoundedRect(ctx, tx, ty, thumbSize, thumbSize, 16);
    ctx.clip();

    let drewImage = false;
    if (proj.imageUrl) {
      try {
        const img = await loadImage(proj.imageUrl);
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, tx, ty, thumbSize, thumbSize);
        drewImage = true;
      } catch {
        drewImage = false;
      }
    }

    if (!drewImage) {
      const tg = ctx.createLinearGradient(tx, ty, tx + thumbSize, ty + thumbSize);
      tg.addColorStop(0, c1);
      tg.addColorStop(1, c2);
      ctx.fillStyle = tg;
      ctx.fillRect(tx, ty, thumbSize, thumbSize);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 36px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        proj.name.trim().slice(0, 2).toUpperCase(),
        tx + thumbSize / 2,
        ty + thumbSize / 2
      );
    }
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, tx, ty, thumbSize, thumbSize, 16);
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    const textX = tx + thumbSize + 36;
    const textMaxW = listX + listW - textX - 24;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = idx === 0 ? '#FFFFFF' : '#D9F99D';
    ctx.font = '800 42px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(fitSingleLine(ctx, proj.name, textMaxW), textX, rowMidY - 8);

    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = '500 30px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      fitSingleLine(ctx, `${proj.role} · ${proj.impact}`, textMaxW),
      textX,
      rowMidY + 38
    );

    startY += rowH;
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(listX, startY);
    ctx.lineTo(listX + listW, startY);
    ctx.stroke();
  }

  await drawBrandFooter(ctx, '#D9F99D', `${member.name.toUpperCase()} · TOP 5 DỰ ÁN`);
}

async function renderSlide5RankCard(
  ctx: CanvasRenderingContext2D,
  member: MemberProfile
) {
  ctx.fillStyle = '#151624';
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.filter = 'blur(72px)';
  const g1 = ctx.createRadialGradient(540, 780, 60, 540, 780, 620);
  g1.addColorStop(0, 'rgba(103, 232, 249, 0.34)');
  g1.addColorStop(0.55, 'rgba(165, 180, 252, 0.24)');
  g1.addColorStop(1, 'transparent');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, H);
  ctx.filter = 'none';
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#A5B4FC';
  ctx.font = '800 40px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Thứ hạng 2026 của bạn', W / 2, 210);

  const cw = 780;
  const ch = 1120;
  const cx = (W - cw) / 2;
  const cy = 286;

  ctx.save();
  drawAsymmetricCardPath(ctx, cx, cy, cw, ch, 190, 36);
  const cardGrad = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch);
  cardGrad.addColorStop(0, '#FDE68A');
  cardGrad.addColorStop(0.22, '#A7F3D0');
  cardGrad.addColorStop(0.6, '#6366F1');
  cardGrad.addColorStop(1, '#4C1D95');
  ctx.fillStyle = cardGrad;
  ctx.fill();
  ctx.clip();

  // Contained subtle diagonal metallic sheen inside clipped card
  const sheen5 = ctx.createLinearGradient(cx, cy, cx + cw * 0.85, cy + ch * 0.65);
  sheen5.addColorStop(0, 'rgba(255,255,255,0.22)');
  sheen5.addColorStop(0.45, 'rgba(255,255,255,0.06)');
  sheen5.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen5;
  ctx.fillRect(cx, cy, cw, ch);

  const stripW = 110;
  ctx.fillStyle = 'rgba(255,255,255,0.26)';
  ctx.fillRect(cx + cw - stripW, cy, stripW, ch);
  ctx.strokeStyle = 'rgba(255,255,255,0.32)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + cw - stripW, cy);
  ctx.lineTo(cx + cw - stripW, cy + ch);
  ctx.stroke();

  await drawUnicornBadge(ctx, cx + cw - stripW / 2, cy + 84, 40, 'rgba(10,10,10,0.35)');

  ctx.save();
  ctx.translate(cx + cw - stripW / 2, cy + ch / 2);
  ctx.rotate(Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0A0A0A';
  ctx.font = '900 38px "Barlow Condensed", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`2026 WRAPPED  ·  #${member.rank} / 50`, 0, 0);
  ctx.restore();

  const pSize = 400;
  const px = cx + 64;
  const py = cy + 62;
  ctx.save();
  ctx.beginPath();
  ctx.arc(px + pSize / 2, py + pSize / 2, pSize / 2 + 8, 0, Math.PI * 2);
  ctx.fillStyle = '#CFFAFE';
  ctx.fill();
  ctx.restore();
  await drawMemberPortrait(ctx, member, px, py, pSize, true);

  const contentX = cx + 64;
  const contentMaxW = cw - stripW - 110;

  // Rank badge cleanly above full name so name uses 100% width
  const rankBadgeText = `#${member.rank} / 50`;
  ctx.font = '900 32px "Barlow Condensed", "Plus Jakarta Sans", sans-serif';
  const badgeW = ctx.measureText(rankBadgeText).width + 36;
  ctx.save();
  drawRoundedRect(ctx, contentX, cy + 528, badgeW, 48, 12);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FDE68A';
  ctx.font = '900 32px "Barlow Condensed", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(rankBadgeText, contentX + 18, cy + 553);

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#FFFFFF';
  let nameFontSize = 70;
  ctx.font = `900 ${nameFontSize}px "Barlow Condensed", "Plus Jakarta Sans", sans-serif`;
  while (nameFontSize > 46 && ctx.measureText(member.name).width > contentMaxW) {
    nameFontSize -= 4;
    ctx.font = `900 ${nameFontSize}px "Barlow Condensed", "Plus Jakarta Sans", sans-serif`;
  }
  const nameLines = wrapLines(ctx, member.name, contentMaxW, 2);
  nameLines.forEach((line, idx) => {
    ctx.fillText(line, contentX, cy + 654 + idx * (nameFontSize * 1.04));
  });

  const subOffsetY = nameLines.length > 1 ? 68 : 0;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    fitSingleLine(ctx, `${member.role} · ${member.department}`, contentMaxW),
    contentX,
    cy + 716 + subOffsetY
  );

  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(contentX, cy + 836);
  ctx.lineTo(contentX + contentMaxW, cy + 836);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('TỔNG ĐIỂM', contentX, cy + 910);
  ctx.fillText('TOP % UNICORN', contentX + 290, cy + 910);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 66px "Barlow Condensed", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(member.rankScore, contentX, cy + 990);
  ctx.fillText(member.topPercent, contentX + 290, cy + 990);

  ctx.restore();

  ctx.save();
  drawAsymmetricCardPath(ctx, cx, cy, cw, ch, 190, 36);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  await drawBrandFooter(ctx, '#67E8F9', `${member.name.toUpperCase()} · HẠNG #${member.rank}/50`);
}

export async function renderSlidePngBlob(
  member: MemberProfile,
  slideIndex: number
): Promise<Blob> {
  if (slideIndex === 5) {
    return exportRecapPosterBlob(member);
  }

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  switch (slideIndex) {
    case 0:
      await renderSlide1Intro(ctx, member);
      break;
    case 1:
      await renderSlide2Days(ctx, member);
      break;
    case 2:
      await renderSlide3Personality(ctx, member);
      break;
    case 3:
      await renderSlide4Projects(ctx, member);
      break;
    case 4:
    default:
      await renderSlide5RankCard(ctx, member);
      break;
  }

  applyFilmGrain(ctx);
  return canvasToBlob(canvas);
}

export async function downloadSlidePng(
  member: MemberProfile,
  slideIndex: number
): Promise<Blob> {
  const blob = await renderSlidePngBlob(member, slideIndex);
  const suffix = slideIndex === 5 ? '' : `-slide-${slideIndex + 1}`;
  triggerBlobDownload(blob, `unicorn-wrapped-2026-${member.id}${suffix}.png`);
  return blob;
}
