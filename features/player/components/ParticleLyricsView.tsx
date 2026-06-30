"use client";

import { useEffect, useRef, useCallback } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { usePlayerStore } from "@/stores/player";
import { useLyrics } from "@/features/player/hooks/useLyrics";

interface ParticleLyricsViewProps {
  visible: boolean;
  onClose: () => void;
}

/**
 * 粒子歌词视图
 * 参考 Mineradio 的实现：Canvas 纹理 + 多层 Mesh + 粒子效果
 */
export function ParticleLyricsView({ visible, onClose }: ParticleLyricsViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const frameRef = useRef<number>(0);
  const uniformsRef = useRef<any>(null);
  const lyricGroupRef = useRef<THREE.Group | null>(null);
  const starRiverRef = useRef<THREE.Points | null>(null);

  const { current, currentTime, isPlaying } = usePlayerStore();
  const { lyrics, currentLineIndex, updateCurrentLine } = useLyrics();

  // 粒子网格大小
  const GRID_SIZE = 80;
  const PARTICLE_COUNT = GRID_SIZE * GRID_SIZE;

  // 初始化 Three.js 场景
  const initScene = useCallback(() => {
    if (!containerRef.current) return;

    const width = window.innerWidth;
    const height = window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 1);
    containerRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
    camera.position.z = 5;
    cameraRef.current = camera;

    // 创建歌词组
    const lyricGroup = new THREE.Group();
    lyricGroup.renderOrder = 38;
    scene.add(lyricGroup);
    lyricGroupRef.current = lyricGroup;

    return { renderer, scene, camera };
  }, []);

  // 创建粒子几何体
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

  // 创建粒子材质
  const createParticleMaterial = useCallback((coverTexture: THREE.Texture) => {
    const vertexShader = `
      uniform float uTime;
      uniform float uProgress;
      uniform float uHasCover;
      uniform sampler2D uCoverTex;
      uniform float uBass;
      uniform float uBeat;

      attribute vec2 aUv;
      attribute float aRand;

      varying vec3 vColor;
      varying float vAlpha;
      varying float vGlow;

      float hash11(float p) {
        return fract(sin(p * 127.1) * 43758.5453123);
      }

      void main() {
        vec3 coverColor = texture2D(uCoverTex, aUv).rgb;
        vColor = mix(vec3(0.6, 0.7, 0.8), coverColor, uHasCover);

        vec3 pos = position;

        float enterProgress = uProgress;
        float delay = aRand * 0.3;
        float t = clamp(enterProgress - delay, 0.0, 1.0);
        t = t * t * (3.0 - 2.0 * t);

        vec3 centerPos = vec3(0.0, 0.0, 0.0);
        pos = mix(centerPos, pos, t);

        float audioEffect = uBass * 0.1 + uBeat * 0.2;
        pos.z += audioEffect * aRand;

        float noise = hash11(aRand * 931.7);
        float angle = aRand * 6.2831 + uTime * 0.5;
        float radius = 0.3 + noise * 0.2;

        pos.x += sin(angle) * radius * (1.0 - t) * 0.3;
        pos.y += cos(angle) * radius * (1.0 - t) * 0.3;

        vAlpha = t;
        vGlow = 0.5 + 0.5 * sin(uTime * 2.0 + aRand * 6.2831);

        float size = 0.06 + aRand * 0.02 + audioEffect * 0.01;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = size * (300.0 / -mvPosition.z);
        gl_Position = projectionMatrix * mvPosition;
      }
    `;

    const fragmentShader = `
      uniform float uTime;
      uniform float uBeat;

      varying vec3 vColor;
      varying float vAlpha;
      varying float vGlow;

      void main() {
        vec2 center = gl_PointCoord - 0.5;
        float dist = length(center);
        if (dist > 0.5) discard;

        float alpha = 1.0 - smoothstep(0.3, 0.5, dist);
        alpha *= vAlpha;

        float glow = exp(-dist * 4.0) * 0.3 * vGlow;
        vec3 color = vColor + glow;
        color *= 1.0 + uBeat * 0.2;

        gl_FragColor = vec4(color, alpha);
      }
    `;

    const uniforms = {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uHasCover: { value: coverTexture ? 1.0 : 0.0 },
      uCoverTex: { value: coverTexture },
      uBass: { value: 0 },
      uBeat: { value: 0 },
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

  // 创建歌词文字纹理（参考 Mineradio 的 makeLyricMask）
  const createLyricTexture = useCallback((text: string): { texture: THREE.CanvasTexture; width: number; height: number } => {
    const canvas = document.createElement("canvas");
    const W = 2048;
    const H = 384;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d")!;

    ctx.clearRect(0, 0, W, H);

    // 计算字体大小
    let fontSize = 128;
    const maxWidth = W - 190;
    ctx.font = `bold ${fontSize}px 'PingFang SC', 'Microsoft YaHei', sans-serif`;

    while (ctx.measureText(text).width > maxWidth && fontSize > 42) {
      fontSize -= 4;
      ctx.font = `bold ${fontSize}px 'PingFang SC', 'Microsoft YaHei', sans-serif`;
    }

    const textWidth = ctx.measureText(text).width;

    // 绘制文字
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `bold ${fontSize}px 'PingFang SC', 'Microsoft YaHei', sans-serif`;

    // 发光效果
    ctx.shadowColor = "rgba(168, 246, 255, 0.6)";
    ctx.shadowBlur = 20;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(text, W / 2, H / 2);

    // 再次绘制以增强发光
    ctx.shadowColor = "rgba(143, 233, 255, 0.4)";
    ctx.shadowBlur = 40;
    ctx.fillText(text, W / 2, H / 2);

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;

    return { texture, width: textWidth / W, height: fontSize / H };
  }, []);

  // 创建歌词 Mesh（参考 Mineradio 的 buildLyricMesh）
  const createLyricMesh = useCallback((text: string, isActive: boolean) => {
    if (!lyricGroupRef.current) return;

    const { texture, width, height } = createLyricTexture(text);

    // 计算世界尺寸
    const worldW = 6.10;
    const worldH = worldW * height;
    const textWorldW = worldW * width;

    const group = new THREE.Group();
    group.renderOrder = 42;
    group.position.set(0, 0.20, 1.46);
    group.scale.setScalar(isActive ? 1.0 : 0.9);

    // 文字 Mesh
    const textGeo = new THREE.PlaneGeometry(worldW, worldH, 1, 1);
    const textMat = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: isActive ? 1 : 0.5,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
    });
    const textMesh = new THREE.Mesh(textGeo, textMat);
    textMesh.renderOrder = 43;
    group.add(textMesh);

    // 发光 Mesh
    const glowMat = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: isActive ? 0.3 : 0.1,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      color: new THREE.Color(0x9cffdf),
    });
    const glowMesh = new THREE.Mesh(new THREE.PlaneGeometry(worldW * 1.1, worldH * 1.2, 1, 1), glowMat);
    glowMesh.renderOrder = 41;
    glowMesh.position.set(0, 0, -0.02);
    group.add(glowMesh);

    // 粒子火花
    const sparkCount = 50;
    const sparkGeo = new THREE.BufferGeometry();
    const sparkPos = new Float32Array(sparkCount * 3);
    const sparkSeed = new Float32Array(sparkCount);
    for (let i = 0; i < sparkCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const ring = 0.78 + Math.pow(Math.random(), 1.45) * 0.58;
      const rx = textWorldW * 0.5 + 0.1;
      const ry = worldH * 0.5 + 0.08;
      sparkPos[i * 3] = Math.cos(angle) * rx * ring;
      sparkPos[i * 3 + 1] = Math.sin(angle) * ry * ring;
      sparkPos[i * 3 + 2] = (Math.random() - 0.5) * 0.24;
      sparkSeed[i] = Math.random() * 1000;
    }
    sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
    sparkGeo.setAttribute("seed", new THREE.BufferAttribute(sparkSeed, 1));

    const sparkMat = new THREE.ShaderMaterial({
      uniforms: {
        uSize: { value: 0.052 },
        uOpacity: { value: isActive ? 0.6 : 0 },
        uColor: { value: new THREE.Color(0xfff7d2) },
      },
      vertexShader: `
        attribute float seed;
        uniform float uSize;
        varying float vSeed;
        void main() {
          vSeed = seed;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float jitter = 0.58 + fract(sin(seed * 19.17) * 43758.5453) * 1.18;
          gl_PointSize = uSize * jitter * 120.0 / max(0.35, -mv.z);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        uniform vec3 uColor;
        varying float vSeed;
        void main() {
          vec2 center = gl_PointCoord - 0.5;
          float dist = length(center);
          if (dist > 0.5) discard;
          float alpha = (1.0 - dist * 2.0) * uOpacity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });

    const sparks = new THREE.Points(sparkGeo, sparkMat);
    sparks.renderOrder = 45;
    group.add(sparks);

    // 动画进入
    if (isActive) {
      gsap.fromTo(group.scale, { x: 0.7, y: 0.7, z: 1 }, { x: 1, y: 1, z: 1, duration: 0.9, ease: "back.out(1.8)" });
      gsap.fromTo(group.rotation, { x: 0.3, y: -0.3 }, { x: 0, y: 0, duration: 0.9, ease: "power2.out" });
      gsap.fromTo(textMat, { opacity: 0 }, { opacity: 1, duration: 0.5 });
      gsap.fromTo(glowMat, { opacity: 0 }, { opacity: 0.3, duration: 0.7 });
      gsap.fromTo(sparkMat.uniforms.uOpacity, { value: 0 }, { value: 0.6, duration: 0.8 });
    }

    lyricGroupRef.current.add(group);
    return group;
  }, [createLyricTexture]);

  // 创建星空粒子（参考 Mineradio 的 starRiver）
  const createStarRiver = useCallback(() => {
    if (!sceneRef.current || starRiverRef.current) return;

    const count = 420;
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

    // 创建独立的 uTime uniform
    const starRiverUniforms = {
      uTime: { value: 0 },
      uWidth: { value: 4.2 },
      uHeight: { value: 0.58 },
      uOpacity: { value: 0 },
      uColorA: { value: new THREE.Color(0x9cffdf) },
      uColorB: { value: new THREE.Color(0xfff7d2) },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: starRiverUniforms,
      vertexShader: `
        attribute float seed, lane, depthSeed;
        uniform float uTime, uWidth, uHeight;
        varying float vSeed, vLane, vGlow;
        float hash(float n) { return fract(sin(n) * 43758.5453123); }
        void main() {
          float laneBand = floor(lane * 5.0);
          float speed = 0.030 + hash(seed * 1.71) * 0.055 + laneBand * 0.005;
          float flow = fract(hash(seed * 2.13) + uTime * speed);
          float x = (flow - 0.5) * uWidth * (1.08 + hash(seed * 5.1) * 0.18);
          float curve = sin(flow * 6.2831853 * (0.92 + hash(seed * 4.0) * 0.46) + seed * 0.071 + uTime * 0.34);
          float breath = sin(uTime * (0.42 + hash(seed * 6.9) * 0.42) + seed * 0.093);
          float y = (laneBand - 2.0) * uHeight * 0.135 + curve * uHeight * (0.20 + hash(seed * 9.0) * 0.18) + breath * uHeight * 0.10;
          float z = -0.08 + (depthSeed - 0.5) * 0.44;
          vec3 pos = vec3(x, y, z);
          float edge = smoothstep(0.0, 0.18, flow) * (1.0 - smoothstep(0.82, 1.0, flow));
          vSeed = seed;
          vLane = lane;
          vGlow = edge * (0.62 + 0.38 * sin(uTime * (0.9 + hash(seed * 8.0) * 0.7) + seed));
          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          float dist = max(0.45, -mv.z);
          float size = (0.030 + hash(seed * 12.0) * 0.040 + vGlow * 0.024) * 1.0;
          gl_PointSize = clamp(size * 120.0 / dist, 1.0, 7.2);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColorA, uColorB;
        uniform float uOpacity, uTime;
        varying float vSeed, vLane, vGlow;
        void main() {
          vec2 center = gl_PointCoord - 0.5;
          float dist = length(center);
          if (dist > 0.5) discard;
          float tw = pow(0.5 + 0.5 * sin(uTime * (0.55 + fract(vSeed) * 0.35) + vSeed), 4.0);
          vec3 col = mix(uColorA, uColorB, smoothstep(0.12, 0.92, vLane) * 0.45 + tw * 0.42 + vGlow * 0.26);
          float alpha = uOpacity * (0.20 + vGlow * 0.78 + tw * 0.32);
          gl_FragColor = vec4(col * (0.82 + vGlow * 0.72 + tw * 0.32), alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geo, mat);
    points.renderOrder = 45;
    points.position.set(0, 0.20, 1.53);
    sceneRef.current.add(points);
    starRiverRef.current = points;
  }, []);

  // 更新歌词显示
  const updateLyrics = useCallback(() => {
    if (!lyricGroupRef.current) return;

    // 清除旧的歌词
    while (lyricGroupRef.current.children.length > 0) {
      const child = lyricGroupRef.current.children[0];
      lyricGroupRef.current.remove(child);
      // 清理几何体和材质
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
    }

    // 创建新的歌词
    if (lyrics.length > 0 && currentLineIndex >= 0) {
      const currentLine = lyrics[currentLineIndex];
      if (currentLine) {
        createLyricMesh(currentLine.text, true);
      }
    }
  }, [lyrics, currentLineIndex, createLyricMesh]);

  // 渲染循环
  const animate = useCallback(() => {
    if (!rendererRef.current || !sceneRef.current || !cameraRef.current) return;

    frameRef.current = requestAnimationFrame(animate);

    // 更新主粒子系统的时间
    if (uniformsRef.current) {
      uniformsRef.current.uTime.value += 0.016;
      uniformsRef.current.uBass.value = 0.5 + 0.5 * Math.sin(uniformsRef.current.uTime.value * 2);
      uniformsRef.current.uBeat.value = 0.5 + 0.5 * Math.sin(uniformsRef.current.uTime.value * 4);
    }

    // 更新星空粒子
    if (starRiverRef.current) {
      const mat = starRiverRef.current.material as THREE.ShaderMaterial;
      mat.uniforms.uTime.value += 0.016;
      mat.uniforms.uOpacity.value = 0.5;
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

  // 更新当前歌词行
  useEffect(() => {
    if (visible && isPlaying) {
      updateCurrentLine(currentTime);
    }
  }, [visible, currentTime, isPlaying, updateCurrentLine]);

  // 更新歌词显示
  useEffect(() => {
    if (visible) {
      updateLyrics();
    }
  }, [visible, currentLineIndex, updateLyrics]);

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
    loadCoverTexture(current?.cover || "").then((coverTexture) => {
      const material = createParticleMaterial(coverTexture);
      const particles = new THREE.Points(geometry, material);
      scene.scene.add(particles);

      // 播放进入动画
      gsap.to(uniformsRef.current.uProgress, {
        value: 1,
        duration: 1.5,
        ease: "power2.out",
      });
    });

    // 创建星空粒子
    createStarRiver();

    return () => {
      window.removeEventListener("resize", handleResize);
      cancelAnimationFrame(frameRef.current);

      // 清理资源
      if (lyricGroupRef.current) {
        while (lyricGroupRef.current.children.length > 0) {
          const child = lyricGroupRef.current.children[0];
          lyricGroupRef.current.remove(child);
          child.traverse((obj) => {
            if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
              obj.geometry.dispose();
              if (Array.isArray(obj.material)) {
                obj.material.forEach((m) => m.dispose());
              } else {
                obj.material.dispose();
              }
            }
          });
        }
      }

      if (starRiverRef.current) {
        starRiverRef.current.geometry.dispose();
        (starRiverRef.current.material as THREE.ShaderMaterial).dispose();
      }

      if (rendererRef.current) {
        rendererRef.current.dispose();
        rendererRef.current.domElement.remove();
      }
    };
  }, [
    visible,
    current?.cover,
    initScene,
    createParticleGeometry,
    loadCoverTexture,
    createParticleMaterial,
    createStarRiver,
    animate,
    handleResize,
  ]);

  // 处理 ESC 键关闭
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && visible) {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [visible, onClose]);

  if (!visible) return null;

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-[100] cursor-pointer"
      onClick={onClose}
    />
  );
}
