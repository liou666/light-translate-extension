export const IMAGE_LIMITS = Object.freeze({
  maxSourceBytes: 12 * 1024 * 1024,
  maxSourcePixels: 64_000_000,
  maxSourceDimension: 65_535,
  maxRenderPixels: 5_000_000,
  maxRenderEdge: 3_072,
  maxSegmentBytes: 5 * 1024 * 1024,
  maxSegments: 12,
});

const SUPPORTED_IMAGE_MIME_TYPES = new Set([
  "image/avif",
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export function normalizeImageMimeType(value) {
  const mimeType = String(value || "").split(";", 1)[0].trim().toLowerCase();
  if (mimeType === "image/jpg" || mimeType === "image/pjpeg") return "image/jpeg";
  return SUPPORTED_IMAGE_MIME_TYPES.has(mimeType) ? mimeType : "";
}

export function normalizeImageDataInput(imageData, declaredMimeType = "") {
  const value = String(imageData || "").trim();
  if (!value) throw createImageError("INVALID_IMAGE_DATA", "图片数据为空。", 400);
  if (value.length > Math.ceil(IMAGE_LIMITS.maxSourceBytes * 4 / 3) + 2_048) {
    throw createImageError("IMAGE_TOO_LARGE", "图片文件过大。", 413);
  }

  let mimeType = normalizeImageMimeType(declaredMimeType);
  let encoded = value;
  if (value.startsWith("data:")) {
    const match = value.match(/^data:([^;,]+);base64,([\s\S]+)$/i);
    if (!match) throw createImageError("INVALID_IMAGE_DATA", "图片数据格式无效。", 400);
    const embeddedMimeType = normalizeImageMimeType(match[1]);
    if (!embeddedMimeType || (mimeType && mimeType !== embeddedMimeType)) {
      throw createImageError("UNSUPPORTED_IMAGE_TYPE", "仅支持 AVIF、PNG、JPEG、WebP 和 GIF 图片。", 415);
    }
    mimeType = embeddedMimeType;
    encoded = match[2];
  }
  if (!mimeType) {
    throw createImageError("UNSUPPORTED_IMAGE_TYPE", "仅支持 AVIF、PNG、JPEG、WebP 和 GIF 图片。", 415);
  }

  encoded = encoded.replace(/\s+/g, "");
  if (!encoded || encoded.length % 4 === 1 || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) {
    throw createImageError("INVALID_IMAGE_DATA", "图片 Base64 数据无效。", 400);
  }
  const padding = encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0;
  const estimatedBytes = Math.floor(encoded.length * 3 / 4) - padding;
  if (estimatedBytes > IMAGE_LIMITS.maxSourceBytes) {
    throw createImageError("IMAGE_TOO_LARGE", "图片文件过大。", 413);
  }

  let binary;
  try {
    binary = atob(encoded);
  } catch {
    throw createImageError("INVALID_IMAGE_DATA", "图片 Base64 数据无效。", 400);
  }
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return { bytes, mimeType };
}

export function bytesToBase64(bytes) {
  const source = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const chunkSize = 0x8000;
  let binary = "";
  for (let offset = 0; offset < source.length; offset += chunkSize) {
    const chunk = source.subarray(offset, Math.min(source.length, offset + chunkSize));
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function inpaintRegionPixels(pixels, imageWidth, imageHeight, rect) {
  const source = pixels instanceof Uint8ClampedArray
    ? new Uint8ClampedArray(pixels)
    : new Uint8ClampedArray(pixels || []);
  const output = pixels instanceof Uint8ClampedArray
    ? pixels
    : new Uint8ClampedArray(pixels || []);
  const bounds = normalizePixelRect(rect, imageWidth, imageHeight);
  if (!bounds || source.length !== imageWidth * imageHeight * 4) return output;

  const { left, top, right, bottom } = bounds;
  const leftSample = Math.max(0, left - 1);
  const rightSample = Math.min(imageWidth - 1, right);
  const topSample = Math.max(0, top - 1);
  const bottomSample = Math.min(imageHeight - 1, bottom);
  const spanX = Math.max(1, right - left);
  const spanY = Math.max(1, bottom - top);

  for (let y = top; y < bottom; y += 1) {
    const verticalProgress = (y - top + 0.5) / spanY;
    for (let x = left; x < right; x += 1) {
      const horizontalProgress = (x - left + 0.5) / spanX;
      const leftPixel = pixelAt(source, imageWidth, leftSample, y);
      const rightPixel = pixelAt(source, imageWidth, rightSample, y);
      const topPixel = pixelAt(source, imageWidth, x, topSample);
      const bottomPixel = pixelAt(source, imageWidth, x, bottomSample);
      const targetIndex = (y * imageWidth + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        const horizontal = mix(leftPixel[channel], rightPixel[channel], horizontalProgress);
        const vertical = mix(topPixel[channel], bottomPixel[channel], verticalProgress);
        output[targetIndex + channel] = Math.round((horizontal + vertical) / 2);
      }
      output[targetIndex + 3] = 255;
    }
  }
  return output;
}

export function estimateImageRegionPalette(pixels, imageWidth, imageHeight, rect) {
  const source = pixels instanceof Uint8ClampedArray
    ? pixels
    : new Uint8ClampedArray(pixels || []);
  const bounds = normalizePixelRect(rect, imageWidth, imageHeight);
  if (!bounds || source.length !== imageWidth * imageHeight * 4) {
    return { backgroundColor: "#ffffff", textColor: "#111111" };
  }

  const { left, top, right, bottom } = bounds;
  const outerLeft = Math.max(0, left - 2);
  const outerRight = Math.min(imageWidth - 1, right + 1);
  const outerTop = Math.max(0, top - 2);
  const outerBottom = Math.min(imageHeight - 1, bottom + 1);
  const samples = [];
  const stepX = Math.max(1, Math.floor((outerRight - outerLeft + 1) / 40));
  const stepY = Math.max(1, Math.floor((outerBottom - outerTop + 1) / 40));

  for (let x = outerLeft; x <= outerRight; x += stepX) {
    samples.push(pixelAt(source, imageWidth, x, outerTop));
    if (outerBottom !== outerTop) samples.push(pixelAt(source, imageWidth, x, outerBottom));
  }
  for (let y = outerTop + stepY; y < outerBottom; y += stepY) {
    samples.push(pixelAt(source, imageWidth, outerLeft, y));
    if (outerRight !== outerLeft) samples.push(pixelAt(source, imageWidth, outerRight, y));
  }

  const channels = [0, 1, 2].map((channel) => median(samples.map((sample) => sample[channel])));
  const backgroundColor = rgbToHex(channels);
  const luminance = (0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]) / 255;
  return {
    backgroundColor,
    textColor: luminance > 0.54 ? "#111111" : "#ffffff",
  };
}

export function buildTextRemovalOverlay(
  pixels,
  imageWidth,
  imageHeight,
  rect,
  backgroundColor,
  textColor,
  dilationRadius = 1,
) {
  const source = pixels instanceof Uint8ClampedArray
    ? pixels
    : new Uint8ClampedArray(pixels || []);
  const bounds = normalizePixelRect(rect, imageWidth, imageHeight);
  const background = parseHexColor(backgroundColor);
  const foreground = parseHexColor(textColor);
  const overlay = new Uint8ClampedArray(source.length);
  if (!bounds || !background || !foreground || source.length !== imageWidth * imageHeight * 4) {
    return { pixels: overlay, maskedPixels: 0 };
  }

  const colorContrast = colorDistance(background, foreground);
  if (colorContrast < 80) return { pixels: overlay, maskedPixels: 0 };
  const candidates = new Uint8Array(imageWidth * imageHeight);
  const { left, top, right, bottom } = bounds;
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const pixel = pixelAt(source, imageWidth, x, y);
      const distanceFromBackground = colorDistance(pixel, background);
      const distanceFromText = colorDistance(pixel, foreground);
      if (
        distanceFromBackground >= Math.max(20, colorContrast * 0.16)
        && distanceFromText <= Math.min(distanceFromBackground * 0.92, colorContrast * 0.72)
      ) {
        candidates[y * imageWidth + x] = 1;
      }
    }
  }

  const retained = removeBoundaryStructures(candidates, imageWidth, imageHeight, bounds);
  const radius = Math.max(0, Math.min(8, Math.round(Number(dilationRadius) || 0)));
  const mask = radius ? dilateMask(retained, imageWidth, imageHeight, bounds, radius) : retained;
  const protectedEdges = new Uint8Array(candidates.length);
  protectBoundaryEdgeBands(candidates, protectedEdges, imageWidth, bounds);
  const modelCandidates = new Uint8Array(candidates);
  for (let index = 0; index < modelCandidates.length; index += 1) {
    if (protectedEdges[index]) modelCandidates[index] = 0;
  }
  const modelRadius = Math.min(8, radius + 2);
  const modelMask = modelRadius
    ? dilateMask(modelCandidates, imageWidth, imageHeight, bounds, modelRadius)
    : modelCandidates;
  for (let index = 0; index < modelMask.length; index += 1) {
    if (protectedEdges[index]) modelMask[index] = 0;
  }
  const retainedCandidatePixels = countMaskPixels(retained, bounds, imageWidth);
  const modelCandidatePixels = countMaskPixels(modelCandidates, bounds, imageWidth);
  const localMaskedPixels = countMaskPixels(mask, bounds, imageWidth);
  const modelMaskedPixels = countMaskPixels(modelMask, bounds, imageWidth);
  const detailScore = measureImageDetail(source, modelMask, imageWidth, bounds);
  const needsModel = (
    modelCandidatePixels >= 8
    && retainedCandidatePixels === 0
  ) || modelCandidatePixels > Math.max(
    retainedCandidatePixels * 1.35,
    retainedCandidatePixels + 300,
  );
  let repaired = reconstructMaskedPixels(source, mask, imageWidth, imageHeight, bounds);
  if (repaired && detailScore >= 7) {
    repaired = reconstructRepeatingTexture(
      source,
      mask,
      imageWidth,
      imageHeight,
      bounds,
      repaired,
    );
  }
  if (!repaired) {
    return {
      pixels: overlay,
      maskedPixels: 0,
      modelMask,
      modelMaskedPixels,
      detailScore,
      needsModel,
    };
  }
  let maskedPixels = 0;
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      if (!mask[y * imageWidth + x]) continue;
      const index = (y * imageWidth + x) * 4;
      overlay[index] = repaired[index];
      overlay[index + 1] = repaired[index + 1];
      overlay[index + 2] = repaired[index + 2];
      overlay[index + 3] = 255;
      maskedPixels += 1;
    }
  }
  return {
    pixels: overlay,
    maskedPixels,
    modelMask,
    modelMaskedPixels,
    detailScore,
    needsModel,
  };
}

