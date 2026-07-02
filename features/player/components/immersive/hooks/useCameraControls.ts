import { useRef, useCallback } from "react";
import * as THREE from "three";
import { Player3D } from "../../three-player/Player3D";
import { usePlayerStore } from "@/stores/player";

export function useCameraControls() {
  // 鼠标拖拽旋转状态（摄像机环绕）
  const isDraggingRef = useRef(false);
  const previousMouseRef = useRef({ x: 0, y: 0 });
  // 球坐标：半径、水平角度、垂直角度
  const sphericalRef = useRef({ radius: 5, theta: 0, phi: Math.PI / 2 });
  const targetSphericalRef = useRef({ radius: 5, theta: 0, phi: Math.PI / 2 });

  // 3D播放器
  const player3DRef = useRef<Player3D | null>(null);
  const raycasterRef = useRef(new THREE.Raycaster());
  const mouseRef = useRef(new THREE.Vector2());

  // 处理鼠标按下
  const handleMouseDown = useCallback((e: React.MouseEvent, camera: THREE.PerspectiveCamera) => {
    // 计算鼠标NDC坐标
    const rect = (e.target as HTMLElement).getBoundingClientRect();
    mouseRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouseRef.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    // 检测是否点击了播放器（包括进度条拖动开始）
    raycasterRef.current.setFromCamera(mouseRef.current, camera);
    if (player3DRef.current?.handleClick(raycasterRef.current)) {
      return; // 命中播放器，不触发场景拖拽
    }

    // 否则开始拖拽旋转
    isDraggingRef.current = true;
    previousMouseRef.current = { x: e.clientX, y: e.clientY };
  }, []);

  // 处理鼠标移动
  const handleMouseMove = useCallback((e: React.MouseEvent, camera: THREE.PerspectiveCamera) => {
    // 计算鼠标NDC坐标
    const rect = (e.target as HTMLElement).getBoundingClientRect();
    mouseRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouseRef.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    // 检测播放器hover和进度条拖动
    raycasterRef.current.setFromCamera(mouseRef.current, camera);
    player3DRef.current?.handleMouseMove(raycasterRef.current);
    player3DRef.current?.handleDragMove(raycasterRef.current);

    // 处理场景拖拽（摄像机环绕）
    if (!isDraggingRef.current) return;

    const deltaX = e.clientX - previousMouseRef.current.x;
    const deltaY = e.clientY - previousMouseRef.current.y;

    // 更新球坐标角度
    targetSphericalRef.current.theta -= deltaX * 0.005;
    targetSphericalRef.current.phi -= deltaY * 0.005;

    // 限制垂直角度范围
    targetSphericalRef.current.phi = Math.max(
      0.1,
      Math.min(Math.PI - 0.1, targetSphericalRef.current.phi)
    );

    previousMouseRef.current = { x: e.clientX, y: e.clientY };
  }, []);

  // 处理鼠标释放
  const handleMouseUp = useCallback(() => {
    isDraggingRef.current = false;
    player3DRef.current?.handleDragEnd();
  }, []);

  // 更新摄像机位置（在动画循环中调用）
  const updateCamera = useCallback((camera: THREE.PerspectiveCamera) => {
    // 摄像机环绕（平滑插值）
    sphericalRef.current.theta += (targetSphericalRef.current.theta - sphericalRef.current.theta) * 0.1;
    sphericalRef.current.phi += (targetSphericalRef.current.phi - sphericalRef.current.phi) * 0.1;

    // 球坐标转笛卡尔坐标，更新摄像机位置
    const { radius, theta, phi } = sphericalRef.current;
    camera.position.x = radius * Math.sin(phi) * Math.sin(theta);
    camera.position.y = radius * Math.cos(phi);
    camera.position.z = radius * Math.sin(phi) * Math.cos(theta);
    camera.lookAt(0, 0, 0);
  }, []);

  // 创建3D播放器
  const createPlayer3D = useCallback((scene: THREE.Scene) => {
    const player3D = new Player3D({
      onToggle: () => usePlayerStore.getState().toggle(),
      onPrev: () => usePlayerStore.getState().playPrevious(),
      onNext: () => usePlayerStore.getState().playNext(),
      onSeek: (progress) => usePlayerStore.getState().seekTo(progress),
      onVolumeChange: (volume) => usePlayerStore.getState().setVolume(volume),
      onToggleMute: () => usePlayerStore.getState().toggleMute(),
    });
    player3D.group.position.set(-0.8, -2, 1);
    scene.add(player3D.group);
    player3DRef.current = player3D;
    return player3D;
  }, []);

  // 更新3D播放器状态
  const updatePlayer3D = useCallback((dt: number) => {
    if (player3DRef.current) {
      const state = usePlayerStore.getState();
      player3DRef.current.update({
        isPlaying: state.isPlaying,
        progress: state.progress,
        buffered: state.buffered,
        currentTime: state.currentTime,
        duration: state.duration,
        volume: state.volume,
        isMuted: state.isMuted,
      }, dt);
    }
  }, []);

  // 清理资源
  const dispose = useCallback(() => {
    if (player3DRef.current) {
      player3DRef.current.dispose();
      player3DRef.current = null;
    }
  }, []);

  return {
    player3DRef,
    handleMouseDown,
    handleMouseMove,
    handleMouseUp,
    updateCamera,
    createPlayer3D,
    updatePlayer3D,
    dispose,
  };
}
