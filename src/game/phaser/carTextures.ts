import { CarShape, CarSkinId } from '../types';

export function drawCarOnCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  shape: CarShape,
  bodyColor: string,
  accentColor: string,
  skin: CarSkinId,
  specialLivery?: 'yt' | 'owner'
): void {
  ctx.save();
  ctx.translate(w / 2, h / 2);

  // Drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  ctx.beginPath();
  ctx.roundRect(-w * 0.42, -h * 0.36 + 3, w * 0.84, h * 0.72, 7);
  ctx.fill();

  const carLen = w * 0.78;
  const carWid = h * 0.66;
  const x0 = -carLen / 2;
  const y0 = -carWid / 2;

  // Wheels (4 corners)
  ctx.fillStyle = '#0f172a';
  const wheelW = shape === 'formula' ? 11 : 9;
  const wheelH = shape === 'truck' || shape === 'buggy' ? 6 : 4.5;
  const wheelPositions = [
    [x0 + 5, y0 - 2],
    [x0 + carLen - wheelW - 5, y0 - 2],
    [x0 + 5, y0 + carWid - wheelH + 2],
    [x0 + carLen - wheelW - 5, y0 + carWid - wheelH + 2],
  ];
  for (const [wx, wy] of wheelPositions) {
    ctx.beginPath();
    ctx.roundRect(wx, wy, wheelW, wheelH, 1.5);
    ctx.fill();
  }

  // Main chassis silhouette by car shape (pointing RIGHT: +X is front)
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = specialLivery === 'owner' ? '#FACC15' : '#090d16';
  ctx.fillStyle = specialLivery === 'yt' ? '#EF4444' : bodyColor;

  ctx.beginPath();
  if (shape === 'formula') {
    ctx.moveTo(x0, y0 + 4);
    ctx.lineTo(x0 + carLen * 0.55, y0 + 2);
    ctx.lineTo(x0 + carLen, y0 + carWid * 0.32);
    ctx.lineTo(x0 + carLen, y0 + carWid * 0.68);
    ctx.lineTo(x0 + carLen * 0.55, y0 + carWid - 2);
    ctx.lineTo(x0, y0 + carWid - 4);
    ctx.closePath();
  } else if (shape === 'cyber' || shape === 'hyper') {
    ctx.moveTo(x0 + 2, y0 + 2);
    ctx.lineTo(x0 + carLen * 0.72, y0);
    ctx.lineTo(x0 + carLen, y0 + carWid * 0.24);
    ctx.lineTo(x0 + carLen, y0 + carWid * 0.76);
    ctx.lineTo(x0 + carLen * 0.72, y0 + carWid);
    ctx.lineTo(x0 + 2, y0 + carWid - 2);
    ctx.closePath();
  } else if (shape === 'buggy') {
    ctx.roundRect(x0 + 3, y0 + 3, carLen - 6, carWid - 6, 8);
  } else if (shape === 'truck') {
    ctx.roundRect(x0, y0 - 1, carLen, carWid + 2, 4);
  } else {
    ctx.roundRect(x0, y0, carLen, carWid, 7);
  }
  ctx.fill();

  // Clip interior skins inside chassis
  ctx.save();
  ctx.clip();

  if (specialLivery === 'yt') {
    // Signature Red & White YouTuber livery
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x0, -carWid * 0.2, carLen, carWid * 0.4);
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(x0, -carWid * 0.14, carLen, carWid * 0.28);
    // Bold white hood chevron
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(x0 + carLen * 0.68, -carWid * 0.48);
    ctx.lineTo(x0 + carLen, -carWid * 0.18);
    ctx.lineTo(x0 + carLen, carWid * 0.18);
    ctx.lineTo(x0 + carLen * 0.68, carWid * 0.48);
    ctx.lineTo(x0 + carLen * 0.58, carWid * 0.48);
    ctx.lineTo(x0 + carLen * 0.85, 0);
    ctx.lineTo(x0 + carLen * 0.58, -carWid * 0.48);
    ctx.closePath();
    ctx.fill();
  } else if (specialLivery === 'owner') {
    // Vibrant prismatic shine for Owner cars
    const grad = ctx.createLinearGradient(x0, y0, x0 + carLen, y0 + carWid);
    grad.addColorStop(0, 'rgba(250, 204, 21, 0.42)');
    grad.addColorStop(0.5, 'rgba(236, 72, 153, 0.28)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0.35)');
    ctx.fillStyle = grad;
    ctx.fillRect(x0, y0, carLen, carWid);
  }

  if (skin === 'racing_stripes') {
    ctx.fillStyle = accentColor;
    ctx.fillRect(x0, -4.5, carLen, 3);
    ctx.fillRect(x0, 1.5, carLen, 3);
  } else if (skin === 'flames') {
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.moveTo(x0 + carLen, y0);
    ctx.lineTo(x0 + carLen * 0.35, y0 + carWid * 0.25);
    ctx.lineTo(x0 + carLen * 0.6, y0 + carWid * 0.5);
    ctx.lineTo(x0 + carLen * 0.3, y0 + carWid * 0.75);
    ctx.lineTo(x0 + carLen, y0 + carWid);
    ctx.closePath();
    ctx.fill();
  } else if (skin === 'carbon') {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    for (let cx = x0; cx < x0 + carLen; cx += 6) {
      for (let cy = y0; cy < y0 + carWid; cy += 6) {
        if ((Math.floor(cx / 6) + Math.floor(cy / 6)) % 2 === 0) {
          ctx.fillRect(cx, cy, 3, 3);
        }
      }
    }
  } else if (skin === 'neon_grid') {
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 2;
    ctx.strokeRect(x0 + 3, y0 + 3, carLen - 6, carWid - 6);
  } else if (skin === 'gold_chrome') {
    const grad = ctx.createLinearGradient(x0, y0, x0 + carLen, y0 + carWid);
    grad.addColorStop(0, 'rgba(250, 204, 21, 0.5)');
    grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.45)');
    grad.addColorStop(1, 'rgba(217, 119, 6, 0.55)');
    ctx.fillStyle = grad;
    ctx.fillRect(x0, y0, carLen, carWid);
  }

  // Windshield & cabin
  ctx.fillStyle = '#0f172a';
  const cabX = shape === 'truck' ? x0 + carLen * 0.38 : x0 + carLen * 0.24;
  const cabW = shape === 'formula' ? carLen * 0.28 : carLen * 0.44;
  ctx.beginPath();
  ctx.roundRect(cabX, y0 + 4, cabW, carWid - 8, 4);
  ctx.fill();

  // Glass reflection
  ctx.fillStyle = 'rgba(186, 230, 253, 0.45)';
  ctx.beginPath();
  ctx.roundRect(cabX + cabW * 0.55, y0 + 5.5, cabW * 0.36, carWid - 11, 2);
  ctx.fill();

  // Crisp white play triangle emblem on the roof of Creator YT-R
  if (specialLivery === 'yt') {
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.roundRect(cabX + 2, -4.5, 11, 9, 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(cabX + 5.5, -2.8);
    ctx.lineTo(cabX + 10.2, 0);
    ctx.lineTo(cabX + 5.5, 2.8);
    ctx.closePath();
    ctx.fill();
  }

  // Rear wing / spoiler for sports & prototype cars
  if (shape !== 'buggy' && shape !== 'truck') {
    ctx.fillStyle = '#090d16';
    ctx.fillRect(x0 + 1, y0 + 1, 5, carWid - 2);
    ctx.fillStyle = specialLivery === 'yt' ? '#FFFFFF' : accentColor;
    ctx.fillRect(x0 + 2, y0 + 3, 2.5, carWid - 6);
  }

  // Headlights & Taillights
  ctx.fillStyle = '#FEF08A';
  ctx.fillRect(x0 + carLen - 3.5, y0 + 3, 3.5, 4);
  ctx.fillRect(x0 + carLen - 3.5, y0 + carWid - 7, 3.5, 4);
  ctx.fillStyle = '#EF4444';
  ctx.fillRect(x0, y0 + 3, 2.5, 4);
  ctx.fillRect(x0, y0 + carWid - 7, 2.5, 4);

  ctx.restore();

  // Final crisp dark outer stroke
  ctx.stroke();
  ctx.restore();
}

