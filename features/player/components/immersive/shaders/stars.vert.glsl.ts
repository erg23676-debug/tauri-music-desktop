export const starsVertexShader = `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uPixel;
  uniform float uEnergy;
  uniform float uIsPlaying;
  varying float vBrightness;
  varying vec3 vColor;

  void main() {
    // 更剧烈的闪烁：pow(sin(...), 3.0) 高对比度
    float base = 0.5 + 0.5 * sin(uTime * (1.2 + aPhase * 0.8) + aPhase * 2.0);
    float sharp = pow(base, 3.0);
    float twinkle = 0.25 + 0.75 * sharp;

    // 播放时：能量增强闪烁幅度
    float energyBoost = uEnergy * 0.4;
    twinkle = twinkle * (1.0 + energyBoost);

    // 播放时整体更亮，暂停时暗淡
    float playMul = mix(0.3, 1.0, uIsPlaying);
    vBrightness = twinkle * playMul;

    vColor = aColor;

    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    float dist = max(1.0, -mvPos.z);

    // 播放时尺寸随能量脉动
    float sizeBoost = 1.0 + uEnergy * 0.3 * uIsPlaying;
    gl_PointSize = clamp(aSize * sizeBoost * uPixel * 80.0 / dist, 1.0, 8.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;
