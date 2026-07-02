export const starsFragmentShader = `
  varying float vBrightness;

  void main() {
    vec2 center = gl_PointCoord - 0.5;
    float dist = length(center);
    if (dist > 0.5) discard;

    // 柔和的圆形星星
    float alpha = (1.0 - dist * 2.0) * vBrightness;
    vec3 color = vec3(0.9, 0.95, 1.0); // 偏蓝白色

    gl_FragColor = vec4(color, alpha);
  }
`;
