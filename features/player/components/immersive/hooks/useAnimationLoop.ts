import { useRef, useCallback } from "react";
import * as THREE from "three";

interface SpectrumData {
  bass: number;
  mid: number;
  treble: number;
  energy: number;
}

export function useAnimationLoop() {
  const frameRef = useRef<number>(0);
  // 频谱数据平滑处理（Lerp）
  const currentVisualRef = useRef({ bass: 0, mid: 0, treble: 0 });
  const spectrumDataRef = useRef<SpectrumData>({ bass: 0, mid: 0, treble: 0, energy: 0 });

  // 更新频谱数据（由外部调用）
  const updateSpectrum = useCallback((spectrum: SpectrumData) => {
    spectrumDataRef.current = spectrum;
  }, []);

  // 重置频谱数据
  const resetSpectrum = useCallback(() => {
    spectrumDataRef.current = { bass: 0, mid: 0, treble: 0, energy: 0 };
  }, []);

  // 更新 uniforms（在动画循环中调用）
  const updateUniforms = useCallback((uniforms: any, time: number, dt: number, isPlaying: boolean) => {
    if (!uniforms) return;

    // 只有在播放时才快速增加时间
    if (isPlaying) {
      uniforms.uTime.value += dt;
    } else {
      // 暂停时时间几乎停止（只增加 1/10 的速度）
      uniforms.uTime.value += dt * 0.1;
    }

    // 获取频谱数据
    const target = spectrumDataRef.current;
    const hasSpectrumData = target.bass > 0.01 || target.mid > 0.01 || target.treble > 0.01;

    if (hasSpectrumData) {
      // 使用频谱数据（Lerp 平滑处理）
      const lerpFactor = 0.2; // 适中的响应速度
      currentVisualRef.current.bass += (target.bass - currentVisualRef.current.bass) * lerpFactor;
      currentVisualRef.current.mid += (target.mid - currentVisualRef.current.mid) * lerpFactor;
      currentVisualRef.current.treble += (target.treble - currentVisualRef.current.treble) * lerpFactor;

      // 非线性映射：增强对比度，使节奏更明显
      const compress = (v: number) => Math.pow(v, 0.6); // 压缩动态范围
      const bass = compress(currentVisualRef.current.bass);
      const mid = compress(currentVisualRef.current.mid);
      const treble = compress(currentVisualRef.current.treble);
      const energy = compress(target.energy);

      // 应用到 uniforms（适中的增强倍数）
      uniforms.uBass.value = bass * 1.5;
      uniforms.uMid.value = mid * 1.2;
      uniforms.uTreble.value = treble * 1.0;
      uniforms.uBeat.value = energy * 1.3;
      uniforms.uEnergy.value = energy * 1.2;
      uniforms.uBurstAmt.value = energy * 0.8;

      uniforms.uIntensity.value = 1.2;
      uniforms.uSpeed.value = 1.3;
    } else {
      // 没有频谱数据时，使用默认动画
      const t = time;
      const defaultBass = 0.3 + 0.2 * Math.sin(t * 0.5);
      const defaultMid = 0.25 + 0.15 * Math.sin(t * 0.7 + 1.0);
      const defaultTreble = 0.2 + 0.1 * Math.sin(t * 1.2 + 2.0);
      const defaultEnergy = 0.3 + 0.15 * Math.sin(t * 0.3);

      uniforms.uBass.value = defaultBass;
      uniforms.uMid.value = defaultMid;
      uniforms.uTreble.value = defaultTreble;
      uniforms.uBeat.value = defaultEnergy;
      uniforms.uEnergy.value = defaultEnergy;
      uniforms.uBurstAmt.value = defaultEnergy * 0.3;

      uniforms.uIntensity.value = 0.85;
      uniforms.uSpeed.value = 0.8;
    }
  }, []);

  // 开始动画循环
  const startAnimation = useCallback((
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    uniforms: any,
    getIsPlaying: () => boolean,
    callbacks: {
      updateStarRiver?: (dt: number) => void;
      updateStars?: (dt: number, energy?: number, isPlaying?: boolean) => void;
      updateBloomUniforms?: () => void;
      updateCamera?: (camera: THREE.PerspectiveCamera) => void;
      updatePlayer3D?: (dt: number) => void;
    }
  ) => {
    const animate = () => {
      frameRef.current = requestAnimationFrame(animate);

      try {
        const dt = 0.016; // 固定时间步长
        const time = uniforms?.uTime.value || 0;

        // 更新 uniforms
        updateUniforms(uniforms, time, dt, getIsPlaying());

        // 更新星空粒子
        callbacks.updateStarRiver?.(dt);

        // 更新星空闪烁
        callbacks.updateStars?.(dt, spectrumDataRef.current.energy, getIsPlaying());

        // 更新 bloom 粒子
        callbacks.updateBloomUniforms?.();

        // 更新摄像机位置
        callbacks.updateCamera?.(camera);

        // 更新3D播放器状态
        callbacks.updatePlayer3D?.(dt);

        renderer.render(scene, camera);
      } catch (error) {
        console.error('[AnimationLoop] Error:', error);
        cancelAnimationFrame(frameRef.current);
      }
    };

    animate();
  }, [updateUniforms]);

  // 停止动画循环
  const stopAnimation = useCallback(() => {
    cancelAnimationFrame(frameRef.current);
  }, []);

  return {
    spectrumDataRef,
    updateSpectrum,
    resetSpectrum,
    startAnimation,
    stopAnimation,
  };
}
