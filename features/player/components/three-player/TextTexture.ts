import * as THREE from "three";

interface TextTextureOptions {
  fontSize?: number;
  fontFamily?: string;
  color?: string;
  backgroundColor?: string;
  padding?: number;
  maxWidth?: number;
  align?: "left" | "center" | "right";
}

export interface TextTextureResult {
  texture: THREE.Texture;
  width: number;
  height: number;
  aspect: number;
}

/**
 * 创建文字纹理
 * 使用Canvas绘制文字，返回Three.js纹理和尺寸信息
 */
export function createTextTexture(
  text: string,
  options: TextTextureOptions = {}
): TextTextureResult {
  const {
    fontSize = 24,
    fontFamily = "system-ui, -apple-system, sans-serif",
    color = "#ffffff",
    backgroundColor = "transparent",
    padding = 8,
    maxWidth = 512,
    align = "center",
  } = options;

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;

  // 设置字体测量文字
  ctx.font = `${fontSize}px ${fontFamily}`;
  const metrics = ctx.measureText(text);
  const textWidth = Math.min(metrics.width, maxWidth);
  const textHeight = fontSize * 1.4;

  // canvas尺寸：宽度不强制2的幂，高度适当
  const canvasWidth = Math.ceil(textWidth + padding * 2);
  const canvasHeight = Math.ceil(textHeight + padding * 2);

  canvas.width = canvasWidth;
  canvas.height = canvasHeight;

  // 绘制背景
  if (backgroundColor !== "transparent") {
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  // 绘制文字
  ctx.font = `${fontSize}px ${fontFamily}`;
  ctx.fillStyle = color;
  ctx.textBaseline = "middle";
  ctx.textAlign = align;

  const x =
    align === "center"
      ? canvasWidth / 2
      : align === "right"
        ? canvasWidth - padding
        : padding;

  ctx.fillText(text, x, canvasHeight / 2, maxWidth);

  // 创建纹理
  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  texture.premultiplyAlpha = false;

  return {
    texture,
    width: canvasWidth,
    height: canvasHeight,
    aspect: canvasWidth / canvasHeight,
  };
}

/**
 * 创建时间纹理（如 02:30）
 */
export function createTimeTexture(time: string): TextTextureResult {
  return createTextTexture(time, {
    fontSize: 48,
    color: "#ffffff",
    padding: 16,
  });
}
