"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import gsap from "gsap";
import { usePlayerStore } from "@/stores/player";
import { LyricsPanel } from "./LyricsPanel";
import { useAudioSpectrum } from "../hooks/useAudioSpectrum";
import { useThreeScene } from "./immersive/hooks/useThreeScene";
import { useParticles } from "./immersive/hooks/useParticles";
import { useStarRiver } from "./immersive/hooks/useStarRiver";
import { useStars } from "./immersive/hooks/useStars";
import { useCameraControls } from "./immersive/hooks/useCameraControls";
import { useAnimationLoop } from "./immersive/hooks/useAnimationLoop";
import { ImmersiveCanvas } from "./immersive/ImmersiveCanvas";
import { ImmersiveHeader } from "./immersive/ImmersiveHeader";

interface ImmersiveViewProps {
  visible: boolean;
  onClose: () => void;
  audioRef?: React.RefObject<HTMLAudioElement | null>;
}

/**
 * 沉浸式视图
 * 完全复刻 Mineradio 的实现
 */
export function ImmersiveView({ visible, onClose, audioRef: externalAudioRef }: ImmersiveViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [shouldRender, setShouldRender] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const isAnimatingRef = useRef(false);

  const { current, currentTime, isPlaying } = usePlayerStore();

  // Three.js 场景管理
  const {
    rendererRef,
    sceneRef,
    cameraRef,
    initScene,
    handleResize: handleSceneResize,
    dispose: disposeScene,
  } = useThreeScene();

  // 粒子系统
  const {
    uniformsRef,
    createParticles,
    updateBloomUniforms,
    dispose: disposeParticles,
  } = useParticles();

  // 星空粒子
  const {
    createStarRiver,
    update: updateStarRiver,
    dispose: disposeStarRiver,
  } = useStarRiver();

  // 静态星星
  const {
    createStars,
    update: updateStars,
    dispose: disposeStars,
  } = useStars();

  // 摄像机控制
  const {
    handleMouseDown: handleCameraMouseDown,
    handleMouseMove: handleCameraMouseMove,
    handleMouseUp: handleCameraMouseUp,
    updateCamera,
    createPlayer3D,
    updatePlayer3D,
    dispose: disposeCameraControls,
  } = useCameraControls();

  // 动画循环
  const {
    updateSpectrum,
    resetSpectrum,
    startAnimation,
    stopAnimation,
  } = useAnimationLoop();

  // 当音乐暂停时，重置频谱数据
  useEffect(() => {
    if (!isPlaying) {
      resetSpectrum();
    }
  }, [isPlaying, resetSpectrum]);

  // 滑入/滑出动画（使用 CSS transition，GPU 加速）
  useEffect(() => {
    if (visible) {
      // 显示：先渲染 DOM，下一帧触发滑入动画
      setShouldRender(true);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setIsVisible(true);
        });
      });
    } else if (shouldRender) {
      // 隐藏：先执行滑出动画，动画结束后移除 DOM
      setIsVisible(false);
    }
  }, [visible, shouldRender]);

  // 滑出动画完成后移除 DOM
  useEffect(() => {
    if (!isVisible && shouldRender) {
      const timer = setTimeout(() => {
        setShouldRender(false);
      }, 400); // 与 CSS transition 时长一致
      return () => clearTimeout(timer);
    }
  }, [isVisible, shouldRender]);

  // 音频频谱分析 Hook
  const internalAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioRef = externalAudioRef || internalAudioRef;

  // 使用 useCallback 保持回调引用稳定，避免无限循环
  const handleSpectrum = useCallback((spectrum: { bass: number; mid: number; treble: number; energy: number }) => {
    updateSpectrum(spectrum);
  }, [updateSpectrum]);
  useAudioSpectrum(audioRef, isPlaying, handleSpectrum);

  // 鼠标事件处理（包装摄像机控制）
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (cameraRef.current) {
      handleCameraMouseDown(e, cameraRef.current);
    }
  }, [handleCameraMouseDown, cameraRef]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (cameraRef.current) {
      handleCameraMouseMove(e, cameraRef.current);
    }
  }, [handleCameraMouseMove, cameraRef]);

  const handleMouseUp = useCallback((e: React.MouseEvent) => {
    handleCameraMouseUp();
  }, [handleCameraMouseUp]);

  // 初始化（与滑入动画并行执行）
  useEffect(() => {
    if (!shouldRender) return;

    // 使用 requestAnimationFrame 确保 canvas 已挂载
    const timer = requestAnimationFrame(() => {
      // 初始化场景
      const canvas = canvasRef.current;
      if (!canvas) return;

      const scene = initScene(canvas);
      if (!scene) return;

      // 添加事件监听
      window.addEventListener("resize", handleSceneResize);
      window.addEventListener("mouseup", handleCameraMouseUp);

      // 创建星空和星星（同步）
      createStarRiver(scene.scene);
      createStars(scene.scene);

      // 创建3D播放器
      createPlayer3D(scene.scene);

      // 创建粒子系统（异步），然后开始动画循环
      createParticles(scene.scene, current?.cover || "").then(() => {
        // 开始动画循环
        startAnimation(
          scene.renderer,
          scene.scene,
          scene.camera,
          uniformsRef.current,
          () => usePlayerStore.getState().isPlaying,
          {
            updateStarRiver,
            updateStars,
            updateBloomUniforms,
            updateCamera: (camera) => updateCamera(camera),
            updatePlayer3D,
          }
        );

        // 进入动画
        if (uniformsRef.current) {
          gsap.to(uniformsRef.current.uProgress, {
            value: 1,
            duration: 1.5,
            ease: "power2.out",
          });
        }
      });
    });

    return () => {
      cancelAnimationFrame(timer);
      // 移除事件监听
      window.removeEventListener("resize", handleSceneResize);
      window.removeEventListener("mouseup", handleCameraMouseUp);

      // 停止动画循环
      stopAnimation();

      // 清理资源
      disposeCameraControls();
      if (sceneRef.current) {
        disposeParticles(sceneRef.current);
        disposeStarRiver(sceneRef.current);
        disposeStars(sceneRef.current);
      }
      disposeScene();
    };
  }, [
    shouldRender,
    current?.cover,
    initScene,
    handleSceneResize,
    handleCameraMouseUp,
    createParticles,
    createStarRiver,
    createStars,
    createPlayer3D,
    startAnimation,
    stopAnimation,
    updateStarRiver,
    updateStars,
    updateBloomUniforms,
    updateCamera,
    updatePlayer3D,
    uniformsRef,
    disposeScene,
    disposeParticles,
    disposeStarRiver,
    disposeStars,
    disposeCameraControls,
    sceneRef,
  ]);

  // 处理 ESC 键关闭（触发滑出动画）
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && visible) {
        // 触发滑出动画，通过设置 visible 为 false
        // 这里直接调用 onClose，由父组件控制 visible 状态
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [visible, onClose]);

  if (!shouldRender) return null;

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-[100] bg-black"
      style={{
        transform: isVisible ? "translateY(0)" : "translateY(100%)",
        transition: "transform 0.4s cubic-bezier(0.4, 0, 0.2, 1)",
        willChange: "transform",
      }}
    >
      {/* Three.js 画布 */}
      <ImmersiveCanvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      />

      {/* 顶部拖拽区域 + 歌曲信息 + 关闭按钮 */}
      <ImmersiveHeader current={current} onClose={onClose} />

      {/* 歌词面板 */}
      <LyricsPanel visible={visible} />
    </div>
  );
}
