import * as THREE from "three";

interface VolumeSlider3DOptions {
  width?: number;
  height?: number;
  onVolumeChange?: (volume: number) => void;
}

/**
 * 3D音量滑块组件
 * 胶囊形状，垂直滑块，支持hover显示/隐藏
 */
export class VolumeSlider3D {
  group: THREE.Group;
  private trackMesh: THREE.Mesh;
  private fillMesh: THREE.Mesh;
  private trackMaterial: THREE.ShaderMaterial;
  private fillMaterial: THREE.ShaderMaterial;
  private onVolumeChangeCallback?: (volume: number) => void;
  private width: number;
  private height: number;
  private currentVolume = 0.8;
  private isVisible = false;
  private targetOpacity = 0;
  private hideTimeout: NodeJS.Timeout | null = null;
  private isDragging = false;

  constructor(options: VolumeSlider3DOptions = {}) {
    const { width = 0.08, height = 0.8, onVolumeChange } = options;

    this.width = width;
    this.height = height;
    this.onVolumeChangeCallback = onVolumeChange;
    const aspect = height / width;

    this.group = new THREE.Group();

    // 轨道背景
    const trackGeometry = new THREE.PlaneGeometry(width, height);
    this.trackMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 0 },
        uColor: { value: new THREE.Color(0.25, 0.25, 0.25) },
        uAspect: { value: aspect },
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
        uniform float uAspect;
        varying vec2 vUv;

        void main() {
          vec2 p = vec2(vUv.x, vUv.y * uAspect);
          float r = 0.5;
          float d;
          if (p.y < r) {
            d = length(p - vec2(0.5, r)) - r;
          } else if (p.y > uAspect - r) {
            d = length(p - vec2(0.5, uAspect - r)) - r;
          } else {
            d = abs(p.x - 0.5) - r;
          }
          if (d > 0.0) discard;
          gl_FragColor = vec4(uColor, uOpacity);
        }
      `,
      transparent: true,
      depthTest: false,
      side: THREE.DoubleSide,
    });
    this.trackMesh = new THREE.Mesh(trackGeometry, this.trackMaterial);
    this.trackMesh.userData = { volumeSlider: this };
    this.trackMesh.renderOrder = 200;
    this.group.add(this.trackMesh);

    // 填充进度
    const fillGeometry = new THREE.PlaneGeometry(width, height);
    this.fillMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 0 },
        uVolume: { value: this.currentVolume },
        uColor: { value: new THREE.Color(1, 1, 1) },
        uAspect: { value: aspect },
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
        uniform float uAspect;
        varying vec2 vUv;

        void main() {
          vec2 p = vec2(vUv.x, vUv.y * uAspect);
          float r = 0.5;
          float totalLen = uAspect;

          // 外部胶囊裁剪
          float outer;
          if (p.y < r) {
            outer = length(p - vec2(0.5, r)) - r;
          } else if (p.y > totalLen - r) {
            outer = length(p - vec2(0.5, totalLen - r)) - r;
          } else {
            outer = abs(p.x - 0.5) - r;
          }
          if (outer > 0.0) discard;

          // 填充区域
          float fillLen = uVolume * totalLen;
          if (fillLen < 0.01) discard;

          float fd;
          if (fillLen <= r) {
            fd = length(p - vec2(0.5, r)) - r;
          } else {
            float topD = length(p - vec2(0.5, fillLen - r)) - r;
            float rectD = max(p.y - fillLen, abs(p.x - 0.5) - r);
            float botD = length(p - vec2(0.5, r)) - r;
            fd = min(min(topD, botD), rectD);
          }
          if (fd > 0.0) discard;

          gl_FragColor = vec4(uColor, uOpacity);
        }
      `,
      transparent: true,
      depthTest: false,
      side: THREE.DoubleSide,
    });
    this.fillMesh = new THREE.Mesh(fillGeometry, this.fillMaterial);
    this.fillMesh.userData = { volumeSlider: this };
    this.fillMesh.renderOrder = 200;
    this.group.add(this.fillMesh);

    this.group.visible = false;
    this.group.userData = { volumeSlider: this };
  }

  setPosition(x: number, y: number, z: number = 0): void {
    this.group.position.set(x, y, z);
  }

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

  setVolume(volume: number): void {
    this.currentVolume = Math.max(0, Math.min(1, volume / 100));
    this.fillMaterial.uniforms.uVolume.value = this.currentVolume;
  }

  handleClick(uv: THREE.Vector2): boolean {
    if (!this.isVisible) return false;

    const volume = Math.max(0, Math.min(100, uv.y * 100));
    this.setVolume(volume);
    this.onVolumeChangeCallback?.(volume);
    return true;
  }

  startDrag(uv: THREE.Vector2): boolean {
    if (!this.isVisible) return false;
    this.isDragging = true;
    this.seek(uv);
    return true;
  }

  updateDrag(uv: THREE.Vector2): void {
    if (this.isDragging) {
      this.seek(uv);
    }
  }

  endDrag(): void {
    this.isDragging = false;
  }

  getIsDragging(): boolean {
    return this.isDragging;
  }

  private seek(uv: THREE.Vector2): void {
    const volume = Math.max(0, Math.min(100, uv.y * 100));
    this.setVolume(volume);
    this.onVolumeChangeCallback?.(volume);
  }

  update(delta: number): void {
    const speed = 8;
    const currentOpacity = this.trackMaterial.uniforms.uOpacity.value;
    const newOpacity = currentOpacity + (this.targetOpacity - currentOpacity) * delta * speed;

    this.trackMaterial.uniforms.uOpacity.value = newOpacity;
    this.fillMaterial.uniforms.uOpacity.value = newOpacity;

    if (!this.isVisible && newOpacity < 0.01) {
      this.group.visible = false;
    }
  }

  dispose(): void {
    this.trackMesh.geometry.dispose();
    this.trackMaterial.dispose();
    this.fillMesh.geometry.dispose();
    this.fillMaterial.dispose();
  }
}
