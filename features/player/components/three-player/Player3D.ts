import * as THREE from "three";
import { Button3D } from "./Button3D";
import { ProgressBar3D } from "./ProgressBar3D";
import { VolumeSlider3D } from "./VolumeSlider3D";
import { createTimeTexture, type TextTextureResult } from "./TextTexture";

export interface PlayerState {
  isPlaying: boolean;
  progress: number;
  buffered: number;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
}

type PlayMode = "play" | "pause" | "prev" | "next" | "toggleMute";

interface Player3DOptions {
  onPlay?: () => void;
  onPause?: () => void;
  onToggle?: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onSeek?: (progress: number) => void;
  onVolumeChange?: (volume: number) => void;
  onToggleMute?: () => void;
}

/**
 * 3D播放器主类
 * 管理所有播放器子组件，处理交互
 */
export class Player3D {
  group: THREE.Group;
  private progressBar: ProgressBar3D;
  private playButton: Button3D;
  private prevButton: Button3D;
  private nextButton: Button3D;
  private volumeButton: Button3D;
  private volumeSlider: VolumeSlider3D;
  private currentTimeMesh: THREE.Mesh;
  private durationMesh: THREE.Mesh;

  private currentTextureResult: TextTextureResult | null = null;
  private durationTextureResult: TextTextureResult | null = null;

  // 布局参数
  private readonly PANEL_WIDTH = 6;
  private readonly BUTTON_SIZE = 0.4;
  private readonly PROGRESS_WIDTH = 2.8;
  private readonly PROGRESS_HEIGHT = 0.05;

  // 回调函数
  private callbacks: Player3DOptions;

  constructor(options: Player3DOptions = {}) {
    this.callbacks = options;

    this.group = new THREE.Group();

    // 创建进度条
    this.progressBar = new ProgressBar3D({
      width: this.PROGRESS_WIDTH,
      height: this.PROGRESS_HEIGHT,
      onSeek: options.onSeek,
    });
    this.progressBar.setPosition(0, -0.15, -0.01);
    this.group.add(this.progressBar.mesh);

    // 创建播放按钮（居中，较大）
    this.playButton = new Button3D({
      size: this.BUTTON_SIZE * 1.2,
      iconName: "play",
      onClick: () => options.onToggle?.(),
    });
    this.playButton.setPosition(0, 0.18, 0.02);
    this.group.add(this.playButton.mesh);

    // 创建上一首按钮
    this.prevButton = new Button3D({
      size: this.BUTTON_SIZE * 0.8,
      iconName: "skipBack",
      onClick: () => options.onPrev?.(),
    });
    this.prevButton.setPosition(-0.55, 0.18, 0.01);
    this.group.add(this.prevButton.mesh);

    // 创建下一首按钮
    this.nextButton = new Button3D({
      size: this.BUTTON_SIZE * 0.8,
      iconName: "skipForward",
      onClick: () => options.onNext?.(),
    });
    this.nextButton.setPosition(0.55, 0.18, 0.01);
    this.group.add(this.nextButton.mesh);

    // 创建音量按钮
    this.volumeButton = new Button3D({
      size: this.BUTTON_SIZE * 0.7,
      iconName: "volume2",
      onClick: () => options.onToggleMute?.(),
      onHover: (hovered) => {
        this.volumeSlider.setVisible(hovered);
      },
    });
    this.volumeButton.setPosition(1.4, 0.08, 0);
    this.group.add(this.volumeButton.mesh);

    // 创建音量滑块
    this.volumeSlider = new VolumeSlider3D({
      width: 0.04,
      height: 0.4,
      onVolumeChange: options.onVolumeChange,
    });
    this.volumeSlider.setPosition(1.4, 0.4, 0.01);
    this.group.add(this.volumeSlider.group);

    // 创建时间文字
    const currentTimeResult = createTimeTexture("00:00");
    this.currentTextureResult = currentTimeResult;
    const currentHeight = 0.1;
    const currentWidth = currentHeight * currentTimeResult.aspect;
    const currentGeometry = new THREE.PlaneGeometry(currentWidth, currentHeight);
    const currentMaterial = new THREE.MeshBasicMaterial({
      map: currentTimeResult.texture,
      side: THREE.DoubleSide,
      transparent: true,
    });
    this.currentTimeMesh = new THREE.Mesh(currentGeometry, currentMaterial);
    this.currentTimeMesh.position.set(-1.6, -0.15, -0.01);
    this.currentTimeMesh.renderOrder = 100;
    this.group.add(this.currentTimeMesh);

    const durationResult = createTimeTexture("00:00");
    this.durationTextureResult = durationResult;
    const durationHeight = 0.1;
    const durationWidth = durationHeight * durationResult.aspect;
    const durationGeometry = new THREE.PlaneGeometry(durationWidth, durationHeight);
    const durationMaterial = new THREE.MeshBasicMaterial({
      map: durationResult.texture,
      side: THREE.DoubleSide,
      transparent: true,
    });
    this.durationMesh = new THREE.Mesh(durationGeometry, durationMaterial);
    this.durationMesh.position.set(1.6, -0.15, -0.01);
    this.durationMesh.renderOrder = 100;
    this.group.add(this.durationMesh);
  }