export function normalizeRemoteImageUrl(value, senderUrl = "") {
  let url;
  try {
    url = new URL(String(value || ""));
  } catch {
    throw createImageError("INVALID_IMAGE_URL", "图片地址无效。", 400);
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw createImageError("INVALID_IMAGE_URL", "只允许读取 HTTP 或 HTTPS 图片。", 400);
  }
  url.hash = "";

  const sender = parseHttpUrl(senderUrl);
  if (isPrivateHostname(url.hostname) && sender?.hostname !== url.hostname) {
    throw createImageError("IMAGE_URL_NOT_ALLOWED", "不允许跨站读取本地网络图片。", 403);
  }
  return url;
}

export function planImageSegments(widthValue, heightValue, mangaSegmentation = false) {
  const width = Number(widthValue);
  const height = Number(heightValue);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw createImageError("INVALID_IMAGE_DATA", "无法读取图片尺寸。", 400);
  }
  if (width > IMAGE_LIMITS.maxSourceDimension || height > IMAGE_LIMITS.maxSourceDimension
    || width * height > IMAGE_LIMITS.maxSourcePixels) {
    throw createImageError("IMAGE_TOO_LARGE", "图片尺寸或像素数量过大。", 413);
  }

  const shouldSegment = mangaSegmentation === true
    && height > Math.max(3_600, Math.round(width * 2));
  if (!shouldSegment) {
    return [buildSegment(0, height, width, height, 0, 1)];
  }

  const segmentHeight = Math.max(1_200, Math.round(width * 1.6));
  const overlap = Math.min(256, Math.max(48, Math.round(width * 0.08)));
  const stride = segmentHeight - overlap;
  const count = Math.ceil((height - overlap) / stride);
  if (count > IMAGE_LIMITS.maxSegments) {
    throw createImageError("IMAGE_TOO_LARGE", "长图需要的识别分片过多，请截取后重试。", 413);
  }

  const segments = [];
  for (let index = 0; index < count; index += 1) {
    const top = index * stride;
    const currentHeight = Math.min(segmentHeight, height - top);
    if (currentHeight <= 0) break;
    segments.push(buildSegment(top, currentHeight, width, height, index, count));
  }
  return segments;
}

