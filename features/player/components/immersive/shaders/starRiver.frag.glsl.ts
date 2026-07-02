export const starRiverFragmentShader = `
  uniform vec3 uColorA, uColorB;
  uniform float uOpacity, uTime;
  varying float vSeed, vLane, vGlow;
  void main() {
    vec2 center = gl_PointCoord - 0.5;
    float dist = length(center);
    if (dist > 0.5) discard;
    float tw = pow(0.5 + 0.5 * sin(uTime * (0.55 + fract(vSeed) * 0.35) + vSeed), 4.0);
    vec3 col = mix(uColorA, uColorB, smoothstep(0.12, 0.92, vLane) * 0.45 + tw * 0.42 + vGlow * 0.26);
    float alpha = uOpacity * (0.70 + vGlow * 0.78 + tw * 0.62);
    gl_FragColor = vec4(col * (1.5 + vGlow * 1.0 + tw * 0.6), alpha);
  }
`;
