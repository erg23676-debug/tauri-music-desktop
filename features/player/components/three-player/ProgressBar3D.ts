import * as THREE from "three";

interface ProgressBar3DOptions {
  width?: number;
  height?: number;
  onSeek?: (progress: number) => void;
}

/**
 * 3D进度条组件
 * 使用ShaderMaterial实现，支持点击跳转
 */
export class ProgressBar3D {
  mesh: THREE.Mesh;
  private material: THREE.ShaderMaterial;
  private onSeekCallback?: (progress: number) => void;
  private isHovered = false;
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
        uBackgroundColor: { value: new THREE.Color(0.2, 0.2, 0.2) },
        uProgressColor: { value: new THREE.Color(1, 1, 1) },
        uBufferedColor: { value: new THREE.Color(0.4, 0.4, 0.4) },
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
        uniform vec3 uBackgroundColor;
        uniform vec3 uProgressColor;
        uniform vec3 uBufferedColor;
        uniform vec3 uHoverColor;
        varying vec2 vUv;

        void main() {
          vec3 color = uBackgroundColor;
          
          // 缓冲进度
          if (vUv.x < uBuffered) {
            color = uBufferedColor;
          }
          
          // 播放进度
          if (vUv.x < uProgress) {
            color = mix(uProgressColor, uHoverColor, uHovered * 0.5);
          }
          
          // 圆角效果
          float radius = 0.5;
          vec2 center = vec2(0.5, 0.5);
          vec2 uv = vUv;
          uv.x *= 10.0; // 拉伸x轴
          float dist = length(uv - center * vec2(10.0, 1.0));
          
          gl_FragColor = vec4(color, 1.0);
        }
      `,
      transparent: true,
      depthTest: false,
    });

    this.mesh = new THREE.Mesh(geometry, this.material);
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
    // 动画在update中处理
  }

  /**
   * 处理点击（基于UV坐标计算进度）
   */
  handleClick(uv: THREE.Vector2): boolean {
    if (this.onSeekCallback) {
      const progress = uv.x * 100;
      this.onSeekCallback(progress);
      return true;
    }
    return false;
  }

  /**
   * 每帧更新
   */
  update(delta: number): void {
    const targetHover = this.isHovered ? 1 : 0;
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