export function mergeSegmentRegions(segmentResults, imageWidth, imageHeight) {
  const width = Number(imageWidth);
  const height = Number(imageHeight);
  if (!(width > 0) || !(height > 0)) return [];

  const merged = [];
  for (const entry of Array.isArray(segmentResults) ? segmentResults : []) {
    const segment = entry?.segment;
    if (!segment || !(segment.height > 0)) continue;
    for (const region of Array.isArray(entry.regions) ? entry.regions : []) {
      const mapped = {
        x: clampUnit(region.x),
        y: clampUnit((segment.top + region.y * segment.height) / height),
        width: clampUnit(region.width),
        height: clampUnit(region.height * segment.height / height),
        source: String(region.source || "").trim(),
        translation: String(region.translation || "").trim(),
        _edgeScore: Math.min(region.y, 1 - region.y - region.height),
      };
      copyRegionPresentation(mapped, region, segment);
      mapped.width = Math.min(mapped.width, 1 - mapped.x);
      mapped.height = Math.min(mapped.height, 1 - mapped.y);
      if (!(mapped.width > 0) || !(mapped.height > 0) || !mapped.translation) continue;

      const duplicateIndex = merged.findIndex((candidate) => isDuplicateRegion(candidate, mapped));
      if (duplicateIndex < 0) merged.push(mapped);
      else if (mapped._edgeScore > merged[duplicateIndex]._edgeScore) merged[duplicateIndex] = mapped;
    }
  }

  return merged
    .sort((left, right) => left.y - right.y || left.x - right.x)
    .map(({ _edgeScore, ...region }) => region);
}

