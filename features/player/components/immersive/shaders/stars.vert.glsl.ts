export const starsVertexShader = `
  attribute float aSize;
  attribute float aPhase;
  uniform float uTime;
  uniform float uPixel;
  varying float vBrightness;

  void main() {
    // 闪烁效果
    float twinkle = 0.6 + 0.4 * sin(uTime * (1.0 + aPhase * 0.5) + aPhase);
    vBrightness = twinkle;

    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    float dist = max(1.0, -mvPos.z);
    gl_PointSize = clamp(aSize * uPixel * 80.0 / dist, 1.0, 6.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;
