import { useRef, useCallback } from "react";
import * as THREE from "three";
import { particleVertexShader } from "../shaders/particle.vert.glsl";
import { particleFragmentShader } from "../shaders/particle.frag.glsl";
import { bloomVertexShader } from "../shaders/bloom.vert.glsl";
import { bloomFragmentShader } from "../shaders/bloom.frag.glsl";

// 粒子网格大小
const GRID_SIZE = 300;
const PARTICLE_COUNT = GRID_SIZE * GRID_SIZE;

export function useParticles() {
  const particlesRef = useRef<THREE.Points | null>(null);
  const bloomParticlesRef = useRef<THREE.Points | null>(null);
  const uniformsRef = useRef<any>(null);

  // 创建 dotTexture（完全复制 Mineradio 的 makeDotTexture）
  const createDotTexture = useCallback(() => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 64;
    const ctx = cv.getContext("2d")!;
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 31);
    g.addColorStop(0.00, "rgba(255,255,255,0.96)");
    g.addColorStop(0.42, "rgba(255,255,255,0.78)");
    g.addColorStop(0.72, "rgba(255,255,255,0.22)");
    g.addColorStop(1.00, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(cv);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  }, []);

  // 创建粒子几何体（完全复制 Mineradio 的 buildCoverParticleGeometry）
  const createParticleGeometry = useCallback(() => {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(PARTICLE_COUNT * 3);
    const uvs = new Float32Array(PARTICLE_COUNT * 2);
    const randoms = new Float32Array(PARTICLE_COUNT);

    const PLANE_SIZE = 6.0;
    const texelStep = 1 / GRID_SIZE;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const gx = i % GRID_SIZE;
      const gy = Math.floor(i / GRID_SIZE);

      uvs[i * 2] = (gx + 0.5) * texelStep;
      uvs[i * 2 + 1] = (gy + 0.5) * texelStep;

      positions[i * 3] = (gx / (GRID_SIZE - 1) - 0.5) * PLANE_SIZE;
      positions[i * 3 + 1] = (gy / (GRID_SIZE - 1) - 0.5) * PLANE_SIZE;
      positions[i * 3 + 2] = 0;

      randoms[i] = Math.random();
    }

    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aUv", new THREE.BufferAttribute(uvs, 2));
    geometry.setAttribute("aRand", new THREE.BufferAttribute(randoms, 1));

    return geometry;
  }, []);

  // 加载封面纹理
  const loadCoverTexture = useCallback((url: string): Promise<THREE.Texture> => {
    return new Promise((resolve) => {
      const loader = new THREE.TextureLoader();
      loader.load(
        url,
        (texture) => {
          texture.minFilter = THREE.LinearFilter;
          texture.magFilter = THREE.LinearFilter;
          resolve(texture);
        },
        undefined,
        () => {
          const canvas = document.createElement("canvas");
          canvas.width = 4;
          canvas.height = 4;
          const ctx = canvas.getContext("2d")!;
          ctx.fillStyle = "#1c1c28";
          ctx.fillRect(0, 0, 4, 4);
          resolve(new THREE.CanvasTexture(canvas));
        }
      );
    });
  }, []);

  // 创建主粒子材质
  const createParticleMaterial = useCallback((coverTexture: THREE.Texture, dotTexture: THREE.Texture) => {
    const uniforms = {
      uTime: { value: 0 },
      uBass: { value: 0 },
      uMid: { value: 0 },
      uTreble: { value: 0 },
      uBeat: { value: 0 },
      uEnergy: { value: 0 },
      uBurstAmt: { value: 0 },
      uPreset: { value: 0 },
      uIntensity: { value: 0.85 },
      uDepth: { value: 1.0 },
      uPointScale: { value: 1.0 },
      uSpeed: { value: 1.0 },
      uTwist: { value: 0 },
      uVinylSpin: { value: 0 },
      uColorBoost: { value: 1.1 },
      uScatter: { value: 0 },
      uCoverRes: { value: 1.0 },
      uBgFade: { value: 0.20 },
      uHasCover: { value: coverTexture ? 1.0 : 0.0 },
      uHasDepth: { value: 0 },
      uEdgeEnabled: { value: 1 },
      uAiBoost: { value: 0 },
      uMouseActive: { value: 0 },
      uPixel: { value: 1.0 },
      uColorMixT: { value: 1.0 },
      uLoading: { value: 0 },
      uCoverTex: { value: coverTexture },
      uPrevCoverTex: { value: coverTexture },
      uEdgeTex: { value: coverTexture },
      uRippleTex: { value: coverTexture },
      uRippleCount: { value: 0.0 },
      uDotTex: { value: dotTexture },
      uMouseXY: { value: new THREE.Vector2(-999, -999) },
      uHandXY: { value: new THREE.Vector2(-999, -999) },
      uHandActive: { value: 0 },
      uGestureGrip: { value: 0 },
      uTintColor: { value: new THREE.Color(0x9db8cf) },
      uTintStrength: { value: 0 },
      uAlpha: { value: 1.0 },
      uParticleDim: { value: 1.0 },
      uProgress: { value: 0 },
    };

    uniformsRef.current = uniforms;

    return new THREE.ShaderMaterial({
      uniforms,
      vertexShader: particleVertexShader,
      fragmentShader: particleFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
  }, []);

  // 创建 bloom 粒子材质
  const createBloomMaterial = useCallback((coverTexture: THREE.Texture, dotTexture: THREE.Texture) => {
    const uniforms = {
      uTime: { value: 0 },
      uBass: { value: 0 },
      uMid: { value: 0 },
      uTreble: { value: 0 },
      uBeat: { value: 0 },
      uEnergy: { value: 0 },
      uBurstAmt: { value: 0 },
      uPreset: { value: 0 },
      uIntensity: { value: 0.85 },
      uDepth: { value: 1.0 },
      uPointScale: { value: 1.0 },
      uSpeed: { value: 1.0 },
      uTwist: { value: 0 },
      uVinylSpin: { value: 0 },
      uColorBoost: { value: 1.1 },
      uScatter: { value: 0 },
      uCoverRes: { value: 1.0 },
      uBgFade: { value: 0.20 },
      uHasCover: { value: coverTexture ? 1.0 : 0.0 },
      uHasDepth: { value: 0 },
      uEdgeEnabled: { value: 1 },
      uAiBoost: { value: 0 },
      uMouseActive: { value: 0 },
      uPixel: { value: 1.0 },
      uColorMixT: { value: 1.0 },
      uLoading: { value: 0 },
      uCoverTex: { value: coverTexture },
      uPrevCoverTex: { value: coverTexture },
      uEdgeTex: { value: coverTexture },
      uRippleTex: { value: coverTexture },
      uRippleCount: { value: 0.0 },
      uDotTex: { value: dotTexture },
      uMouseXY: { value: new THREE.Vector2(-999, -999) },
      uHandXY: { value: new THREE.Vector2(-999, -999) },
      uHandActive: { value: 0 },
      uGestureGrip: { value: 0 },
      uTintColor: { value: new THREE.Color(0x9db8cf) },
      uTintStrength: { value: 0 },
      uAlpha: { value: 1.0 },
      uParticleDim: { value: 1.0 },
      uProgress: { value: 0 },
      uBloomSize: { value: 3.5 },
      uBloomStrength: { value: 1.0 },
    };

    return new THREE.ShaderMaterial({
      uniforms,
      vertexShader: bloomVertexShader,
      fragmentShader: bloomFragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
  }, []);

  // 创建粒子系统
  const createParticles = useCallback((scene: THREE.Scene, coverUrl: string): Promise<void> => {
    const geometry = createParticleGeometry();
    const dotTexture = createDotTexture();

    return loadCoverTexture(coverUrl).then((coverTexture) => {
      const material = createParticleMaterial(coverTexture, dotTexture);
      const particles = new THREE.Points(geometry, material);
      particles.frustumCulled = false;
      particles.renderOrder = 1;
      particles.position.x = -0.8; // 向左偏移
      scene.add(particles);
      particlesRef.current = particles;

      const bloomMaterial = createBloomMaterial(coverTexture, dotTexture);
      const bloomParticles = new THREE.Points(geometry, bloomMaterial);
      bloomParticles.frustumCulled = false;
      bloomParticles.renderOrder = 0;
      bloomParticles.position.x = -0.8; // 向左偏移
      scene.add(bloomParticles);
      bloomParticlesRef.current = bloomParticles;
    });
  }, [createParticleGeometry, createDotTexture, loadCoverTexture, createParticleMaterial, createBloomMaterial]);

  // 更新 bloom 粒子 uniforms
  const updateBloomUniforms = useCallback(() => {
    if (bloomParticlesRef.current && uniformsRef.current) {
      const mat = bloomParticlesRef.current.material as THREE.ShaderMaterial;
      // 同步所有频谱相关的 uniform
      mat.uniforms.uBass.value = uniformsRef.current.uBass.value;
      mat.uniforms.uMid.value = uniformsRef.current.uMid.value;
      mat.uniforms.uTreble.value = uniformsRef.current.uTreble.value;
      mat.uniforms.uBeat.value = uniformsRef.current.uBeat.value;
      mat.uniforms.uEnergy.value = uniformsRef.current.uEnergy.value;
      mat.uniforms.uBurstAmt.value = uniformsRef.current.uBurstAmt.value;
      mat.uniforms.uTime.value = uniformsRef.current.uTime.value;
      mat.uniforms.uBloomStrength.value = 1.0;
    }
  }, []);

  // 清理资源
  const dispose = useCallback((scene: THREE.Scene | null) => {
    if (particlesRef.current) {
      scene?.remove(particlesRef.current);
      particlesRef.current.geometry.dispose();
      (particlesRef.current.material as THREE.ShaderMaterial).dispose();
      particlesRef.current = null;
    }
    if (bloomParticlesRef.current) {
      scene?.remove(bloomParticlesRef.current);
      bloomParticlesRef.current.geometry.dispose();
      (bloomParticlesRef.current.material as THREE.ShaderMaterial).dispose();
      bloomParticlesRef.current = null;
    }
  }, []);

  return {
    particlesRef,
    bloomParticlesRef,
    uniformsRef,
    createParticles,
    updateBloomUniforms,
    dispose,
  };
}