function copyRegionPresentation(target, source, segment) {
  if (typeof source.vertical === "boolean") target.vertical = source.vertical;
  if (Number.isFinite(source.angle)) target.angle = source.angle;
  if (typeof source.backgroundColor === "string" && source.backgroundColor) {
    target.backgroundColor = source.backgroundColor;
  }
  if (typeof source.textColor === "string" && source.textColor) {
    target.textColor = source.textColor;
  }
  if (Number.isFinite(source.fontSize) && source.fontSize > 0) {
    const scale = segment.outputHeight > 0 ? segment.height / segment.outputHeight : 1;
    target.fontSize = Math.round(source.fontSize * scale * 100) / 100;
  }
}

function buildSegment(top, height, width, imageHeight, index, count) {
  const scale = Math.min(
    1,
    IMAGE_LIMITS.maxRenderEdge / width,
    IMAGE_LIMITS.maxRenderEdge / height,
    Math.sqrt(IMAGE_LIMITS.maxRenderPixels / (width * height)),
  );
  return {
    index,
    count,
    top,
    height,
    width,
    imageHeight,
    outputWidth: Math.max(1, Math.round(width * scale)),
    outputHeight: Math.max(1, Math.round(height * scale)),
  };
}

function isDuplicateRegion(left, right) {
  const sameSource = normalizeRegionText(left.source) && normalizeRegionText(left.source) === normalizeRegionText(right.source);
  const sameTranslation = normalizeRegionText(left.translation) === normalizeRegionText(right.translation);
  return (sameSource || sameTranslation) && intersectionOverUnion(left, right) >= 0.2;
}

