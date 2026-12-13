// 昭和風採買清單圖片生成器（HTML5 Canvas 2x 高解析度 PNG）
// 以網站同款深藍釉面磁磚框＋木頭手柄白色琺瑯鍋＋暖象牙白紙格繪製，方便存入手機相簿或紙本列印！

function drawRoundedRect(ctx, x, y, w, h, r) {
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

function drawShowaPotIcon(ctx, cx, cy, s) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);

  // Curved wooden ear handles
  const drawEar = (dir) => {
    ctx.beginPath();
    ctx.moveTo(dir * 25, -2);
    ctx.bezierCurveTo(dir * 37, -4, dir * 39, 8, dir * 24, 10);
    ctx.strokeStyle = '#8C6742';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = '#C69D72';
    ctx.lineWidth = 3.8;
    ctx.stroke();
  };
  drawEar(-1);
  drawEar(1);

  // Cream-white ceramic pot body with soft rounded bottom
  ctx.beginPath();
  ctx.moveTo(-26, -5);
  ctx.bezierCurveTo(-26, 15, -21, 24, 0, 24);
  ctx.bezierCurveTo(21, 24, 26, 15, 26, -5);
  ctx.closePath();
  ctx.fillStyle = '#FAF6EE';
  ctx.fill();

  // Wide elliptical domed lid
  ctx.beginPath();
  ctx.ellipse(0, -6, 26.5, 11.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFDF8';
  ctx.fill();

  // Single curved deep-indigo seam line
  ctx.beginPath();
  ctx.moveTo(-26, -4);
  ctx.quadraticCurveTo(0, 5.5, 26, -4);
  ctx.strokeStyle = '#243E59';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Dark collar & tapered wooden lid knob
  ctx.beginPath();
  ctx.ellipse(0, -14.5, 7.2, 2.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#59422C';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-7.2, -21);
  ctx.quadraticCurveTo(0, -24.5, 7.2, -21);
  ctx.lineTo(5.6, -15);
  ctx.quadraticCurveTo(0, -13.2, -5.6, -15);
  ctx.closePath();
  ctx.fillStyle = '#C49A6C';
  ctx.fill();
  ctx.strokeStyle = '#7E5B37';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.restore();
}

export async function generateShowaShoppingCardBlob(menuItems, shoppingData) {
  const scale = 2;
  const W = 760;
  const toBuy = shoppingData.toBuy || [];
  const stocked = shoppingData.stocked || [];

  const menuLineCount = Math.max(1, Math.ceil((menuItems.length || 1) / 2));
  const H =
    170 +
    menuLineCount * 30 +
    64 +
    Math.max(1, toBuy.length) * 48 +
    (stocked.length > 0 ? 64 + Math.ceil(stocked.length / 2) * 34 : 20) +
    76;

  const canvas = document.createElement('canvas');
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);

  // 1. Outer deep blue ceramic tile border background
  ctx.fillStyle = '#243E59';
  ctx.fillRect(0, 0, W, H);
  const ts = 38;
  for (let y = 0; y < H; y += ts) {
    for (let x = 0; x < W; x += ts) {
      ctx.fillStyle = (Math.floor(x / ts) + Math.floor(y / ts)) % 2 === 0 ? '#243E59' : '#2B4968';
      ctx.fillRect(x + 1.5, y + 1.5, ts - 3, ts - 3);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(x + 2, y + 2, ts - 4, 6);
    }
  }

  // 2. Inner warm ivory card frame
  const pad = 26;
  const innerX = pad;
  const innerY = 122;
  const innerW = W - pad * 2;
  const innerH = H - innerY - pad;

  ctx.fillStyle = '#FAF7F0';
  drawRoundedRect(ctx, innerX, innerY, innerW, innerH, 10);
  ctx.fill();

  // Subtle ivory ceramic tile grid lines inside card
  ctx.save();
  drawRoundedRect(ctx, innerX, innerY, innerW, innerH, 10);
  ctx.clip();
  ctx.strokeStyle = '#ECE6D8';
  ctx.lineWidth = 1;
  for (let gx = innerX; gx < innerX + innerW; gx += 34) {
    ctx.beginPath();
    ctx.moveTo(gx, innerY);
    ctx.lineTo(gx, innerY + innerH);
    ctx.stroke();
  }
  for (let gy = innerY; gy < innerY + innerH; gy += 34) {
    ctx.beginPath();
    ctx.moveTo(innerX, gy);
    ctx.lineTo(innerX + innerW, gy);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = '#1B3046';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, innerX, innerY, innerW, innerH, 10);
  ctx.stroke();

  // 3. Header title & Wooden-handle White Enamel Pot logo
  drawShowaPotIcon(ctx, 74, 64, 0.92);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 28px "Noto Serif TC", "Songti TC", Georgia, serif';
  ctx.fillText('昭和の台所・採買清單', 124, 60);

  const today = new Date();
  const dateStr = `${today.getFullYear()}/${String(today.getMonth() + 1).padStart(2, '0')}/${String(today.getDate()).padStart(2, '0')}`;
  ctx.fillStyle = 'rgba(245, 248, 252, 0.9)';
  ctx.font = '500 14px "Noto Sans TC", sans-serif';
  ctx.fillText(`製單日期：${dateStr} ｜ 共 ${menuItems.length} 道料理 ｜ 尚需採買 ${toBuy.length} 項`, 124, 88);

  // 4. Selected menu summary inside card
  let cy = innerY + 34;
  ctx.fillStyle = '#243E59';
  ctx.font = '700 16px "Noto Serif TC", serif';
  ctx.fillText('🍱 本次菜單', innerX + 24, cy);
  cy += 24;

  ctx.fillStyle = '#4B5B6B';
  ctx.font = '500 14px "Noto Sans TC", sans-serif';
  if (menuItems.length === 0) {
    ctx.fillText('尚未加入料理', innerX + 28, cy);
    cy += 28;
  } else {
    for (let i = 0; i < menuItems.length; i += 2) {
      const left = menuItems[i];
      const right = menuItems[i + 1];
      ctx.fillText(`• ${left.recipe.title}（${left.servings}人份）`, innerX + 28, cy);
      if (right) {
        ctx.fillText(`• ${right.recipe.title}（${right.servings}人份）`, innerX + innerW / 2 + 6, cy);
      }
      cy += 28;
    }
  }

  // Divider
  cy += 6;
  ctx.strokeStyle = '#C8D6E3';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerX + 24, cy);
  ctx.lineTo(innerX + innerW - 24, cy);
  ctx.stroke();

  // 5. To-buy items section
  cy += 32;
  ctx.fillStyle = '#C4533C';
  ctx.font = '700 18px "Noto Serif TC", serif';
  ctx.fillText(`🛒 尚需採買（${toBuy.length} 項）`, innerX + 24, cy);
  cy += 16;

  if (toBuy.length === 0) {
    cy += 28;
    ctx.fillStyle = '#4B745D';
    ctx.font = '600 15px "Noto Sans TC", sans-serif';
    ctx.fillText('✓ 所需食材皆已備齊，可以直接開火囉！', innerX + 28, cy);
    cy += 24;
  } else {
    for (const item of toBuy) {
      cy += 36;
      // Checkbox square
      ctx.strokeStyle = '#243E59';
      ctx.lineWidth = 1.8;
      drawRoundedRect(ctx, innerX + 26, cy - 15, 18, 18, 3);
      ctx.stroke();
      if (item.isChecked) {
        ctx.fillStyle = '#243E59';
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 13px sans-serif';
        ctx.fillText('✓', innerX + 30, cy - 1);
      }

      // Emoji + Ingredient name
      ctx.fillStyle = '#2A2522';
      ctx.font = '600 16px "Noto Sans TC", sans-serif';
      ctx.fillText(`${item.emoji} ${item.name}`, innerX + 54, cy);

      // Required vs owned subtle note
      ctx.fillStyle = '#768390';
      ctx.font = '400 13px "Noto Sans TC", sans-serif';
      const detail =
        item.status === 'partial'
          ? `總需 ${item.requiredLabel}｜已有 ${item.ownedLabel}`
          : `總需 ${item.requiredLabel}`;
      ctx.fillText(detail, innerX + 280, cy);

      // Terracotta / Mustard missing badge on right
      const badgeText = item.statusText;
      ctx.font = '700 13px "Noto Sans TC", sans-serif';
      const bw = Math.max(96, ctx.measureText(badgeText).width + 24);
      const bx = innerX + innerW - 24 - bw;
      ctx.fillStyle = item.status === 'partial' ? '#C99132' : '#C4533C';
      drawRoundedRect(ctx, bx, cy - 18, bw, 26, 13);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(badgeText, bx + 12, cy - 1);

      // Dashed row line
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = '#DDD5C5';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(innerX + 26, cy + 12);
      ctx.lineTo(innerX + innerW - 24, cy + 12);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 6. Auto-checked stocked items
  if (stocked.length > 0) {
    cy += 42;
    ctx.fillStyle = '#4B745D';
    ctx.font = '700 16px "Noto Serif TC", serif';
    ctx.fillText(`✓ 冰箱已有（自動打勾・${stocked.length} 項）`, innerX + 24, cy);
    cy += 26;

    ctx.fillStyle = '#5D6E64';
    ctx.font = '500 14px "Noto Sans TC", sans-serif';
    for (let i = 0; i < stocked.length; i += 2) {
      const a = stocked[i];
      const b = stocked[i + 1];
      ctx.fillText(`☑ ${a.emoji} ${a.name}（${a.requiredLabel}）`, innerX + 28, cy);
      if (b) {
        ctx.fillText(`☑ ${b.emoji} ${b.name}（${b.requiredLabel}）`, innerX + innerW / 2 + 6, cy);
      }
      cy += 30;
    }
  }

  // Footer note inside card
  ctx.fillStyle = '#768390';
  ctx.font = '400 12px "Noto Sans TC", sans-serif';
  ctx.fillText('昭和の台所｜溫暖家常料理手帳・可存手機相簿或列印攜帶採買', innerX + 24, innerY + innerH - 16);

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
