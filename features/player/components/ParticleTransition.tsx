"use client";

import { useEffect, useRef, useCallback } from "react";
import * as THREE from "three";
import gsap from "gsap";

interface ParticleTransitionProps {
  /** 是否显示 */
  visible: boolean;
  /** 封面图片 URL */
  coverUrl?: string;
  /** 动画完成回调 */
  onComplete?: () => void;
}

/**
 * 粒子过渡动画组件
 * 参考 Mineradio 的粒子效果实现
 * 使用 Three.js 渲染粒子，GSAP 控制动画
 */
export function ParticleTransition({
  visible,
  coverUrl,
  onComplete,
}: ParticleTransitionProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const particlesRef = useRef<THREE.Points | null>(null);
  const frameRef = useRef<number>(0);
  const uniformsRef = useRef<any>(null);

  // 粒子网格大小 (Mineradio 使用 118x118)
  const GRID_SIZE = 80;
  const PARTICLE_COUNT = GRID_SIZE * GRID_SIZE;

  // 初始化 Three.js 场景
  const initScene = useCallback(() => {
    if (!containerRef.current) return;

    const width = window.innerWidth;
    const height = window.innerHeight;

    // 创建渲染器
    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    containerRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // 创建场景
    const scene = new THREE.Scene();
    sceneRef.current = scene;

    // 创建相机
    const camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
    camera.position.z = 5;
    cameraRef.current = camera;

    return { renderer, scene, camera };
  }, []);

  // 创建粒子几何体（网格排列）
  const createParticleGeometry = useCallback(() => {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(PARTICLE_COUNT * 3);
    const uvs = new Float32Array(PARTICLE_COUNT * 2);
    const randoms = new Float32Array(PARTICLE_COUNT);

    const PLANE_SIZE = 4.8;
    const texelStep = 1 / GRID_SIZE;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const gx = i % GRID_SIZE;
      const gy = Math.floor(i / GRID_SIZE);

      // UV 坐标（用于采样封面纹理）
      const u = (gx + 0.5) * texelStep;
      const v = (gy + 0.5) * texelStep;
      uvs[i * 2] = u;
      uvs[i * 2 + 1] = v;

      // 位置（平面网格）
      const px = gx / (GRID_SIZE - 1);
      const py = gy / (GRID_SIZE - 1);
      positions[i * 3] = (px - 0.5) * PLANE_SIZE;
      positions[i * 3 + 1] = (py - 0.5) * PLANE_SIZE;
      positions[i * 3 + 2] = 0;

      // 随机值
      randoms[i] = Math.random();
    }

    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aUv", new THREE.BufferAttribute(uvs, 2));
    geometry.setAttribute("aRand", new THREE.BufferAttribute(randoms, 1));

    return geometry;
  }, []);

  // 加载封面纹理
  const loadCoverTexture = useCallback((url: string): Promise<THREE.Texture> => {
    return new Promise((resolve, reject) => {
      const loader = new THREE.TextureLoader();
      loader.load(
        url,
        (texture) => {
          texture.minFilter = THREE.LinearFilter;
          texture.magFilter = THREE.LinearFilter;
          texture.wrapS = THREE.ClampToEdgeWrapping;
          texture.wrapT = THREE.ClampToEdgeWrapping;
          resolve(texture);
        },
        undefined,
        () => {
          // 加载失败，创建默认纹理
          const canvas = document.createElement("canvas");
          canvas.width = 4;
          canvas.height = 4;
          const ctx = canvas.getContext("2d")!;
          ctx.fillStyle = "#1c1c28";
          ctx.fillRect(0, 0, 4, 4);
          const texture = new THREE.CanvasTexture(canvas);
          resolve(texture);
        }
      );
    });
  }, []);

  // 创建粒子材质（参考 Mineradio 的 Shader）
  const createParticleMaterial = useCallback((coverTexture: THREE.Texture) => {
    const vertexShader = `
      uniform float uTime;
      uniform float uProgress;
      uniform float uHasCover;
      uniform sampler2D uCoverTex;

      attribute vec2 aUv;
      attribute float aRand;

      varying vec3 vColor;
      varying float vAlpha;

      // 简单的噪声函数
      float hash11(float p) {
        return fract(sin(p * 127.1) * 43758.5453123);
      }

      void main() {
        // 从封面纹理采样颜色
        vec3 coverColor = texture2D(uCoverTex, aUv).rgb;
        vColor = mix(vec3(0.6, 0.7, 0.8), coverColor, uHasCover);

        // 位置计算
        vec3 pos = position;

        // 进入动画：从中心向外展开
        float enterProgress = uProgress;
        float delay = aRand * 0.3;
        float t = clamp(enterProgress - delay, 0.0, 1.0);
        t = t * t * (3.0 - 2.0 * t); // smoothstep

        // 初始状态：所有粒子在中心
        vec3 centerPos = vec3(0.0, 0.0, 0.0);
        pos = mix(centerPos, pos, t);

        // 添加随机偏移（类似 Mineradio 的加载形态）
        float noise = hash11(aRand * 931.7);
        float angle = aRand * 6.2831 + uTime * 0.5;
        float radius = 0.5 + noise * 0.3;

        pos.x += sin(angle) * radius * (1.0 - t) * 0.5;
        pos.y += cos(angle) * radius * (1.0 - t) * 0.5;
        pos.z += (noise - 0.5) * 0.3 * (1.0 - t);

        // 透明度
        vAlpha = t;

        // 粒子大小
        float size = 0.06 + aRand * 0.02;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = size * (300.0 / -mvPosition.z);
        gl_Position = projectionMatrix * mvPosition;
      }
    `;

    const fragmentShader = `
      uniform float uTime;
      uniform float uProgress;

      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        // 圆形粒子
        vec2 center = gl_PointCoord - 0.5;
        float dist = length(center);
        if (dist > 0.5) discard;

        // 柔和边缘
        float alpha = 1.0 - smoothstep(0.3, 0.5, dist);
        alpha *= vAlpha;

        // 添加发光效果
        float glow = exp(-dist * 4.0) * 0.3;
        vec3 color = vColor + glow;

        gl_FragColor = vec4(color, alpha);
      }
    `;

    const uniforms = {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uHasCover: { value: coverTexture ? 1.0 : 0.0 },
      uCoverTex: { value: coverTexture },
    };

    uniformsRef.current = uniforms;

    return new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }, []);

  // 播放进入动画
  const playEnterAnimation = useCallback(() => {
    if (!uniformsRef.current) return;

    const timeline = gsap.timeline({
      onComplete: () => {
        onComplete?.();
      },
    });

    // 进入动画：粒子从中心向外展开
    timeline.to(uniformsRef.current.uProgress, {
      value: 1,
      duration: 1.5,
      ease: "power2.out",
    });

    return timeline;
  }, [onComplete]);

  // 播放退出动画
  const playExitAnimation = useCallback(() => {
    if (!uniformsRef.current || !particlesRef.current) return;

    const timeline = gsap.timeline({
      onComplete: () => {
        // 清理场景
        if (sceneRef.current && particlesRef.current) {
          sceneRef.current.remove(particlesRef.current);
          particlesRef.current.geometry.dispose();
          (particlesRef.current.material as THREE.ShaderMaterial).dispose();
          particlesRef.current = null;
        }
        onComplete?.();
      },
    });

    // 退出动画：粒子收缩到中心
    timeline.to(uniformsRef.current.uProgress, {
      value: 0,
      duration: 1,
      ease: "power2.in",
    });

    return timeline;
  }, [onComplete]);

  // 渲染循环
  const animate = useCallback(() => {
    if (!rendererRef.current || !sceneRef.current || !cameraRef.current) {
      return;
    }

    frameRef.current = requestAnimationFrame(animate);

    // 更新时间
    if (uniformsRef.current) {
      uniformsRef.current.uTime.value += 0.016;
    }

    rendererRef.current.render(sceneRef.current, cameraRef.current);
  }, []);

  // 处理窗口大小变化
  const handleResize = useCallback(() => {
    if (!rendererRef.current || !cameraRef.current) return;

    const width = window.innerWidth;
    const height = window.innerHeight;

    rendererRef.current.setSize(width, height);
    cameraRef.current.aspect = width / height;
    cameraRef.current.updateProjectionMatrix();
  }, []);

  // 初始化
  useEffect(() => {
    if (!visible) return;

    const scene = initScene();
    if (!scene) return;

    window.addEventListener("resize", handleResize);
    animate();

    // 创建粒子几何体
    const geometry = createParticleGeometry();

    // 加载封面纹理
    loadCoverTexture(coverUrl || "").then((coverTexture) => {
      // 创建材质
      const material = createParticleMaterial(coverTexture);

      // 创建粒子系统
      const particles = new THREE.Points(geometry, material);
      scene.scene.add(particles);
      particlesRef.current = particles;

      // 播放进入动画
      playEnterAnimation();
    });

    return () => {
      window.removeEventListener("resize", handleResize);
      cancelAnimationFrame(frameRef.current);

      // 清理资源
      if (particlesRef.current) {
        particlesRef.current.geometry.dispose();
        (particlesRef.current.material as THREE.ShaderMaterial).dispose();
      }
      if (rendererRef.current) {
        rendererRef.current.dispose();
        rendererRef.current.domElement.remove();
      }
    };
  }, [
    visible,
    coverUrl,
    initScene,
    createParticleGeometry,
    loadCoverTexture,
    createParticleMaterial,
    playEnterAnimation,
    animate,
    handleResize,
  ]);

  if (!visible) return null;

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-[100] pointer-events-none"
      style={{ background: "transparent" }}
    />
  );
}
