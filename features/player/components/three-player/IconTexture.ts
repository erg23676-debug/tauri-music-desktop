import * as THREE from "three";

interface IconTextureOptions {
  size?: number;
  color?: string;
  backgroundColor?: string;
  padding?: number;
}

// SVG路径数据（Lucide图标）
const ICON_PATHS = {
  // Play - 三角形
  play: "M5 3l14 9-14 9V3z",
  // Pause - 两个竖条
  pause: "M6 4h4v16H6V4zm8 0h4v16h-4V4z",
  // SkipBack
  skipBack: "M19 20L9 12l10-8v16zM5 19V5h2v14H5z",
  // SkipForward
  skipForward: "M5 4l10 8-10 8V4zm12-1v18h2V3h-2z",
  // VolumeX (静音)
  volumeX: "M11 5L6 9H2v6h4l5 4V5zM23 9l-6 6m0-6l6 6",
  // Volume1
  volume1: "M11 5L6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 0 1 0 7.07",
  // Volume2
  volume2: "M11 5L6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14",
} as const;

export type IconName = keyof typeof ICON_PATHS;

/**
 * 创建图标纹理
 */
export function createIconTexture(
  iconName: IconName,
  options: IconTextureOptions = {}
): THREE.Texture {
  const {
    size = 64,
    color = "#ffffff",
    backgroundColor = "transparent",
    padding = 12,
  } = options;

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const canvasSize = size + padding * 2;

  canvas.width = canvasSize;
  canvas.height = canvasSize;

  // 背景
  if (backgroundColor !== "transparent") {
    ctx.fillStyle = backgroundColor;
    ctx.beginPath();
    ctx.arc(canvasSize / 2, canvasSize / 2, canvasSize / 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 绘制图标
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // 使用Path2D绘制SVG路径
  const path = new Path2D(ICON_PATHS[iconName]);

  // 缩放和平移到中心
  const scale = size / 24; // Lucide图标是24x24的viewBox
  ctx.save();
  ctx.translate(padding, padding);
  ctx.scale(scale, scale);
  ctx.fill(path);
  ctx.stroke(path);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  return texture;
}

/**
 * 创建播放/暂停纹理（根据状态）
 */
export function createPlayPauseTexture(isPlaying: boolean): THREE.Texture {
  return createIconTexture(isPlaying ? "pause" : "play", {
    size: 48,
    color: "#ffffff",
  });
}

/**
 * 创建音量图标纹理（根据音量状态）
 */
export function createVolumeIconTexture(
  isMuted: boolean,
  volume: number
): THREE.Texture {
  let iconName: IconName = "volume2";

  if (isMuted || volume === 0) {
    iconName = "volumeX";
  } else if (volume < 50) {
    iconName = "volume1";
  }

  return createIconTexture(iconName, {
    size: 32,
    color: "rgba(255, 255, 255, 0.8)",
  });
}
