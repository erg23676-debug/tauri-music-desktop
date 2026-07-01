import * as THREE from "three";
import { createIconTexture, IconName } from "./IconTexture";

interface Button3DOptions {
  size?: number;
  iconName: IconName;
  hoverIconName?: IconName;
  onClick?: () => void;
  onHover?: (hovered: boolean) => void;
}

/**
 * 3D按钮组件
 * 使用Mesh+PlaneGeometry渲染，不面向摄像机
 */
export class Button3D {
  mesh: THREE.Mesh;
  private normalTexture: THREE.Texture;
  private hoverTexture: THREE.Texture | null = null;
  private isHovered = false;
  private onClickCallback?: () => void;
  private onHoverCallback?: (hovered: boolean) => void;
  private normalScale: THREE.Vector3;
  private hoverScale: THREE.Vector3;

  constructor(options: Button3DOptions) {
    const {
      size = 0.4,
      iconName,
      hoverIconName,
      onClick,
      onHover,
    } = options;

    this.onClickCallback = onClick;
    this.onHoverCallback = onHover;

    // 创建正常状态纹理
    this.normalTexture = createIconTexture(iconName, {
      size: 256,
      color: "#ffffff",
    });

    // 创建hover状态纹理（如果有指定不同的图标）
    if (hoverIconName) {
      this.hoverTexture = createIconTexture(hoverIconName, {
        size: 256,
        color: "#ffffff",
      });
    }

    // 创建Mesh+PlaneGeometry
    const geometry = new THREE.PlaneGeometry(size, size);
    const material = new THREE.MeshBasicMaterial({
      map: this.normalTexture,
      side: THREE.DoubleSide,
      transparent: true,
    });

    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.renderOrder = 100;

    // 保存缩放值用于hover动画
    this.normalScale = new THREE.Vector3(size, size, 1);
    this.hoverScale = new THREE.Vector3(size * 1.2, size * 1.2, 1);

    // 存储引用以便raycaster检测
    this.mesh.userData = { button: this };
  }

  /**
   * 设置位置
   */
  setPosition(x: number, y: number, z: number = 0): void {
    this.mesh.position.set(x, y, z);
  }

  /**
   * 设置hover状态
   */
  setHovered(hovered: boolean): void {
    if (this.isHovered === hovered) return;

    this.isHovered = hovered;
    this.mesh.userData._isHovered = hovered;
    this.onHoverCallback?.(hovered);

    const material = this.mesh.material as THREE.MeshBasicMaterial;

    if (hovered) {
      if (this.hoverTexture) {
        material.map = this.hoverTexture;
        material.needsUpdate = true;
      }
    } else {
      material.map = this.normalTexture;
      material.needsUpdate = true;
    }
  }

  /**
   * 检测点击
   */
  handleClick(): boolean {
    if (this.onClickCallback) {
      this.onClickCallback();
      return true;
    }
    return false;
  }

  /**
   * 每帧更新（用于动画）
   */
  update(delta: number): void {
    const targetScale = this.isHovered ? this.hoverScale : this.normalScale;
    const speed = 10;

    this.mesh.scale.lerp(targetScale, delta * speed);
  }

  /**
   * 更新图标纹理
   */
  updateIcon(iconName: IconName, hoverIconName?: IconName): void {
    this.normalTexture = createIconTexture(iconName, {
      size: 256,
      color: "#ffffff",
    });

    if (hoverIconName) {
      this.hoverTexture = createIconTexture(hoverIconName, {
        size: 256,
        color: "#ffffff",
      });
    } else {
      this.hoverTexture = null;
    }

    const material = this.mesh.material as THREE.MeshBasicMaterial;
    material.map = this.isHovered && this.hoverTexture
      ? this.hoverTexture
      : this.normalTexture;
    material.needsUpdate = true;
  }

  /**
   * 获取包围盒用于碰撞检测
   */
  getBoundingBox(): THREE.Box3 {
    return new THREE.Box3().setFromObject(this.mesh);
  }

  /**
   * 清理资源
   */
  dispose(): void {
    this.normalTexture.dispose();
    this.hoverTexture?.dispose();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.MeshBasicMaterial).dispose();
  }
}
