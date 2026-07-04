import { useRef, useCallback } from "react";
import * as THREE from "three";
import { starsVertexShader } from "../shaders/stars.vert.glsl";
import { starsFragmentShader } from "../shaders/stars.frag.glsl";

export function useStars() {
  const starsRef = useRef<THREE.Points | null>(null);

  const createStars = useCallback((scene: THREE.Scene) => {
    if (starsRef.current) return;

    const STAR_COUNT = 5000;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(STAR_COUNT * 3);
    const sizes = new Float32Array(STAR_COUNT);
    const twinklePhases = new Float32Array(STAR_COUNT);
    const colors = new Float32Array(STAR_COUNT * 3);

    for (let i = 0; i < STAR_COUNT; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 2 - 1);
      const r = 12 + Math.random() * 40;

      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);

      sizes[i] = 0.8 + Math.random() * 3.0;
      twinklePhases[i] = Math.random() * Math.PI * 2;

      // 多种颜色混合：蓝白、暖黄、淡紫、青色
      const t = Math.random();
      if (t < 0.45) {
        // 蓝白
        colors[i * 3] = 0.85 + Math.random() * 0.15;
        colors[i * 3 + 1] = 0.9 + Math.random() * 0.1;
        colors[i * 3 + 2] = 1.0;
      } else if (t < 0.7) {
        // 暖黄
        colors[i * 3] = 1.0;
        colors[i * 3 + 1] = 0.92 + Math.random() * 0.08;
        colors[i * 3 + 2] = 0.7 + Math.random() * 0.2;
      } else if (t < 0.85) {
        // 淡紫
        colors[i * 3] = 0.88 + Math.random() * 0.12;
        colors[i * 3 + 1] = 0.82 + Math.random() * 0.08;
        colors[i * 3 + 2] = 1.0;
      } else {
        // 青色
        colors[i * 3] = 0.7 + Math.random() * 0.1;
        colors[i * 3 + 1] = 0.95 + Math.random() * 0.05;
        colors[i * 3 + 2] = 0.95 + Math.random() * 0.05;
      }
    }

    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute("aPhase", new THREE.BufferAttribute(twinklePhases, 1));
    geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));

    const starUniforms = {
      uTime: { value: 0 },
      uPixel: { value: window.devicePixelRatio },
      uEnergy: { value: 0 },
      uIsPlaying: { value: 0 },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: starUniforms,
      vertexShader: starsVertexShader,
      fragmentShader: starsFragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });

    const stars = new THREE.Points(geo, mat);
    stars.renderOrder = 1;
    stars.position.set(-0.8, 0, 0);
    scene.add(stars);
    starsRef.current = stars;
  }, []);

  // 更新星空闪烁 + 音频响应
  const update = useCallback((dt: number, energy?: number, isPlaying?: boolean) => {
    if (starsRef.current) {
      const mat = starsRef.current.material as THREE.ShaderMaterial;
      mat.uniforms.uTime.value += dt;
      if (energy !== undefined) mat.uniforms.uEnergy.value = energy;
      if (isPlaying !== undefined) mat.uniforms.uIsPlaying.value = isPlaying ? 1.0 : 0.0;
    }
  }, []);

  const dispose = useCallback((scene: THREE.Scene | null) => {
    if (starsRef.current) {
      scene?.remove(starsRef.current);
      starsRef.current.geometry.dispose();
      (starsRef.current.material as THREE.ShaderMaterial).dispose();
      starsRef.current = null;
    }
  }, []);

  return {
    starsRef,
    createStars,
    update,
    dispose,
  };
}
