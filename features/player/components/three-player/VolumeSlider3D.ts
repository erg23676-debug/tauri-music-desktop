import * as THREE from "three";

interface VolumeSlider3DOptions {
  width?: number;
  height?: number;
  onVolumeChange?: (volume: number) => void;
}

/**
 * 3D音量滑块组件
 * 垂直滑块，支持hover显示/隐藏
 */
export class VolumeSlider3D {
  group: THREE.Group;
  private trackMesh: THREE.Mesh;
  private fillMesh: THREE.Mesh;
  private handleSprite: THREE.Sprite;
  private trackMaterial: THREE.ShaderMaterial;
  private fillMaterial: THREE.ShaderMaterial;
  private onVolumeChangeCallback?: (volume: number) => void;
  private width: number;
  private height: number;
  private currentVolume = 0.8;
  private isVisible = false;
  private targetOpacity = 0;
  private hideTimeout: NodeJS.Timeout | null = null;

  constructor(options: VolumeSlider3DOptions = {}) {
    const { width = 0.08, height = 0.8, onVolumeChange } = options;

    this.width = width;
    this.height = height;
    this.onVolumeChangeCallback = onVolumeChange;

    this.group = new THREE.Group();

    // 轨道背景
    const trackGeometry = new THREE.PlaneGeometry(width, height);
    this.trackMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 0 },
        uColor: { value: new THREE.Color(0.3, 0.3, 0.3) },
        uRadius: { value: width / 2 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        uniform vec3 uColor;
        uniform float uRadius;
        varying vec2 vUv;

        void main() {
          // 圆角矩形
          vec2 center = vec2(0.5, 0.5);
          vec2 size = vec2(0.5, 0.5);
          vec2 d = abs(vUv - center) - size + uRadius;
          float dist = min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - uRadius;
          
          if (dist > 0.01) discard;
          
          gl_FragColor = vec4(uColor, uOpacity);
        }
      `,
      transparent: true,
      depthTest: false,
    });
    this.trackMesh = new THREE.Mesh(trackGeometry, this.trackMaterial);
    this.group.add(this.trackMesh);

    // 填充进度
    const fillGeometry = new THREE.PlaneGeometry(width, height);
    this.fillMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 0 },
        uVolume: { value: this.currentVolume },
        uColor: { value: new THREE.Color(1, 1, 1) },
        uRadius: { value: width / 2 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        uniform float uVolume;
        uniform vec3 uColor;
        uniform float uRadius;
        varying vec2 vUv;

        void main() {
          // 圆角矩形
          vec2 center = vec2(0.5, 0.5);
          vec2 size = vec2(0.5, 0.5);
          vec2 d = abs(vUv - center) - size + uRadius;
          float dist = min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - uRadius;
          
          if (dist > 0.01) discard;
          
          // 只显示音量以下的部分（从底部开始）
          if (vUv.y > uVolume) discard;
          
          gl_FragColor = vec4(uColor, uOpacity);
        }
      `,
      transparent: true,
      depthTest: false,
    });
    this.fillMesh = new THREE.Mesh(fillGeometry, this.fillMaterial);
    this.group.add(this.fillMesh);

    // 手柄（小圆点）
    const handleCanvas = document.createElement("canvas");
    handleCanvas.width = 32;
    handleCanvas.height = 32;
    const handleCtx = handleCanvas.getContext("2d")!;
    handleCtx.fillStyle = "#ffffff";
    handleCtx.beginPath();
    handleCtx.arc(16, 16, 12, 0, Math.PI * 2);
    handleCtx.fill();

    const handleTexture = new THREE.CanvasTexture(handleCanvas);
    const handleMaterial = new THREE.SpriteMaterial({
      map: handleTexture,
      transparent: true,
      depthTest: false,
      opacity: 0,
    });
    this.handleSprite = new THREE.Sprite(handleMaterial);
    this.handleSprite.scale.set(width * 1.5, width * 1.5, 1);
    this.group.add(this.handleSprite);

    this.updateHandlePosition();
    this.group.visible = false;
    this.group.userData = { volumeSlider: this };
  }

  /**
   * 设置位置
   */
  setPosition(x: number, y: number, z: number = 0): void {
    this.group.position.set(x, y, z);
  }

  /**
   * 显示/隐藏滑块
   */
  setVisible(visible: boolean): void {
    if (this.hideTimeout) {
      clearTimeout(this.hideTimeout);
      this.hideTimeout = null;
    }

    if (visible) {
      this.isVisible = true;
      this.group.visible = true;
      this.targetOpacity = 1;
    } else {
      this.hideTimeout = setTimeout(() => {
        this.isVisible = false;
        this.targetOpacity = 0;
      }, 300);
    }
  }

  /**
   * 设置音量
   */
  setVolume(volume: number): void {
    this.currentVolume = Math.max(0, Math.min(1, volume / 100));
    this.fillMaterial.uniforms.uVolume.value = this.currentVolume;
    this.updateHandlePosition();
  }

  /**
   * 处理点击（基于UV坐标计算音量）
   */
  handleClick(uv: THREE.Vector2): boolean {
    if (!this.isVisible) return false;

    const volume = Math.max(0, Math.min(100, uv.y * 100));
    this.setVolume(volume);
    this.onVolumeChangeCallback?.(volume);
    return true;
  }

  /**
   * 更新手柄位置
   */
  private updateHandlePosition(): void {
    const y = -this.height / 2 + this.currentVolume * this.height;
    this.handleSprite.position.set(0, y, 0.01);
  }

  /**
   * 每帧更新
   */
  update(delta: number): void {
    const speed = 8;
    const currentOpacity = this.trackMaterial.uniforms.uOpacity.value;
    const newOpacity = currentOpacity + (this.targetOpacity - currentOpacity) * delta * speed;

    this.trackMaterial.uniforms.uOpacity.value = newOpacity;
    this.fillMaterial.uniforms.uOpacity.value = newOpacity;
    (this.handleSprite.material as THREE.SpriteMaterial).opacity = newOpacity;

    // 完全透明后隐藏
    if (!this.isVisible && newOpacity < 0.01) {
      this.group.visible = false;
    }
  }

  /**
   * 清理资源
   */
  dispose(): void {
    this.trackMesh.geometry.dispose();
    this.trackMaterial.dispose();
    this.fillMesh.geometry.dispose();
    this.fillMaterial.dispose();
    (this.handleSprite.material as THREE.SpriteMaterial).map?.dispose();
    (this.handleSprite.material as THREE.SpriteMaterial).dispose();
  }
}