function intersectionOverUnion(left, right) {
  const x1 = Math.max(left.x, right.x);
  const y1 = Math.max(left.y, right.y);
  const x2 = Math.min(left.x + left.width, right.x + right.width);
  const y2 = Math.min(left.y + left.height, right.y + right.height);
  const intersection = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  if (!intersection) return 0;
  const union = left.width * left.height + right.width * right.height - intersection;
  return union > 0 ? intersection / union : 0;
}

function normalizeRegionText(value) {
  return String(value || "").toLocaleLowerCase().replace(/[\s\p{P}\p{S}]+/gu, "");
}

function normalizePixelRect(rect, imageWidth, imageHeight) {
  const width = Number(imageWidth);
  const height = Number(imageHeight);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) return null;
  const left = Math.max(0, Math.floor(Number(rect?.x) || 0));
  const top = Math.max(0, Math.floor(Number(rect?.y) || 0));
  const right = Math.min(width, Math.ceil(left + (Number(rect?.width) || 0)));
  const bottom = Math.min(height, Math.ceil(top + (Number(rect?.height) || 0)));
  if (right <= left || bottom <= top) return null;
  return { left, top, right, bottom };
}

function pixelAt(pixels, width, x, y) {
  const index = (y * width + x) * 4;
  return [
    pixels[index],
    pixels[index + 1],
    pixels[index + 2],
    pixels[index + 3],
  ];
}