  /**
   * 更新播放器状态
   */
  update(state: PlayerState, delta: number): void {
    // 更新进度条
    this.progressBar.setProgress(state.progress);
    this.progressBar.setBuffered(state.buffered);

    // 更新播放按钮图标
    this.playButton.updateIcon(state.isPlaying ? "pause" : "play");

    // 更新音量按钮图标
    let volumeIcon: "volumeX" | "volume1" | "volume2" = "volume2";
    if (state.isMuted || state.volume === 0) {
      volumeIcon = "volumeX";
    } else if (state.volume < 50) {
      volumeIcon = "volume1";
    }
    this.volumeButton.updateIcon(volumeIcon);

    // 更新音量滑块
    this.volumeSlider.setVolume(state.isMuted ? 0 : state.volume);

    // 更新时间显示
    const currentTimeStr = this.formatTime(state.currentTime);
    const durationStr = this.formatTime(state.duration);

    if (this.currentTextureResult) {
      this.currentTextureResult.texture.dispose();
    }
    this.currentTextureResult = createTimeTexture(currentTimeStr);
    const currentMaterial = this.currentTimeMesh.material as THREE.MeshBasicMaterial;
    currentMaterial.map = this.currentTextureResult.texture;
    currentMaterial.needsUpdate = true;
    const currentHeight = 0.1;
    const currentWidth = currentHeight * this.currentTextureResult.aspect;
    this.currentTimeMesh.geometry.dispose();
    this.currentTimeMesh.geometry = new THREE.PlaneGeometry(currentWidth, currentHeight);

    if (this.durationTextureResult) {
      this.durationTextureResult.texture.dispose();
    }
    this.durationTextureResult = createTimeTexture(durationStr);
    const durationMaterial = this.durationMesh.material as THREE.MeshBasicMaterial;
    durationMaterial.map = this.durationTextureResult.texture;
    durationMaterial.needsUpdate = true;
    const durationHeight = 0.1;
    const durationWidth = durationHeight * this.durationTextureResult.aspect;
    this.durationMesh.geometry.dispose();
    this.durationMesh.geometry = new THREE.PlaneGeometry(durationWidth, durationHeight);

    // 更新动画
    this.playButton.update(delta);
    this.prevButton.update(delta);
    this.nextButton.update(delta);
    this.volumeButton.update(delta);
    this.progressBar.update(delta);
    this.volumeSlider.update(delta);
  }

  /**
   * 处理鼠标移动（hover检测）
   */
  handleMouseMove(raycaster: THREE.Raycaster): void {
    this.group.updateMatrixWorld(true);
    const intersects = raycaster.intersectObjects(this.group.children, true);

    // 重置所有hover状态
    this.playButton.setHovered(false);
    this.prevButton.setHovered(false);
    this.nextButton.setHovered(false);
    this.volumeButton.setHovered(false);
    this.progressBar.setHovered(false);

    let isVolumeButtonHovered = false;
    let isVolumeSliderHovered = false;

    for (const intersect of intersects) {
      const obj = intersect.object;

      if (obj.userData.button) {
        (obj.userData.button as Button3D).setHovered(true);
      }

      if (obj.userData.progressBar) {
        (obj.userData.progressBar as ProgressBar3D).setHovered(true);
      }

      if (obj.userData.volumeSlider) {
        isVolumeSliderHovered = true;
      }
    }

    // 检测音量按钮是否hover
    isVolumeButtonHovered = this.volumeButton.mesh.userData._isHovered || false;

    // 音量按钮或滑块hover时显示，否则隐藏
    this.volumeSlider.setVisible(isVolumeButtonHovered || isVolumeSliderHovered);
  }

  /**
   * 处理点击（也用于开始拖动）
   */
  handleClick(raycaster: THREE.Raycaster): boolean {
    this.group.updateMatrixWorld(true);
    const intersects = raycaster.intersectObjects(this.group.children, true);

    for (const intersect of intersects) {
      const obj = intersect.object;

      // 按钮点击
      if (obj.userData.button) {
        (obj.userData.button as Button3D).handleClick();
        return true;
      }

      // 进度条点击/开始拖动
      if (obj.userData.progressBar && intersect.uv) {
        (obj.userData.progressBar as ProgressBar3D).startDrag(intersect.uv);
        return true;
      }

      // 音量滑块点击/开始拖动
      if (obj.userData.volumeSlider && intersect.uv) {
        (obj.userData.volumeSlider as VolumeSlider3D).startDrag(intersect.uv);
        return true;
      }
    }

    return false;
  }

  /**
   * 处理拖动更新
   */
  handleDragMove(raycaster: THREE.Raycaster): void {
    if (!this.progressBar.getIsDragging() && !this.volumeSlider.getIsDragging()) return;

    this.group.updateMatrixWorld(true);
    const intersects = raycaster.intersectObjects(this.group.children, true);

    for (const intersect of intersects) {
      if (intersect.object.userData.progressBar && intersect.uv) {
        this.progressBar.updateDrag(intersect.uv);
        return;
      }
      if (intersect.object.userData.volumeSlider && intersect.uv) {
        this.volumeSlider.updateDrag(intersect.uv);
        return;
      }
    }
  }

  /**
   * 处理拖动结束
   */
  handleDragEnd(): void {
    this.progressBar.endDrag();
    this.volumeSlider.endDrag();
  }

  /**
   * 格式化时间
   */
  private formatTime(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  }

  /**
   * 清理资源
   */
  dispose(): void {
    this.progressBar.dispose();
    this.playButton.dispose();
    this.prevButton.dispose();
    this.nextButton.dispose();
    this.volumeButton.dispose();
    this.volumeSlider.dispose();
    this.currentTextureResult?.texture.dispose();
    this.durationTextureResult?.texture.dispose();
    this.currentTimeMesh.geometry.dispose();
    (this.currentTimeMesh.material as THREE.MeshBasicMaterial).dispose();
    this.durationMesh.geometry.dispose();
    (this.durationMesh.material as THREE.MeshBasicMaterial).dispose();
  }
}
