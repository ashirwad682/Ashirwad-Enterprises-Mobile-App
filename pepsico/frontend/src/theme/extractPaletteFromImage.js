export async function extractPaletteFromImage(imageUrl, colorCount = 5) {
  return new Promise((resolve, reject) => {
    const img = new window.Image();

    // Only set crossOrigin if loading from an external domain to match preload credentials mode
    if (typeof imageUrl === 'string' && (imageUrl.startsWith('http://') || imageUrl.startsWith('https://'))) {
      try {
        const urlObj = new URL(imageUrl, window.location.href);
        if (urlObj.origin !== window.location.origin) {
          img.crossOrigin = 'Anonymous';
        }
      } catch (_) {
        img.crossOrigin = 'Anonymous';
      }
    }

    img.src = imageUrl;

    img.onload = () => {
      try {
        const palette = getDominantColors(img, colorCount);
        if (palette && palette.length > 0) {
          resolve(palette);
        } else {
          reject(new Error('Could not extract valid palette'));
        }
      } catch (e) {
        reject(e);
      }
    };

    img.onerror = () => reject(new Error(`Failed to load image at ${imageUrl}`));
  });
}

/**
 * Extracts dominant RGB colors using HTML5 Canvas pixel sampling and color quantization.
 */
function getDominantColors(img, maxColors = 5) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  const width = 64;
  const height = 64;
  canvas.width = width;
  canvas.height = height;

  ctx.drawImage(img, 0, 0, width, height);
  const imgData = ctx.getImageData(0, 0, width, height).data;

  const colorCounts = {};
  const QUANT_STEP = 16;

  for (let i = 0; i < imgData.length; i += 4) {
    const r = imgData[i];
    const g = imgData[i + 1];
    const b = imgData[i + 2];
    const a = imgData[i + 3];

    // Ignore transparent or near-transparent pixels
    if (a < 128) continue;

    const qR = Math.floor(r / QUANT_STEP) * QUANT_STEP;
    const qG = Math.floor(g / QUANT_STEP) * QUANT_STEP;
    const qB = Math.floor(b / QUANT_STEP) * QUANT_STEP;

    const key = `${qR},${qG},${qB}`;
    colorCounts[key] = (colorCounts[key] || 0) + 1;
  }

  const sortedColors = Object.entries(colorCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([key]) => {
      const [r, g, b] = key.split(',').map(Number);
      return rgbToHex(r, g, b);
    });

  const distinctColors = [];
  for (const hex of sortedColors) {
    if (distinctColors.length >= maxColors) break;
    const isTooSimilar = distinctColors.some(existing => colorDistance(existing, hex) < 40);
    if (!isTooSimilar) {
      distinctColors.push(hex);
    }
  }

  while (distinctColors.length < maxColors && sortedColors.length > distinctColors.length) {
    distinctColors.push(sortedColors[distinctColors.length]);
  }

  return distinctColors;
}

function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map(x => {
    const hex = Math.min(255, Math.max(0, x)).toString(16);
    return hex.length === 1 ? '0' + hex : hex;
  }).join('');
}

function colorDistance(hex1, hex2) {
  const r1 = parseInt(hex1.substring(1, 3), 16);
  const g1 = parseInt(hex1.substring(3, 5), 16);
  const b1 = parseInt(hex1.substring(5, 7), 16);
  const r2 = parseInt(hex2.substring(1, 3), 16);
  const g2 = parseInt(hex2.substring(3, 5), 16);
  const b2 = parseInt(hex2.substring(5, 7), 16);

  return Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);
}