function parseHexColor(value) {
  const color = String(value || "").trim().toLowerCase();
  const match = color.match(/^#([0-9a-f]{6})$/);
  if (!match) return null;
  return [0, 2, 4].map((offset) => Number.parseInt(match[1].slice(offset, offset + 2), 16));
}

function colorDistance(left, right) {
  return Math.sqrt(
    (left[0] - right[0]) ** 2
    + (left[1] - right[1]) ** 2
    + (left[2] - right[2]) ** 2,
  );
}

function removeBoundaryStructures(mask, width, _height, bounds) {
  const output = new Uint8Array(mask);
  const visited = new Uint8Array(mask.length);
  const { left, top, right, bottom } = bounds;
  const stack = [];
  const enqueueBoundary = (x, y) => {
    const index = y * width + x;
    if (output[index] && !visited[index]) stack.push(index);
  };
  for (let x = left; x < right; x += 1) {
    enqueueBoundary(x, top);
    enqueueBoundary(x, bottom - 1);
  }
  for (let y = top + 1; y < bottom - 1; y += 1) {
    enqueueBoundary(left, y);
    enqueueBoundary(right - 1, y);
  }

  while (stack.length) {
    const index = stack.pop();
    if (visited[index]) continue;
    visited[index] = 1;
    output[index] = 0;
    const x = index % width;
    const y = Math.floor(index / width);
    if (x > left) enqueueBoundary(x - 1, y);
    if (x + 1 < right) enqueueBoundary(x + 1, y);
    if (y > top) enqueueBoundary(x, y - 1);
    if (y + 1 < bottom) enqueueBoundary(x, y + 1);
  }
  return output;
}

function protectBoundaryEdgeBands(mask, protectedMask, width, bounds) {
  const connected = new Uint8Array(mask.length);
  const queue = [];
  const enqueue = (x, y) => {
    const index = y * width + x;
    if (!mask[index] || connected[index]) return;
    connected[index] = 1;
    queue.push(index);
  };
  for (let x = bounds.left; x < bounds.right; x += 1) {
    enqueue(x, bounds.top);
    enqueue(x, bounds.bottom - 1);
  }
  for (let y = bounds.top + 1; y < bounds.bottom - 1; y += 1) {
    enqueue(bounds.left, y);
    enqueue(bounds.right - 1, y);
  }
  for (let offset = 0; offset < queue.length; offset += 1) {
    const index = queue[offset];
    const x = index % width;
    const y = Math.floor(index / width);
    forEachNeighbor(x, y, width, Number.MAX_SAFE_INTEGER, (neighbor) => {
      const neighborX = neighbor % width;
      const neighborY = Math.floor(neighbor / width);
      if (
        neighborX < bounds.left || neighborX >= bounds.right
        || neighborY < bounds.top || neighborY >= bounds.bottom
        || !mask[neighbor] || connected[neighbor]
      ) return;
      connected[neighbor] = 1;
      queue.push(neighbor);
    });
  }

  const bandX = Math.max(2, Math.round((bounds.right - bounds.left) * 0.045));
  const bandY = Math.max(2, Math.round((bounds.bottom - bounds.top) * 0.08));
  for (const index of queue) {
    const x = index % width;
    const y = Math.floor(index / width);
    if (
      x < bounds.left + bandX || x >= bounds.right - bandX
      || y < bounds.top + bandY || y >= bounds.bottom - bandY
    ) {
      protectedMask[index] = 1;
    }
  }
}

function countMaskPixels(mask, bounds, width) {
  let count = 0;
  for (let y = bounds.top; y < bounds.bottom; y += 1) {
    for (let x = bounds.left; x < bounds.right; x += 1) {
      if (mask[y * width + x]) count += 1;
    }
  }
  return count;
}

function measureImageDetail(pixels, mask, width, bounds) {
  let totalDifference = 0;
  let samples = 0;
  for (let y = bounds.top; y < bounds.bottom; y += 2) {
    for (let x = bounds.left; x < bounds.right; x += 2) {
      const index = y * width + x;
      if (mask[index]) continue;
      const luminance = pixelLuminance(pixels, index * 4);
      if (x + 2 < bounds.right && !mask[index + 2]) {
        totalDifference += Math.abs(luminance - pixelLuminance(pixels, (index + 2) * 4));
        samples += 1;
      }
      if (y + 2 < bounds.bottom && !mask[index + width * 2]) {
        totalDifference += Math.abs(
          luminance - pixelLuminance(pixels, (index + width * 2) * 4),
        );
        samples += 1;
      }
    }
  }
  return samples ? totalDifference / samples : 0;
}

function pixelLuminance(pixels, index) {
  return pixels[index] * 0.2126 + pixels[index + 1] * 0.7152 + pixels[index + 2] * 0.0722;
}

function dilateMask(mask, width, height, bounds, radius) {
  const output = new Uint8Array(mask);
  const { left, top, right, bottom } = bounds;
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      if (!mask[y * width + x]) continue;
      for (let offsetY = -radius; offsetY <= radius; offsetY += 1) {
        const targetY = y + offsetY;
        if (targetY < top || targetY >= bottom || targetY < 0 || targetY >= height) continue;
        const remaining = Math.floor(Math.sqrt(radius ** 2 - offsetY ** 2));
        for (let offsetX = -remaining; offsetX <= remaining; offsetX += 1) {
          const targetX = x + offsetX;
          if (targetX < left || targetX >= right || targetX < 0 || targetX >= width) continue;
          output[targetY * width + targetX] = 1;
        }
      }
    }
  }
  return output;
}