export function renderCarPreviewDataUrl(
  shape: CarShape,
  bodyColor: string,
  accentColor: string,
  skin: CarSkinId,
  specialLivery?: 'yt' | 'owner'
): string {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 80;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(2, 2);
    drawCarOnCanvas(ctx, 64, 40, shape, bodyColor, accentColor, skin, specialLivery);
  }
  return canvas.toDataURL();
}

export function registerGameItemTextures(scene: Phaser.Scene): void {
  const createTex = (key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
    if (scene.textures.exists(key)) return;
    const tex = scene.textures.createCanvas(key, w, h);
    if (!tex) return;
    const ctx = tex.getContext();
    draw(ctx);
    tex.refresh();
  };

  // Shiny Gold Coin matching reference screenshot
  createTex('item_coin', 32, 32, (ctx) => {
    ctx.translate(16, 16);
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();

    const grad = ctx.createLinearGradient(-11, -11, 11, 11);
    grad.addColorStop(0, '#FEF08A');
    grad.addColorStop(0.45, '#F59E0B');
    grad.addColorStop(1, '#EA580C');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 8.2, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(-5, -6, 3, 1.5, -0.7, 0, Math.PI * 2);
    ctx.fill();
  });

  // Blue Nitro Tank matching reference screenshot
  createTex('item_nitro', 34, 34, (ctx) => {
    ctx.translate(17, 17);
    ctx.rotate(0.5);
    // Flame
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(-3, -10);
    ctx.lineTo(0, -17);
    ctx.lineTo(3, -10);
    ctx.closePath();
    ctx.fill();

    // Bottle body
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.roundRect(-8, -9, 16, 22, 5);
    ctx.fill();

    const grad = ctx.createLinearGradient(-6, 0, 6, 0);
    grad.addColorStop(0, '#38BDF8');
    grad.addColorStop(0.5, '#2563EB');
    grad.addColorStop(1, '#1E3A8A');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(-6.5, -7.5, 13, 19, 4);
    ctx.fill();

    // Mini gauge
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.arc(3, -5, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  });

  // Magnet
  createTex('item_magnet', 32, 32, (ctx) => {
    ctx.translate(16, 16);
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(0, 1, 6.5, Math.PI, 0, false);
    ctx.stroke();
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(-8.8, 1, 4.5, 5);
    ctx.fillRect(4.3, 1, 4.5, 5);
  });

  // Shield
  createTex('item_shield', 32, 32, (ctx) => {
    ctx.translate(16, 16);
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#06B6D4';
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(9, -6);
    ctx.lineTo(7, 4);
    ctx.lineTo(0, 11);
    ctx.lineTo(-7, 4);
    ctx.lineTo(-9, -6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ECFEFF';
    ctx.beginPath();
    ctx.arc(0, -1, 3, 0, Math.PI * 2);
    ctx.fill();
  });

  // Repair Kit
  createTex('item_repair', 32, 32, (ctx) => {
    ctx.translate(16, 16);
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.roundRect(-13, -11, 26, 22, 5);
    ctx.fill();
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.roundRect(-11, -9, 22, 18, 4);
    ctx.fill();
    ctx.fillStyle = '#10B981';
    ctx.fillRect(-2.5, -6, 5, 12);
    ctx.fillRect(-6, -2.5, 12, 5);
  });

  // Mystery Box
  createTex('item_mystery', 32, 32, (ctx) => {
    ctx.translate(16, 16);
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.roundRect(-13, -13, 26, 26, 5);
    ctx.fill();
    ctx.fillStyle = '#8B5CF6';
    ctx.beginPath();
    ctx.roundRect(-11, -11, 22, 22, 4);
    ctx.fill();
    ctx.fillStyle = '#FDE047';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 1);
  });

  // Jump Ramp
  createTex('item_ramp', 46, 36, (ctx) => {
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, 46, 36);
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(2, 2, 42, 32);
    ctx.fillStyle = '#090d16';
    for (let x = 8; x < 40; x += 13) {
      ctx.beginPath();
      ctx.moveTo(x, 6);
      ctx.lineTo(x + 8, 18);
      ctx.lineTo(x, 30);
      ctx.lineTo(x - 4, 30);
      ctx.lineTo(x + 4, 18);
      ctx.lineTo(x - 4, 6);
      ctx.closePath();
      ctx.fill();
    }
  });

  // Oil Spill
  createTex('hazard_oil', 44, 34, (ctx) => {
    ctx.translate(22, 17);
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.ellipse(0, 0, 19, 13, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1E1B4B';
    ctx.beginPath();
    ctx.ellipse(-3, -2, 11, 7, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.beginPath();
    ctx.ellipse(4, 3, 6, 3, -0.3, 0, Math.PI * 2);
    ctx.fill();
  });

  // Road Spikes
  createTex('hazard_spikes', 48, 18, (ctx) => {
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(0, 5, 48, 8);
    ctx.fillStyle = '#E2E8F0';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 1.2;
    for (let x = 4; x < 46; x += 8) {
      ctx.beginPath();
      ctx.moveTo(x, 14);
      ctx.lineTo(x + 3, 2);
      ctx.lineTo(x + 6, 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  });

  // Moving Barrier
  createTex('hazard_barrier', 52, 18, (ctx) => {
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, 52, 18);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#EF4444' : '#FFFFFF';
      ctx.fillRect(2 + i * 9.6, 2, 9.6, 14);
    }
  });

  // Explosive Barrel
  createTex('hazard_barrel', 30, 30, (ctx) => {
    ctx.translate(15, 15);
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(-8, -3, 16, 6);
    ctx.fillStyle = '#090d16';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 0.5);
  });

  // Rock Hazard
  createTex('hazard_rock', 34, 34, (ctx) => {
    ctx.translate(17, 17);
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.moveTo(-12, -5);
    ctx.lineTo(0, -14);
    ctx.lineTo(13, -4);
    ctx.lineTo(11, 11);
    ctx.lineTo(-8, 13);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#78716C';
    ctx.beginPath();
    ctx.moveTo(-10, -4);
    ctx.lineTo(0, -11);
    ctx.lineTo(10, -3);
    ctx.lineTo(8, 9);
    ctx.lineTo(-6, 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#A8A29E';
    ctx.beginPath();
    ctx.arc(-2, -3, 4, 0, Math.PI * 2);
    ctx.fill();
  });

  // Particle soft dot
  createTex('particle_dot', 16, 16, (ctx) => {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(8, 8, 7, 0, Math.PI * 2);
    ctx.fill();
  });

  // Reusable tire skidmark dot (pooled ring buffer avoids unbounded Graphics lag)
  createTex('skid_dot', 10, 10, (ctx) => {
    ctx.fillStyle = 'rgba(9, 13, 22, 0.34)';
    ctx.beginPath();
    ctx.arc(5, 5, 4.2, 0, Math.PI * 2);
    ctx.fill();
  });
}

export function registerCarTexture(
  scene: Phaser.Scene,
  key: string,
  shape: CarShape,
  bodyColor: string,
  accentColor: string,
  skin: CarSkinId,
  specialLivery?: 'yt' | 'owner'
): void {
  if (scene.textures.exists(key)) {
    scene.textures.remove(key);
  }
  const tex = scene.textures.createCanvas(key, 64, 40);
  if (!tex) return;
  drawCarOnCanvas(tex.getContext(), 64, 40, shape, bodyColor, accentColor, skin, specialLivery);
  tex.refresh();
}
