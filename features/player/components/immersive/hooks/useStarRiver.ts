import { useRef, useCallback } from "react";
import * as THREE from "three";
import { starRiverVertexShader } from "../shaders/starRiver.vert.glsl";
import { starRiverFragmentShader } from "../shaders/starRiver.frag.glsl";

export function useStarRiver() {
  const starRiverRef = useRef<THREE.Points | null>(null);

  // 创建星空粒子（完全复制 Mineradio 的 ensureLyricStarRiver）
  const createStarRiver = useCallback((scene: THREE.Scene) => {
    if (starRiverRef.current) return;

    // 增加粒子数量
    const count = 1200;
    const geo = new THREE.BufferGeometry();
    const seeds = new Float32Array(count);
    const lanes = new Float32Array(count);
    const depths = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      seeds[i] = Math.random() * 1000;
      lanes[i] = Math.random();
      depths[i] = Math.random();
    }

    geo.setAttribute("seed", new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute("lane", new THREE.BufferAttribute(lanes, 1));
    geo.setAttribute("depthSeed", new THREE.BufferAttribute(depths, 1));

    const starRiverUniforms = {
      uTime: { value: 0 },
      uWidth: { value: 8.0 },   // 增加宽度
      uHeight: { value: 1.2 },  // 增加高度
      uOpacity: { value: 0 },
      uColorA: { value: new THREE.Color(0x9cffdf) },
      uColorB: { value: new THREE.Color(0xfff7d2) },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: starRiverUniforms,
      vertexShader: starRiverVertexShader,
      fragmentShader: starRiverFragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geo, mat);
    points.renderOrder = 45;
    points.position.set(-0.8, 0.20, 1.53); // 与其他粒子保持一致的左偏移
    scene.add(points);
    starRiverRef.current = points;
  }, []);

  // 更新星空粒子
  const update = useCallback((dt: number) => {
    if (starRiverRef.current) {
      const mat = starRiverRef.current.material as THREE.ShaderMaterial;
      mat.uniforms.uTime.value += dt;
      mat.uniforms.uOpacity.value = 0.8;
    }
  }, []);

  // 清理资源
  const dispose = useCallback((scene: THREE.Scene | null) => {
    if (starRiverRef.current) {
      scene?.remove(starRiverRef.current);
      starRiverRef.current.geometry.dispose();
      (starRiverRef.current.material as THREE.ShaderMaterial).dispose();
      starRiverRef.current = null;
    }
  }, []);

  return {
    starRiverRef,
    createStarRiver,
    update,
    dispose,
  };
}