function reconstructMaskedPixels(source, mask, width, height, bounds) {
  const maskIndices = [];
  const unresolved = new Uint8Array(mask);
  const work = new Float32Array(source);
  const { left, top, right, bottom } = bounds;
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const index = y * width + x;
      if (mask[index]) maskIndices.push(index);
    }
  }
  if (!maskIndices.length) return null;

  let unresolvedCount = maskIndices.length;
  while (unresolvedCount) {
    const stagedIndices = [];
    const stagedColors = [];
    for (const index of maskIndices) {
      if (!unresolved[index]) continue;
      const x = index % width;
      const y = Math.floor(index / width);
      const sums = [0, 0, 0];
      let sampleCount = 0;
      forEachNeighbor(x, y, width, height, (neighborIndex) => {
        if (unresolved[neighborIndex]) return;
        const pixelIndex = neighborIndex * 4;
        sums[0] += work[pixelIndex];
        sums[1] += work[pixelIndex + 1];
        sums[2] += work[pixelIndex + 2];
        sampleCount += 1;
      });
      if (!sampleCount) continue;
      stagedIndices.push(index);
      stagedColors.push(
        sums[0] / sampleCount,
        sums[1] / sampleCount,
        sums[2] / sampleCount,
      );
    }
    if (!stagedIndices.length) return null;
    for (let offset = 0; offset < stagedIndices.length; offset += 1) {
      const index = stagedIndices[offset];
      const pixelIndex = index * 4;
      work[pixelIndex] = stagedColors[offset * 3];
      work[pixelIndex + 1] = stagedColors[offset * 3 + 1];
      work[pixelIndex + 2] = stagedColors[offset * 3 + 2];
      unresolved[index] = 0;
    }
    unresolvedCount -= stagedIndices.length;
  }

  const nextColors = new Float32Array(maskIndices.length * 3);
  for (let pass = 0; pass < 8; pass += 1) {
    for (let offset = 0; offset < maskIndices.length; offset += 1) {
      const index = maskIndices[offset];
      const x = index % width;
      const y = Math.floor(index / width);
      const sums = [0, 0, 0];
      let sampleCount = 0;
      forEachNeighbor(x, y, width, height, (neighborIndex) => {
        const pixelIndex = neighborIndex * 4;
        sums[0] += work[pixelIndex];
        sums[1] += work[pixelIndex + 1];
        sums[2] += work[pixelIndex + 2];
        sampleCount += 1;
      });
      nextColors[offset * 3] = sums[0] / sampleCount;
      nextColors[offset * 3 + 1] = sums[1] / sampleCount;
      nextColors[offset * 3 + 2] = sums[2] / sampleCount;
    }
    for (let offset = 0; offset < maskIndices.length; offset += 1) {
      const pixelIndex = maskIndices[offset] * 4;
      work[pixelIndex] = nextColors[offset * 3];
      work[pixelIndex + 1] = nextColors[offset * 3 + 1];
      work[pixelIndex + 2] = nextColors[offset * 3 + 2];
    }
  }
  return work;
}

