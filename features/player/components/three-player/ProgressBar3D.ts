import * as THREE from "three";

interface ProgressBar3DOptions {
  width?: number;
  height?: number;
  onSeek?: (progress: number) => void;
}

/**
 * 3D进度条组件
 * 使用ShaderMaterial实现，支持圆角、点击和拖动
 */
export class ProgressBar3D {
  mesh: THREE.Mesh;
  private material: THREE.ShaderMaterial;
  private onSeekCallback?: (progress: number) => void;
  private isHovered = false;
  private isDragging = false;
  private width: number;
  private height: number;

  constructor(options: ProgressBar3DOptions = {}) {
    const { width = 3, height = 0.06, onSeek } = options;

    this.width = width;
    this.height = height;
    this.onSeekCallback = onSeek;

    // 创建几何体
    const geometry = new THREE.PlaneGeometry(width, height);

    // 创建着色器材质
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uProgress: { value: 0 },
        uBuffered: { value: 0 },
        uHovered: { value: 0 },
        uAspect: { value: width / height },
        uBackgroundColor: { value: new THREE.Color(0.2, 0.2, 0.2) },
        uProgressColor: { value: new THREE.Color(1, 1, 1) },
        uBufferedColor: { value: new THREE.Color(0.35, 0.35, 0.35) },
        uHoverColor: { value: new THREE.Color(0.3, 0.5, 1) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uProgress;
        uniform float uBuffered;
        uniform float uHovered;
        uniform float uAspect;
        uniform vec3 uBackgroundColor;
        uniform vec3 uProgressColor;
        uniform vec3 uBufferedColor;
        uniform vec3 uHoverColor;
        varying vec2 vUv;

        // 胶囊SDF（起点在左端半圆中心r处）
        float capsule(vec2 p, float len, float r) {
          float d;
          if (p.x < r) {
            d = length(p - vec2(r, 0.5)) - r;
          } else if (p.x > len - r) {
            d = length(p - vec2(len - r, 0.5)) - r;
          } else {
            d = abs(p.y - 0.5) - r;
          }
          return d;
        }

        void main() {
          vec2 p = vec2(vUv.x * uAspect, vUv.y);
          float r = 0.5;
          float totalLen = uAspect;

          // 外部胶囊裁剪
          float outer = capsule(p, totalLen, r);
          if (outer > 0.02) discard;

          vec3 color = uBackgroundColor;

          // 缓冲进度
          if (vUv.x < uBuffered) {
            color = uBufferedColor;
          }

          // 播放进度 - 也是胶囊形状
          float progressLen = uProgress * uAspect;
          if (progressLen > 0.01) {
            float pd = capsule(p, progressLen, r);
            if (pd < 0.0) {
              color = mix(uProgressColor, uHoverColor, uHovered * 0.5);
            }
          }

          float alpha = 1.0 - smoothstep(-0.02, 0.02, outer);
          gl_FragColor = vec4(color, alpha);
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.renderOrder = 100;
    this.mesh.userData = { progressBar: this };
  }

  /**
   * 设置位置
   */
  setPosition(x: number, y: number, z: number = 0): void {
    this.mesh.position.set(x, y, z);
  }

  /**
   * 更新进度
   */
  setProgress(progress: number): void {
    this.material.uniforms.uProgress.value = Math.max(0, Math.min(1, progress / 100));
  }

  /**
   * 更新缓冲进度
   */
  setBuffered(buffered: number): void {
    this.material.uniforms.uBuffered.value = Math.max(0, Math.min(1, buffered / 100));
  }

  /**
   * 设置hover状态
   */
  setHovered(hovered: boolean): void {
    this.isHovered = hovered;
  }

  /**
   * 开始拖动
   */
  startDrag(uv: THREE.Vector2): boolean {
    this.isDragging = true;
    this.seek(uv);
    return true;
  }

  /**
   * 更新拖动
   */
  updateDrag(uv: THREE.Vector2): void {
    if (this.isDragging) {
      this.seek(uv);
    }
  }

  /**
   * 结束拖动
   */
  endDrag(): void {
    this.isDragging = false;
  }

  /**
   * 是否正在拖动
   */
  getIsDragging(): boolean {
    return this.isDragging;
  }

  /**
   * 跳转到指定位置
   */
  private seek(uv: THREE.Vector2): void {
    if (this.onSeekCallback) {
      const progress = Math.max(0, Math.min(1, uv.x)) * 100;
      this.onSeekCallback(progress);
    }
  }

  /**
   * 处理点击（基于UV坐标计算进度）
   */
  handleClick(uv: THREE.Vector2): boolean {
    this.seek(uv);
    return true;
  }

  /**
   * 每帧更新
   */
  update(delta: number): void {
    const targetHover = this.isHovered || this.isDragging ? 1 : 0;
    const currentHover = this.material.uniforms.uHovered.value;
    this.material.uniforms.uHovered.value += (targetHover - currentHover) * delta * 10;
  }

  /**
   * 获取包围盒
   */
  getBoundingBox(): THREE.Box3 {
    return new THREE.Box3().setFromObject(this.mesh);
  }

  /**
   * 清理资源
   */
  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
