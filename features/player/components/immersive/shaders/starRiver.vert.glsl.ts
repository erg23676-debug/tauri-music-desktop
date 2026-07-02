export const starRiverVertexShader = `
  attribute float seed, lane, depthSeed;
  uniform float uTime, uWidth, uHeight;
  varying float vSeed, vLane, vGlow;
  float hash(float n) { return fract(sin(n) * 43758.5453123); }
  void main() {
    float laneBand = floor(lane * 8.0);
    float speed = 0.030 + hash(seed * 1.71) * 0.055 + laneBand * 0.005;
    float flow = fract(hash(seed * 2.13) + uTime * speed);
    float x = (flow - 0.5) * uWidth * (1.08 + hash(seed * 5.1) * 0.18);
    float curve = sin(flow * 6.2831853 * (0.92 + hash(seed * 4.0) * 0.46) + seed * 0.071 + uTime * 0.34);
    float breath = sin(uTime * (0.42 + hash(seed * 6.9) * 0.42) + seed * 0.093);
    float y = (laneBand - 4.0) * uHeight * 0.135 + curve * uHeight * (0.20 + hash(seed * 9.0) * 0.18) + breath * uHeight * 0.10;
    float z = -0.08 + (depthSeed - 0.5) * 0.6;
    vec3 pos = vec3(x, y, z);
    float edge = smoothstep(0.0, 0.18, flow) * (1.0 - smoothstep(0.82, 1.0, flow));
    vSeed = seed;
    vLane = lane;
    vGlow = edge * (0.62 + 0.38 * sin(uTime * (0.9 + hash(seed * 8.0) * 0.7) + seed));
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(0.45, -mv.z);
    // 增加粒子大小
    float size = (0.15 + hash(seed * 12.0) * 0.15 + vGlow * 0.10) * 2.5;
    gl_PointSize = clamp(size * 250.0 / dist, 3.0, 22.0);
    gl_Position = projectionMatrix * mv;
  }
`;