function reconstructRepeatingTexture(source, mask, width, height, bounds, fallback) {
  const ring = dilateMask(mask, width, height, bounds, 3);
  const ringIndices = [];
  for (let y = bounds.top; y < bounds.bottom; y += 1) {
    for (let x = bounds.left; x < bounds.right; x += 1) {
      const index = y * width + x;
      if (ring[index] && !mask[index]) ringIndices.push(index);
    }
  }
  if (ringIndices.length < 24) return fallback;

  const sampleStep = Math.max(1, Math.ceil(ringIndices.length / 320));
  const samples = ringIndices.filter((_, index) => index % sampleStep === 0);
  const searchRadius = Math.min(
    32,
    Math.max(8, Math.floor(Math.min(bounds.right - bounds.left, bounds.bottom - bounds.top) * 0.4)),
  );
  let bestOffset = null;
  let bestCost = Number.POSITIVE_INFINITY;

  for (let offsetY = -searchRadius; offsetY <= searchRadius; offsetY += 1) {
    for (let offsetX = -searchRadius; offsetX <= searchRadius; offsetX += 1) {
      if (Math.hypot(offsetX, offsetY) < 4) continue;
      let difference = 0;
      let compared = 0;
      for (const index of samples) {
        const x = index % width;
        const y = Math.floor(index / width);
        const sourceX = x + offsetX;
        const sourceY = y + offsetY;
        if (sourceX < 0 || sourceX >= width || sourceY < 0 || sourceY >= height) continue;
        const sourceIndex = sourceY * width + sourceX;
        if (mask[sourceIndex]) continue;
        const pixelIndex = index * 4;
        const candidateIndex = sourceIndex * 4;
        difference += (
          Math.abs(source[pixelIndex] - source[candidateIndex])
          + Math.abs(source[pixelIndex + 1] - source[candidateIndex + 1])
          + Math.abs(source[pixelIndex + 2] - source[candidateIndex + 2])
        ) / 3;
        compared += 1;
      }
      if (compared < samples.length * 0.7) continue;
      const cost = difference / compared + Math.hypot(offsetX, offsetY) * 0.015;
      if (cost >= bestCost) continue;
      bestCost = cost;
      bestOffset = { x: offsetX, y: offsetY };
    }
  }

  if (!bestOffset || bestCost > 10) return fallback;
  const usableOffsets = [
    bestOffset,
    { x: -bestOffset.x, y: -bestOffset.y },
  ];
  const output = new Float32Array(fallback);
  for (let y = bounds.top; y < bounds.bottom; y += 1) {
    for (let x = bounds.left; x < bounds.right; x += 1) {
      const index = y * width + x;
      if (!mask[index]) continue;
      for (const offset of usableOffsets) {
        const sourceX = x + offset.x;
        const sourceY = y + offset.y;
        if (sourceX < 0 || sourceX >= width || sourceY < 0 || sourceY >= height) continue;
        const sourceIndex = sourceY * width + sourceX;
        if (mask[sourceIndex]) continue;
        const pixelIndex = index * 4;
        const candidateIndex = sourceIndex * 4;
        output[pixelIndex] = source[candidateIndex];
        output[pixelIndex + 1] = source[candidateIndex + 1];
        output[pixelIndex + 2] = source[candidateIndex + 2];
        break;
      }
    }
  }
  return output;
}

function forEachNeighbor(x, y, width, height, visit) {
  for (let offsetY = -1; offsetY <= 1; offsetY += 1) {
    const neighborY = y + offsetY;
    if (neighborY < 0 || neighborY >= height) continue;
    for (let offsetX = -1; offsetX <= 1; offsetX += 1) {
      if (!offsetX && !offsetY) continue;
      const neighborX = x + offsetX;
      if (neighborX < 0 || neighborX >= width) continue;
      visit(neighborY * width + neighborX);
    }
  }
}

function mix(start, end, progress) {
  return start + (end - start) * Math.min(1, Math.max(0, progress));
}

function median(values) {
  if (!values.length) return 255;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2) return sorted[middle];
  return Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

function rgbToHex(channels) {
  return `#${channels.map((value) => (
    Math.min(255, Math.max(0, Math.round(value))).toString(16).padStart(2, "0")
  )).join("")}`;
}

function parseHttpUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return ["http:", "https:"].includes(url.protocol) ? url : null;
  } catch {
    return null;
  }
}

function isPrivateHostname(value) {
  const hostname = String(value || "").replace(/^\[|\]$/g, "").toLowerCase();
  if (!hostname) return true;
  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local")) return true;
  if (hostname.includes(":")) {
    if (hostname.includes("::ffff:")) return true;
    const firstGroup = hostname.split(":", 1)[0];
    return hostname === "::" || hostname === "::1"
      || firstGroup.startsWith("fc") || firstGroup.startsWith("fd")
      || ["fe8", "fe9", "fea", "feb"].some((prefix) => firstGroup.startsWith(prefix));
  }
  const octets = hostname.split(".").map(Number);
  if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) return false;
  const [first, second] = octets;
  return first === 0 || first === 10 || first === 127 || first >= 224
    || (first === 100 && second >= 64 && second <= 127)
    || (first === 169 && second === 254)
    || (first === 172 && second >= 16 && second <= 31)
    || (first === 192 && second === 168);
}

function clampUnit(value) {
  return Math.min(1, Math.max(0, Number(value) || 0));
}

export function createImageError(code, message, status = 400) {
  const error = new Error(message);
  error.code = code;
  error.status = status;
  return error;
}
