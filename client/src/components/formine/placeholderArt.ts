import type { GalleryArtwork, GalleryLanguage } from '@/data/formineGalleryData';

/**
 * Gera uma obra de arte conceitual quente em alta resolução (Canvas -> dataURL)
 * para ser exibida tanto na moldura 3D quanto na Linha do Tempo e Lightbox
 * enquanto a fotografia real ainda não é adicionada.
 */
export function generatePlaceholderArtworkCanvas(
  artwork: GalleryArtwork,
  lang: GalleryLanguage = 'pt',
): HTMLCanvasElement {
  const aspect = artwork.width / artwork.height;
  const baseH = 720;
  const width = Math.round(baseH * aspect);
  const height = baseH;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const { skyTop, skyMid, horizon, accent, motif } = artwork.placeholderTheme;

  // 1. Gradiente atmosférico quente (golden hour / gallery warmth)
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, skyTop);
  bg.addColorStop(0.52, skyMid);
  bg.addColorStop(0.84, horizon);
  bg.addColorStop(1, '#261a13');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // 2. Halo solar suave (backlit golden glow)
  const sunX = width * (motif === 'walk' || motif === 'forever' ? 0.5 : motif === 'coffee' ? 0.62 : 0.44);
  const sunY = height * (motif === 'stars' ? 0.28 : 0.56);
  const sunGrad = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, Math.max(width, height) * 0.62);
  sunGrad.addColorStop(0, accent);
  sunGrad.addColorStop(0.28, `${horizon}aa`);
  sunGrad.addColorStop(0.65, `${skyMid}33`);
  sunGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, width, height);

  // 3. Partículas de bokeh cinematográfico
  const seedBase = artwork.id * 73;
  for (let i = 0; i < 24; i++) {
    const px = ((seedBase * (i + 3) * 37) % 1000) / 1000 * width;
    const py = ((seedBase * (i + 7) * 53) % 1000) / 1000 * height * 0.82;
    const r = 4 + ((seedBase + i * 19) % 28);
    const alpha = 0.06 + (((seedBase + i * 11) % 15) / 100);
    const bokeh = ctx.createRadialGradient(px, py, 0, px, py, r);
    bokeh.addColorStop(0, `rgba(255, 240, 205, ${alpha * 1.4})`);
    bokeh.addColorStop(1, 'rgba(255, 220, 165, 0)');
    ctx.fillStyle = bokeh;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Silhuetas artísticas sutis de acordo com o motivo do quadro
  ctx.save();
  ctx.fillStyle = 'rgba(24, 15, 10, 0.72)';

  if (motif === 'stars') {
    // Estrelas finas + silhueta de colina
    for (let s = 0; s < 70; s++) {
      const sx = ((s * 97 + artwork.id * 41) % 1000) / 1000 * width;
      const sy = ((s * 61 + artwork.id * 29) % 1000) / 1000 * height * 0.58;
      const sr = (s % 3 === 0 ? 1.8 : 0.9);
      ctx.fillStyle = `rgba(255, 244, 220, ${0.35 + (s % 6) * 0.1})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(18, 14, 16, 0.85)';
    ctx.beginPath();
    ctx.moveTo(0, height);
    ctx.quadraticCurveTo(width * 0.35, height * 0.68, width, height * 0.82);
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
  } else if (motif === 'city') {
    // Silhueta suave de prédios e reflexo na água
    const horizonY = height * 0.68;
    ctx.fillStyle = 'rgba(28, 20, 17, 0.72)';
    const bars = 12;
    const bw = width / bars;
    for (let b = 0; b < bars; b++) {
      const bh = height * (0.12 + (((b * 31 + artwork.id * 13) % 18) / 100));
      ctx.fillRect(b * bw + 3, horizonY - bh, bw - 5, bh);
    }
    const water = ctx.createLinearGradient(0, horizonY, 0, height);
    water.addColorStop(0, 'rgba(240, 195, 138, 0.45)');
    water.addColorStop(1, 'rgba(20, 14, 12, 0.9)');
    ctx.fillStyle = water;
    ctx.fillRect(0, horizonY, width, height - horizonY);
  } else if (motif === 'ocean' || motif === 'sunset') {
    const horizonY = height * 0.64;
    const sea = ctx.createLinearGradient(0, horizonY, 0, height);
    sea.addColorStop(0, 'rgba(245, 195, 130, 0.55)');
    sea.addColorStop(0.35, 'rgba(95, 58, 40, 0.75)');
    sea.addColorStop(1, 'rgba(20, 14, 11, 0.94)');
    ctx.fillStyle = sea;
    ctx.fillRect(0, horizonY, width, height - horizonY);

    // Reflexo cintilante do sol na água
    for (let w = 0; w < 14; w++) {
      const wy = horizonY + 12 + w * 16;
      const ww = (14 - w) * 14 + 30;
      ctx.fillStyle = `rgba(255, 232, 185, ${0.32 - w * 0.018})`;
      ctx.fillRect(sunX - ww / 2, wy, ww, 3.2);
    }
  } else {
    // Silhueta romântica de duas pessoas em contraluz suave
    const baseY = height * 0.96;
    const cx = width * 0.5;
    const scale = Math.min(width, height) / 720;

    // Solo / horizonte
    ctx.fillStyle = 'rgba(24, 16, 12, 0.55)';
    ctx.fillRect(0, height * 0.74, width, height * 0.26);

    // Duas silhuetas suaves em abraço/proximidade
    ctx.fillStyle = 'rgba(26, 17, 13, 0.82)';
    // Pessoa esquerda
    ctx.beginPath();
    ctx.arc(cx - 46 * scale, height * 0.44, 42 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx - 56 * scale, height * 0.76, 78 * scale, 185 * scale, -0.06, 0, Math.PI * 2);
    ctx.fill();

    // Pessoa direita
    ctx.beginPath();
    ctx.arc(cx + 42 * scale, height * 0.47, 39 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + 52 * scale, height * 0.78, 74 * scale, 178 * scale, 0.08, 0, Math.PI * 2);
    ctx.fill();

    // Contorno quente de luz recortada
    ctx.strokeStyle = 'rgba(255, 224, 172, 0.28)';
    ctx.lineWidth = 3 * scale;
    ctx.beginPath();
    ctx.arc(cx - 46 * scale, height * 0.44, 43 * scale, -1.2, 0.8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + 42 * scale, height * 0.47, 40 * scale, 2.3, 4.3);
    ctx.stroke();
    void baseY;
  }
  ctx.restore();

  // 5. Vinheta cinematográfica suave
  const vig = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    Math.min(width, height) * 0.28,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.76,
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(12, 8, 6, 0.58)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);

  // 6. Moldura editorial minimalista interna + etiqueta discreta indicando slot da foto
  const pad = Math.round(Math.min(width, height) * 0.055);
  ctx.strokeStyle = 'rgba(255, 234, 198, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);

  // Badge central discreto de slot (fácil de saber qual foto enviar!)
  const numStr = String(artwork.id).padStart(2, '0');
  const labelTop = lang === 'pt' ? `FOTO ${numStr}` : `PHOTO ${numStr}`;
  const titleText = artwork.title[lang];

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255, 232, 190, 0.88)';
  ctx.font = `600 ${Math.round(height * 0.036)}px "Inter", system-ui, sans-serif`;
  ctx.fillText(labelTop, width / 2, height - pad * 2.55);

  ctx.fillStyle = 'rgba(255, 248, 236, 0.94)';
  ctx.font = `500 ${Math.round(height * 0.046)}px Georgia, "Times New Roman", serif`;
  ctx.fillText(titleText, width / 2, height - pad * 1.45);

  return canvas;
}

const placeholderCache = new Map<string, string>();

export function getPlaceholderDataUrl(artwork: GalleryArtwork, lang: GalleryLanguage = 'pt'): string {
  const key = `${artwork.id}-${lang}`;
  const cached = placeholderCache.get(key);
  if (cached) return cached;
  const canvas = generatePlaceholderArtworkCanvas(artwork, lang);
  const url = canvas.toDataURL('image/jpeg', 0.9);
  placeholderCache.set(key, url);
  return url;
}

/**
 * Gera a textura da plaquinha dourada de museu abaixo de cada quadro
 */
export function createPlaqueCanvas(title: string, subtitle: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const grad = ctx.createLinearGradient(0, 0, 512, 128);
  grad.addColorStop(0, '#8d6c37');
  grad.addColorStop(0.35, '#c9a362');
  grad.addColorStop(0.65, '#b28c4d');
  grad.addColorStop(1, '#7a5c2c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 128);

  // Riscos sutis de latão escovado
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = 0; y < 128; y += 3) {
    ctx.fillRect(0, y, 512, 1);
  }

  // Borda gravada
  ctx.strokeStyle = 'rgba(35, 22, 10, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 112);

  // Texto gravado escuro
  ctx.textAlign = 'center';
  ctx.fillStyle = '#201509';
  ctx.font = '700 32px Georgia, "Times New Roman", serif';
  ctx.fillText(title.slice(0, 26), 256, 62);

  ctx.fillStyle = 'rgba(32, 21, 9, 0.78)';
  ctx.font = '600 21px "Inter", system-ui, sans-serif';
  ctx.fillText(subtitle.toUpperCase().slice(0, 30), 256, 98);

  return canvas;
}

/**
 * Gera a textura de ardósia / concreto escuro polido do piso do museu
 */
export function createSlateFloorCanvas(): { color: HTMLCanvasElement; roughness: HTMLCanvasElement } {
  const size = 1024;
  const color = document.createElement('canvas');
  color.width = size;
  color.height = size;
  const ctx = color.getContext('2d')!;

  const roughness = document.createElement('canvas');
  roughness.width = size;
  roughness.height = size;
  const rctx = roughness.getContext('2d')!;

  // Base escura quente de ardósia
  ctx.fillStyle = '#181614';
  ctx.fillRect(0, 0, size, size);

  rctx.fillStyle = '#5a5a5a';
  rctx.fillRect(0, 0, size, size);

  // Manchas orgânicas de concreto queimado / mármore escuro
  for (let i = 0; i < 420; i++) {
    const x = ((i * 197) % size);
    const y = ((i * 353) % size);
    const rad = 18 + (i % 72);
    const light = (i % 2 === 0);

    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, light ? 'rgba(62, 56, 50, 0.14)' : 'rgba(8, 7, 6, 0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);

    const rg = rctx.createRadialGradient(x, y, 0, x, y, rad);
    rg.addColorStop(0, light ? 'rgba(135, 135, 135, 0.25)' : 'rgba(42, 42, 42, 0.28)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    rctx.fillStyle = rg;
    rctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  // Juntas sutis de grandes placas de pedra (2x2 no tile)
  ctx.strokeStyle = 'rgba(5, 4, 4, 0.65)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, size / 2 - 3, size / 2 - 3);
  ctx.strokeRect(size / 2 + 1.5, 1.5, size / 2 - 3, size / 2 - 3);
  ctx.strokeRect(1.5, size / 2 + 1.5, size / 2 - 3, size / 2 - 3);
  ctx.strokeRect(size / 2 + 1.5, size / 2 + 1.5, size / 2 - 3, size / 2 - 3);

  rctx.strokeStyle = '#d0d0d0';
  rctx.lineWidth = 4;
  rctx.strokeRect(2, 2, size / 2 - 4, size / 2 - 4);
  rctx.strokeRect(size / 2 + 2, 2, size / 2 - 4, size / 2 - 4);
  rctx.strokeRect(2, size / 2 + 2, size / 2 - 4, size / 2 - 4);
  rctx.strokeRect(size / 2 + 2, size / 2 + 2, size / 2 - 4, size / 2 - 4);

  return { color, roughness };
}

/**
 * Gera textura sutil de gesso/cimento fosco para as paredes da galeria
 */
export function createWallPlasterCanvas(): HTMLCanvasElement {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#252320';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 650; i++) {
    const x = (i * 131) % size;
    const y = (i * 257) % size;
    const r = 6 + (i % 26);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,245,232,0.015)' : 'rgba(0,0,0,0.025)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas;
}

/**
 * Gera halo radial suave para iluminar paredes atrás das obras e fachos
 */
export function createWarmGlowCanvas(innerRgba = 'rgba(255, 224, 174, 0.85)', outerRgba = 'rgba(255, 185, 110, 0)'): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, innerRgba);
  grad.addColorStop(0.45, 'rgba(245, 198, 132, 0.28)');
  grad.addColorStop(1, outerRgba);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}
