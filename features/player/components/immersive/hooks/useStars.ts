import { useRef, useCallback } from "react";
import * as THREE from "three";
import { starsVertexShader } from "../shaders/stars.vert.glsl";
import { starsFragmentShader } from "../shaders/stars.frag.glsl";

export function useStars() {
  const starsRef = useRef<THREE.Points | null>(null);

  // 创建星空（静态闪烁星星）
  const createStars = useCallback((scene: THREE.Scene) => {
    if (starsRef.current) return;

    const STAR_COUNT = 3000;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(STAR_COUNT * 3);
    const sizes = new Float32Array(STAR_COUNT);
    const twinklePhases = new Float32Array(STAR_COUNT);

    for (let i = 0; i < STAR_COUNT; i++) {
      // 随机分布在球形空间中
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 2 - 1);
      const r = 15 + Math.random() * 35;

      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);

      // 不同大小的星星
      sizes[i] = 0.5 + Math.random() * 2.5;
      twinklePhases[i] = Math.random() * Math.PI * 2;
    }

    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute("aPhase", new THREE.BufferAttribute(twinklePhases, 1));

    const starUniforms = {
      uTime: { value: 0 },
      uPixel: { value: window.devicePixelRatio },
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
    stars.position.set(-0.8, 0, 0); // 与其他粒子保持一致的左偏移
    scene.add(stars);
    starsRef.current = stars;
  }, []);

  // 更新星空闪烁
  const update = useCallback((dt: number) => {
    if (starsRef.current) {
      const mat = starsRef.current.material as THREE.ShaderMaterial;
      mat.uniforms.uTime.value += dt;
    }
  }, []);

  // 清理资源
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
