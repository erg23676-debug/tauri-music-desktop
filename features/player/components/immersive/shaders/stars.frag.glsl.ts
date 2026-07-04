export const starsFragmentShader = `
  varying float vBrightness;
  varying vec3 vColor;

  void main() {
    vec2 center = gl_PointCoord - 0.5;
    float dist = length(center);
    if (dist > 0.5) discard;

    // 柔和的圆形星星，带柔光晕
    float glow = 1.0 - dist * 2.0;
    float softGlow = glow * glow;
    float alpha = softGlow * vBrightness;

    gl_FragColor = vec4(vColor * (1.0 + vBrightness * 0.3), alpha);
  }
`;
