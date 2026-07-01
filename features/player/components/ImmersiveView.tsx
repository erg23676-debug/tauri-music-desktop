"use client";

import { useEffect, useRef, useCallback } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { usePlayerStore } from "@/stores/player";
import { LyricsPanel } from "./LyricsPanel";
import { Player3D } from "./three-player/Player3D";
import { useAudioSpectrum } from "../hooks/useAudioSpectrum";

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
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const frameRef = useRef<number>(0);
  const uniformsRef = useRef<any>(null);
  const particlesRef = useRef<THREE.Points | null>(null);
  const bloomParticlesRef = useRef<THREE.Points | null>(null);
  const starRiverRef = useRef<THREE.Points | null>(null);
  const starsRef = useRef<THREE.Points | null>(null);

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

  // 频谱数据平滑处理（Lerp）
  const currentVisualRef = useRef({ bass: 0, mid: 0, treble: 0 });
  const spectrumDataRef = useRef({ bass: 0, mid: 0, treble: 0, energy: 0 });

  const { current, currentTime, isPlaying } = usePlayerStore();

  // 当音乐暂停时，重置频谱数据
  useEffect(() => {
    if (!isPlaying) {
      spectrumDataRef.current = { bass: 0, mid: 0, treble: 0, energy: 0 };
    }
  }, [isPlaying]);

  // 音频频谱分析 Hook
  // 从后端查询当前时间点的频谱数据，用于驱动粒子动画
  const internalAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioRef = externalAudioRef || internalAudioRef;
  
  // 使用 useCallback 保持回调引用稳定，避免无限循环
  const handleSpectrum = useCallback((spectrum: { bass: number; mid: number; treble: number; energy: number }) => {
    spectrumDataRef.current = spectrum;
  }, []);
  useAudioSpectrum(audioRef, isPlaying, handleSpectrum);

  // 粒子网格大小（提高分辨率）
  const GRID_SIZE = 300;
  const PARTICLE_COUNT = GRID_SIZE * GRID_SIZE;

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

  // 初始化 Three.js 场景
  const initScene = useCallback(() => {
    if (!canvasRef.current) return;

    const width = window.innerWidth;
    const height = window.innerHeight;

    // 创建渲染器（完全复制 Mineradio）
    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.domElement.style.background = "transparent";
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    canvasRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // 创建场景
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000); // 纯黑背景
    sceneRef.current = scene;

    // 创建相机
    const camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
    camera.position.z = 5;
    cameraRef.current = camera;

    return { renderer, scene, camera };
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

  // 创建主粒子材质（完全复制 Mineradio 的 vs 和 fs）
  const createParticleMaterial = useCallback((coverTexture: THREE.Texture, dotTexture: THREE.Texture) => {
    // 完全复制 Mineradio 的顶点 Shader
    const vertexShader = `
      precision highp float;
      uniform float uTime, uBass, uMid, uTreble, uBeat, uEnergy, uBurstAmt;
      uniform float uPreset, uIntensity, uDepth, uPointScale, uSpeed, uTwist;
      uniform float uVinylSpin;
      uniform float uColorBoost, uScatter, uCoverRes, uBgFade;
      uniform float uHasCover, uHasDepth, uEdgeEnabled, uAiBoost;
      uniform float uMouseActive, uPixel, uColorMixT, uLoading;
      uniform sampler2D uCoverTex, uPrevCoverTex, uEdgeTex, uRippleTex;
      uniform float uRippleCount;
      uniform vec2 uMouseXY, uHandXY;
      uniform float uHandActive, uGestureGrip;
      uniform vec3 uTintColor;
      uniform float uTintStrength;
      uniform float uProgress;
      attribute vec2 aUv;
      attribute float aRand;
      varying vec3 vColor;
      varying float vBright, vRipple, vEdgeBoost, vAlpha, vSourceLum;

      #define PI 3.14159265359

      vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
      vec4 mod289v(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
      vec4 perm(vec4 x){return mod289v(((x*34.0)+1.0)*x);}
      float snoise(vec3 v){
        const vec2 C=vec2(1.0/6.0,1.0/3.0);
        const vec4 D=vec4(0.0,0.5,1.0,2.0);
        vec3 i=floor(v+dot(v,C.yyy));
        vec3 x0=v-i+dot(i,C.xxx);
        vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g;
        vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
        vec3 x1=x0-i1+C.xxx;
        vec3 x2=x0-i2+C.yyy;
        vec3 x3=x0-D.yyy;
        i=mod289(i);
        vec4 p=perm(perm(perm(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
        float n_=0.142857142857;
        vec3 ns=n_*D.wyz-D.xzx;
        vec4 j=p-49.0*floor(p*ns.z*ns.z);
        vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
        vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy;
        vec4 h=1.0-abs(x)-abs(y);
        vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
        vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0;
        vec4 sh=-step(h,vec4(0.0));
        vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
        vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
        vec4 norm=inversesqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
        p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
        vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
        m=m*m;
        return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
      }

      float hash11(float p) {
        return fract(sin(p * 127.1) * 43758.5453123);
      }

      vec2 safeCoverUv(vec2 uv) {
        return clamp(uv, vec2(0.0012), vec2(0.9988));
      }

      vec3 sampleNewCoverColor(vec2 uv) {
        return texture2D(uCoverTex, safeCoverUv(uv)).rgb;
      }

      vec3 samplePrevCoverColor(vec2 uv) {
        return texture2D(uPrevCoverTex, safeCoverUv(uv)).rgb;
      }

      vec4 sampleEdgeColor(vec2 uv) {
        return texture2D(uEdgeTex, safeCoverUv(uv));
      }

      float rippleSumAt(vec2 p, out float maxAmp) {
        float sum = 0.0; maxAmp = 0.0;
        for (int ri = 0; ri < 12; ri++) {
          if (float(ri) >= uRippleCount) break;
          float vCoord = (float(ri) + 0.5) / 12.0;
          vec4 rd = texture2D(uRippleTex, vec2(0.5, vCoord));
          float age = rd.z; float str = rd.w;
          if (str < 0.005 || age < 0.0 || age > 2.0) continue;
          float dx = p.x - rd.x, dy = p.y - rd.y;
          float dist = sqrt(dx*dx + dy*dy);
          float lifeN = age / 2.0;
          float fadeIn  = smoothstep(0.0, 0.06, age);
          float fadeOut = 1.0 - smoothstep(0.7, 1.0, lifeN);
          float env = fadeIn * fadeOut;
          float bulgeW = 0.55 + age * 0.80;
          float bulge  = exp(-dist*dist / (2.0 * bulgeW * bulgeW)) * (1.0 - smoothstep(0.0, 0.55, lifeN));
          float waveR  = age * 2.10;
          float ringW  = 0.40 + age * 0.22;
          float ring   = exp(-pow((dist - waveR) / ringW, 2.0));
          float local  = (bulge * 2.4 + ring * 1.30) * env * str;
          sum += local;
          maxAmp = max(maxAmp, abs(local));
        }
        return sum;
      }

      void main(){
        float t = uTime * uSpeed;
        vec3 pos;
        vec2 sampleUv = safeCoverUv(aUv);
        vec3 newCol = sampleNewCoverColor(sampleUv);
        vec3 prevCol = samplePrevCoverColor(sampleUv);
        vec3 coverColor = mix(prevCol, newCol, clamp(uColorMixT, 0.0, 1.0));
        vec4 edge = sampleEdgeColor(sampleUv);
        float depthVal = edge.r;
        float edgeVal  = edge.g;
        float fgMask   = edge.b;
        float lumVal   = edge.a;
        float maxRippleAmp = 0.0;
        float rippleZ = 0.0;

        vec3 defaultColor = mix(
          vec3(0.36, 0.28, 0.72),
          mix(vec3(0.85, 0.55, 0.95), vec3(0.45, 0.78, 0.95), aUv.x),
          aUv.y
        );
        vColor = mix(defaultColor, coverColor, uHasCover);
        vAlpha = 1.0;

        float K = uIntensity * 1.6;

        // 进入动画
        float enterProgress = uProgress;
        float delay = aRand * 0.3;
        float t_enter = clamp(enterProgress - delay, 0.0, 1.0);
        t_enter = t_enter * t_enter * (3.0 - 2.0 * t_enter);

        // Preset 0: SILK（增强版：脉冲 + 流动）
        if (uPreset < 0.5) {
          pos = position;
          rippleZ = rippleSumAt(pos.xy, maxRippleAmp);

          // 1. 低音脉冲：整体膨胀（减小幅度）
          float bassPulse = uBass * 0.8 * K;
          float dist = length(pos.xy);
          float pulseDir = dist > 0.01 ? 1.0 : 0.0;
          pos.xy *= 1.0 + bassPulse * 0.06 * pulseDir;
          pos.z += bassPulse * 0.15;

          // 2. 高音抖动：随机高频抖动（减小幅度）
          float trebleJitter = uTreble * 1.0 * K;
          float jitterX = snoise(vec3(pos.x*10.0, pos.y*10.0, t*5.0 + aRand*8.0)) * trebleJitter * 0.03;
          float jitterY = snoise(vec3(pos.x*10.0+3.0, pos.y*10.0-2.0, t*5.5 + aRand*9.0)) * trebleJitter * 0.03;
          float jitterZ = snoise(vec3(pos.x*8.0+1.0, pos.y*8.0+4.0, t*4.5 + aRand*7.0)) * trebleJitter * 0.05;
          pos.xy += vec2(jitterX, jitterY);
          pos.z += jitterZ;

          // 3. 旋律流动：中频驱动的流动效果（减小幅度）
          float midFlow = uMid * 0.6 * K;
          float flowWave = sin(pos.x * 2.0 + t * 1.5) * cos(pos.y * 1.5 + t * 0.8);
          pos.z += flowWave * midFlow * 0.2;

          // 4. 原有的噪声位移
          float midN = snoise(vec3(pos.x*1.4, pos.y*1.4, t*0.55)) * 0.6
                     + snoise(vec3(pos.x*2.8+5.0, pos.y*2.8-3.0, t*0.85)) * 0.4;
          float midMask = 0.55 + 0.45 * snoise(vec3(pos.x*0.4, pos.y*0.4, t*0.18));
          float midDisp = midN * uMid * 0.55 * midMask * K;

          float trebleJ = snoise(vec3(pos.x*6.5, pos.y*6.5, t*3.5 + aRand*4.0)) * uTreble * 0.18 * K;
          float bassBreath = snoise(vec3(pos.x*0.35, pos.y*0.35, t*0.4)) * uBass * 0.42 * K;

          float depthZ = (depthVal - 0.5) * uAiBoost * uDepth * 1.40 * uHasDepth;

          pos.z += rippleZ * 1.30 + midDisp + trebleJ + bassBreath + depthZ;
        }
        // Preset 1: TUNNEL
        else if (uPreset < 1.5) {
          float spin = t * 0.12;
          float angle = aUv.x * 2.0 * PI + spin;
          float flow = aUv.y - t * 0.08 * (1.0 + uBass * 0.55);
          flow = fract(flow);
          float zPos = (flow - 0.5) * 9.0;
          float baseR = 2.0 - uBass * 0.28 * K;
          float ripG  = sin(angle * 5.0 + zPos * 1.4 + t * 2.2) * 0.10 * (uMid + uTreble) * K;
          float r = baseR + ripG;
          pos.x = cos(angle) * r;
          pos.y = sin(angle) * r;
          pos.z = zPos;

          sampleUv = vec2(aUv.x, flow);
          sampleUv = safeCoverUv(sampleUv);
          newCol = sampleNewCoverColor(sampleUv);
          prevCol = samplePrevCoverColor(sampleUv);
          coverColor = mix(prevCol, newCol, clamp(uColorMixT, 0.0, 1.0));
          vColor = mix(defaultColor, coverColor, uHasCover);

          float depthFade = smoothstep(-4.5, 4.5, zPos);
          vColor *= 0.4 + depthFade * 0.7;
        }
        // Preset 2: ORBIT
        else if (uPreset < 2.5) {
          float theta = aUv.x * 2.0 * PI;
          float phi   = (aUv.y - 0.5) * PI;
          float baseR = 2.2;
          float trebFlare = snoise(vec3(theta * 1.5, phi * 1.5, t * 0.7)) * uTreble * 0.85 * K;
          float bassExpand = uBass * 0.35 * K;
          float r = baseR * (1.0 + bassExpand) + trebFlare;

          pos.x = r * cos(phi) * cos(theta);
          pos.y = r * sin(phi);
          pos.z = r * cos(phi) * sin(theta);

          float yaw = t * 0.18;
          float cy = cos(yaw), sy = sin(yaw);
          pos.xz = mat2(cy, -sy, sy, cy) * pos.xz;
        }
        // Preset 3: VOID
        else if (uPreset < 3.5) {
          pos = vec3((aUv.x - 0.5) * 0.01, (aUv.y - 0.5) * 0.01, -90.0);
          vAlpha = 0.0;
          vColor = vec3(0.0);
          maxRippleAmp = 0.0;
        }
        // Preset 4: VINYL RECORD
        else if (uPreset < 4.5) {
          float bassDrive = smoothstep(0.08, 0.78, uBass + uBeat * 0.82);
          float highDrive = smoothstep(0.05, 0.46, uTreble);
          float hiResGuard = smoothstep(1.08, 1.55, uCoverRes);
          float edgeGuard = mix(1.0, 0.38, hiResGuard);
          float depthGuard = mix(1.0, 0.44, hiResGuard);
          float grooveGuard = mix(1.0, 0.48, hiResGuard);
          float beatGuard = mix(1.0, 0.36, hiResGuard);

          vec2 p = (aUv - 0.5) * 5.12;
          float spin = uVinylSpin;
          float cs = cos(spin), sn = sin(spin);
          vec2 rp = mat2(cs, -sn, sn, cs) * p;
          float d = length(p);
          float angle0 = atan(p.y, p.x);
          float recordR = 2.46;
          float coverR = 1.18;
          float recordAlpha = 1.0 - smoothstep(recordR - 0.02, recordR + 0.05, d);
          float coverMask = 1.0 - smoothstep(coverR - 0.012, coverR + 0.018, d);
          float border = exp(-pow((d - coverR) / 0.064, 2.0)) * edgeGuard;
          float outerRim = exp(-pow((d - (recordR - 0.050)) / 0.055, 2.0)) * edgeGuard;
          float vinylN = clamp((d - coverR) / max(0.001, recordR - coverR), 0.0, 1.0);

          pos = vec3(rp * (1.0 + bassDrive * 0.012 * beatGuard + uBeat * 0.026 * beatGuard), 0.0);
          vAlpha = recordAlpha;

          if (coverMask > 0.02) {
            vec2 coverUv = p / (coverR * 2.0) + 0.5;
            newCol = sampleNewCoverColor(coverUv);
            prevCol = samplePrevCoverColor(coverUv);
            coverColor = mix(prevCol, newCol, clamp(uColorMixT, 0.0, 1.0));
            vColor = mix(defaultColor, coverColor, uHasCover);
            float coverShade = 1.02 + 0.10 * (1.0 - smoothstep(0.0, coverR, d));
            vColor *= coverShade;
            vColor = mix(vColor, vec3(1.0), border * 0.54);
            pos.z = 0.040 + border * 0.026 * depthGuard + uBeat * 0.018 * beatGuard;
            maxRippleAmp = max(maxRippleAmp, border * 0.30 + bassDrive * 0.075 * beatGuard + uBeat * 0.075 * beatGuard);
          } else {
            float groove = 0.5 + 0.5 * sin((d - coverR) * mix(98.0, 58.0, hiResGuard));
            float fineGroove = 0.5 + 0.5 * sin((d - coverR) * mix(170.0, 92.0, hiResGuard) + aRand * 3.0);
            float tick = smoothstep(0.82, 0.995, hash11(floor((angle0 + PI) * 38.0) + floor(d * 72.0) * 2.1));
            vec3 vinyl = vec3(0.052, 0.054, 0.058) + vec3(0.052 * grooveGuard) * groove + vec3(0.026 * grooveGuard) * fineGroove;
            vinyl = mix(vinyl, coverColor * 0.32, 0.18 * (1.0 - vinylN));
            float whiteRing = max(border * 0.92, outerRim * 0.26);
            vColor = mix(vinyl, vec3(0.92, 0.94, 0.94), whiteRing);
            vColor = mix(vColor, vec3(1.0), tick * highDrive * (0.06 + border * 0.12) * grooveGuard);
            pos.z = groove * 0.010 * grooveGuard + border * 0.024 * depthGuard + bassDrive * vinylN * 0.016 * K * beatGuard + tick * highDrive * 0.010 * grooveGuard;
            maxRippleAmp = max(maxRippleAmp, border * 0.32 + outerRim * 0.12 + bassDrive * vinylN * 0.11 * beatGuard + tick * highDrive * 0.10 * grooveGuard + uBeat * vinylN * 0.08 * beatGuard);
          }
        }
        // Preset 5: WALLPAPER PULSE
        else {
          float bassGlow = smoothstep(0.07, 0.78, uBass) * 0.34 + uBeat * 0.014;
          float midGlow = smoothstep(0.07, 0.62, uMid) * 0.42;
          float highGlow = smoothstep(0.04, 0.46, uTreble) * 0.46;
          float lane = aUv.y;
          float transition = clamp(uBurstAmt, 0.0, 1.0);

          if (lane < 0.80) {
            float laneWarp = snoise(vec3(aUv.x * 0.42, lane * 1.7, t * 0.026)) * 0.11 + (hash11(aRand * 73.1) - 0.5) * 0.045;
            float warpedLane = clamp(lane + laneWarp, 0.0, 0.80);
            float bandCoord = warpedLane / 0.80 * 5.65 + snoise(vec3(aUv.x * 0.82, lane * 2.25, t * 0.032)) * 0.62;
            float band = floor(bandCoord);
            float local = fract(bandCoord + hash11(band * 9.13 + aRand * 2.4) * 0.18);
            float bandN = clamp((band + 0.5) / 5.65, 0.0, 1.0);
            float seed = hash11(band * 19.17 + aRand * 31.0);
            float flow = fract(aUv.x + t * (0.0034 + bandN * 0.0038 + seed * 0.0022) + seed * 0.53);
            float arc = (flow - 0.5) * PI * (1.35 + bandN * 0.72 + seed * 0.24);
            float armCurve = sin(arc + bandN * 2.2 + seed * 5.3);
            float spiralRadius = 9.2 + bandN * 11.8 + seed * 6.0 + local * 2.9;
            float x = cos(arc * 0.72 + bandN * 0.92 + seed * 1.3) * spiralRadius + (flow - 0.5) * (13.5 + bandN * 9.5);
            float ribbonPhase = flow * PI * 2.0 * (0.55 + bandN * 0.24 + seed * 0.10) + t * (0.010 + bandN * 0.007) + seed * 5.7;
            float broadWave = sin(ribbonPhase) * 0.92;
            float fineWave = sin(ribbonPhase * (1.36 + seed * 0.62) - t * 0.044 + seed * 5.0) * 0.045;
            float yBase = (bandN - 0.5) * 13.2 + armCurve * (2.3 + bandN * 1.6) + (seed - 0.5) * 1.85 + snoise(vec3(bandN * 2.0, flow * 0.62, seed)) * 0.92;
            float ridgeCenter = 0.43 + (seed - 0.5) * 0.18;
            float ridge = exp(-pow((local - ridgeCenter) / (0.25 + seed * 0.04), 2.0));
            float softMask = smoothstep(0.010, 0.12, lane) * (1.0 - smoothstep(0.72, 0.81, lane));
            float ribbonNoise = snoise(vec3(flow * 1.18 + seed, bandN * 2.0, t * 0.018)) * 0.74;
            float zLayer = mix(-23.5, 15.5, bandN) + (seed - 0.5) * 6.0;

            pos.x = x + ribbonNoise * 1.40 + sin(t * 0.012 + seed * 8.0) * 0.22;
            pos.y = yBase + broadWave + fineWave + (local - 0.5) * (0.58 + ridge * 0.14);
            pos.z = zLayer + broadWave * 1.35 + ribbonNoise * 1.85;

            float pulseLine = 0.5 + 0.5 * sin(ribbonPhase * (1.7 + seed * 0.9) - t * 0.32 + seed * 6.0);
            vec3 aurora = mix(vec3(0.52, 0.86, 1.0), vec3(0.70, 0.58, 1.0), bandN);
            aurora = mix(aurora, vec3(0.96, 0.98, 0.92), bassGlow * 0.05);
            vAlpha = (0.18 + ridge * 0.78 + pulseLine * highGlow * 0.035 + bassGlow * 0.025) * softMask * (0.96 + transition * 0.02);
            vColor = mix(coverColor, aurora, 0.62 + ridge * 0.22) * (0.76 + ridge * 0.86 + pulseLine * highGlow * 0.05 + bassGlow * 0.04);
            maxRippleAmp = max(maxRippleAmp, ridge * (0.12 + midGlow * 0.05) + pulseLine * highGlow * 0.045 + bassGlow * 0.030);
          } else {
            float q = (lane - 0.80) / 0.20;
            float seed = hash11(aRand * 917.0 + floor(q * 130.0));
            float depth = mix(-32.0, 18.0, seed);
            float drift = fract(aUv.x + t * (0.0014 + seed * 0.0048) + seed * 0.63);
            float cluster = snoise(vec3(seed * 2.0, q * 3.2, t * 0.007));
            float x = (drift - 0.5) * (45.0 + seed * 22.0) + cluster * 3.4;
            float y = (hash11(aRand * 331.0 + seed * 5.0) - 0.5) * 22.0 + sin(t * (0.018 + seed * 0.028) + seed * 7.0) * 0.86;
            float z = depth + sin(t * (0.020 + seed * 0.032) + aRand * 8.0) * 1.05;
            float twinkle = pow(0.5 + 0.5 * sin(t * (0.24 + seed * 0.42) + aRand * 17.0), 5.0);
            float dust = smoothstep(0.22, 0.98, hash11(aRand * 661.0 + floor(q * 160.0)));

            pos = vec3(x, y, z);
            vAlpha = dust * (0.16 + twinkle * 0.46 + highGlow * 0.025 + bassGlow * 0.018) * (1.0 - q * 0.06);
            vColor = mix(coverColor, vec3(0.92, 0.97, 1.0), 0.62 + twinkle * 0.14) * (0.72 + twinkle * 0.62 + bassGlow * 0.025);
            maxRippleAmp = max(maxRippleAmp, twinkle * highGlow * 0.055 + dust * bassGlow * 0.030);
          }

          if (transition > 0.001) {
            float bloom = smoothstep(0.0, 1.0, transition);
            vec2 burstVec = pos.xy + vec2(hash11(aRand * 31.0) - 0.5, hash11(aRand * 47.0) - 0.5) * 0.75;
            vec2 burstDir = burstVec / max(length(burstVec), 0.001);
            pos.xy += burstDir * bloom * 0.026;
            pos.xy += vec2(snoise(vec3(aRand, t * 0.014, 1.0)), snoise(vec3(aRand, t * 0.014, 5.0))) * bloom * 0.06;
            pos.xy *= 1.0 + bloom * 0.014;
            pos.z += (hash11(aRand * 123.0) - 0.5) * bloom * 0.18;
            vAlpha *= 0.86 + bloom * 0.22;
            maxRippleAmp = max(maxRippleAmp, bloom * 0.10);
          }
        }

        // 离散感 / 扭曲
        if (uScatter > 0.001) {
          vec2 jdir = vec2(cos(aRand * 6.2831), sin(aRand * 6.2831));
          pos.xy += jdir * uScatter * (0.05 + uTreble * 0.10);
        }
        if (uTwist > 0.001 && uPreset < 0.5) {
          float ta = uTwist * pos.z * 0.6;
          float cs = cos(ta), sn = sin(ta);
          pos.xy = mat2(cs, -sn, sn, cs) * pos.xy;
        }

        // 颜色
        float vinylHiResGuard = smoothstep(1.08, 1.55, uCoverRes) * step(3.5, uPreset) * (1.0 - step(4.5, uPreset));
        float edgeBoost = uEdgeEnabled * edgeVal * mix(1.0, 0.42, vinylHiResGuard);
        vSourceLum = dot(max(vColor, vec3(0.0)), vec3(0.299, 0.587, 0.114));
        float blackParticleGuard = 1.0 - smoothstep(0.025, 0.115, vSourceLum);
        vEdgeBoost = edgeBoost * (uPreset > 3.5 ? 0.22 : 1.0) * (1.0 - blackParticleGuard);
        vColor = pow(max(vColor, vec3(0.0)), vec3(1.0 / max(0.35, uColorBoost)));
        float edgeColorMix = edgeBoost * (uPreset > 3.5 ? 0.20 : 0.50) * (1.0 - blackParticleGuard);
        vColor = mix(vColor, vColor + vec3(0.20), edgeColorMix);
        float tintLum = max(max(vColor.r, vColor.g), vColor.b);
        vec3 tintedColor = uTintColor * max(0.24, tintLum * 1.12);
        vColor = mix(vColor, tintedColor, clamp(uTintStrength, 0.0, 1.0) * (1.0 - blackParticleGuard));

        vBright = 0.82 + maxRippleAmp * 0.55 + uBass * 0.10 + edgeBoost * 0.30 + uEnergy * 0.05 + uBurstAmt * 0.40;
        if (uPreset > 4.5) {
          vBright = 0.94 + maxRippleAmp * 0.34 + uBass * 0.020 + uEnergy * 0.026 + uBurstAmt * 0.025;
        } else if (uPreset > 3.5) {
          vBright = 0.94 + maxRippleAmp * 0.64 + uBass * 0.08 + edgeBoost * 0.12 + uEnergy * 0.05 + uBeat * 0.16 + uBurstAmt * 0.16;
        }
        vRipple = clamp(maxRippleAmp * 1.5, 0.0, 1.0);

        if (uHasDepth > 0.5 && uPreset < 0.5) {
          float bgMul = mix(1.0, 0.55, uBgFade * (1.0 - fgMask));
          vBright *= bgMul;
        }
        vBright += uGestureGrip * 0.22;
        float loadingMistSize = 1.0;

        // 加载形态
        if (uLoading > 0.001) {
          float mistSeed = hash11(aRand * 931.7);
          float mistLayer = floor(mistSeed * 4.0);
          float layerN = (mistLayer + 0.5) / 4.0;
          float mistAngle = aRand * 6.2831 + uTime * (0.16 + mistSeed * 0.18) + snoise(vec3(aRand * 2.1, uTime * 0.24, 2.0)) * 1.85;
          float mistR = mix(1.35, 3.15, sqrt(hash11(aRand * 127.3))) * (1.0 + sin(uTime * 0.42 + aRand * 7.0) * 0.13);
          vec2 mistCurl = vec2(
            snoise(vec3(aRand * 4.1, uTime * 0.32, 3.0)),
            snoise(vec3(aRand * 4.7, uTime * 0.30, 8.0))
          );
          float mistBreath = 0.5 + 0.5 * sin(uTime * (0.82 + mistSeed * 0.55) + aRand * 17.0);
          float mistRibbon = sin(mistAngle * (1.35 + layerN * 0.55) + uTime * 0.34 + mistSeed * 4.0);
          float glowPick = smoothstep(0.88, 0.997, hash11(aRand * 1501.0 + mistLayer * 17.0));
          float dustPick = 0.34 + glowPick * 0.66;
          vec3 mistPos = vec3(
            cos(mistAngle) * mistR * (1.24 + mistCurl.x * 0.16) + mistCurl.x * 0.72,
            sin(mistAngle * 0.82 + mistRibbon * 0.25) * mistR * (0.56 + layerN * 0.10) + mistCurl.y * 0.62,
            (layerN - 0.5) * 4.85 + mistCurl.x * 0.56 + mistBreath * 0.36 + mistRibbon * 0.24
          );
          vec3 mistCol = mix(vec3(0.62, 0.86, 0.84), vec3(0.36, 0.46, 0.78), mistSeed);
          mistCol = mix(mistCol, vec3(0.94, 1.0, 0.97), glowPick * (0.45 + mistBreath * 0.35));
          vColor = mix(vColor, mistCol, uLoading * 0.78);
          vBright = mix(vBright, 0.20 + mistBreath * 0.18 + abs(mistCurl.x) * 0.06 + glowPick * (0.72 + abs(mistRibbon) * 0.24), uLoading);
          vAlpha = mix(vAlpha, 0.08 + mistBreath * 0.11 + dustPick * 0.11 + glowPick * 0.30, uLoading);
          pos = mix(pos, mistPos, uLoading);
          loadingMistSize = 1.26 + mistBreath * 0.24 + abs(mistRibbon) * 0.14 + glowPick * 0.78;
        }

        // 应用进入动画（从当前位置开始，不从中心）
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        float depthSize = 36.0 / max(0.5, -mvPos.z);
        float audioBoost = 1.0 + maxRippleAmp * 0.7 + edgeBoost * 0.55 + uBeat * 0.30 + uBurstAmt * 0.5;
        float sz = clamp(depthSize * audioBoost, 1.05, 4.95);
        if (uPreset > 4.5) {
          float flowDrive = uBass * 0.070 + uMid * 0.046 + uTreble * 0.060 + uBurstAmt * 0.090 + uBeat * 0.055;
          sz = clamp(depthSize * (1.05 + flowDrive), 1.00, 5.45);
        } else if (uPreset > 3.5) {
          float ringDrive = uBass * 0.30 + uMid * 0.18 + uTreble * 0.22 + uBeat * 0.30;
          sz = clamp(depthSize * (0.90 + ringDrive * 0.62), 1.05, 3.90);
        }
        sz = mix(sz, sz * loadingMistSize, uLoading);
        gl_PointSize = sz * uPixel * uPointScale;
        gl_Position = projectionMatrix * mvPos;
      }
    `;

    // 完全复制 Mineradio 的片元 Shader
    const fragmentShader = `
      precision highp float;
      uniform sampler2D uDotTex;
      uniform float uAlpha, uPreset, uParticleDim;
      varying vec3 vColor;
      varying float vBright, vRipple, vEdgeBoost, vAlpha, vSourceLum;

      void main(){
        vec4 tex = texture2D(uDotTex, gl_PointCoord);
        if (tex.a < 0.02) discard;
        vec3 col = vColor * vBright;
        col = mix(col, col * 1.3 + vec3(0.05), vEdgeBoost * 0.35);
        col = mix(col, col * 1.2, vRipple * 0.4);
        float keepBlack = 1.0 - smoothstep(0.025, 0.115, vSourceLum);
        float nonBlack = 1.0 - keepBlack;
        float dotDist = length(gl_PointCoord - vec2(0.5)) * 2.0;
        float readableRim = smoothstep(0.44, 0.94, dotDist) * (1.0 - smoothstep(0.94, 1.08, dotDist)) * tex.a;
        float outLum = dot(col, vec3(0.299, 0.587, 0.114));
        float lightParticle = smoothstep(0.50, 0.82, outLum) * nonBlack;
        float darkParticle = (1.0 - smoothstep(0.20, 0.50, outLum)) * nonBlack;
        col = mix(col, vec3(0.0), readableRim * lightParticle * 0.38);
        col = mix(col, vec3(1.0), readableRim * darkParticle * 0.20);
        col = clamp(col, vec3(0.0), vec3(1.6));
        gl_FragColor = vec4(col, tex.a * uAlpha * uParticleDim * vAlpha);
      }
    `;

    // 完全复制 Mineradio 的 uniforms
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
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
  }, []);

  // 创建 bloom 粒子材质（完全复制 Mineradio 的 bloomVs 和 bloomFs）
  const createBloomMaterial = useCallback((coverTexture: THREE.Texture, dotTexture: THREE.Texture) => {
    const vertexShader = `
      precision highp float;
      uniform float uTime, uBass, uMid, uTreble, uBeat, uEnergy, uBurstAmt;
      uniform float uPreset, uIntensity, uDepth, uPointScale, uSpeed, uTwist;
      uniform float uVinylSpin;
      uniform float uColorBoost, uScatter, uCoverRes, uBgFade;
      uniform float uHasCover, uHasDepth, uEdgeEnabled, uAiBoost;
      uniform float uMouseActive, uPixel, uColorMixT, uLoading;
      uniform sampler2D uCoverTex, uPrevCoverTex, uEdgeTex, uRippleTex;
      uniform float uRippleCount;
      uniform vec2 uMouseXY, uHandXY;
      uniform float uHandActive, uGestureGrip;
      uniform vec3 uTintColor;
      uniform float uTintStrength;
      uniform float uProgress;
      uniform float uBloomSize;
      attribute vec2 aUv;
      attribute float aRand;
      varying vec3 vColor;
      varying float vBright, vRipple, vEdgeBoost, vAlpha, vSourceLum;

      #define PI 3.14159265359

      vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
      vec4 mod289v(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
      vec4 perm(vec4 x){return mod289v(((x*34.0)+1.0)*x);}
      float snoise(vec3 v){
        const vec2 C=vec2(1.0/6.0,1.0/3.0);
        const vec4 D=vec4(0.0,0.5,1.0,2.0);
        vec3 i=floor(v+dot(v,C.yyy));
        vec3 x0=v-i+dot(i,C.xxx);
        vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g;
        vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
        vec3 x1=x0-i1+C.xxx;
        vec3 x2=x0-i2+C.yyy;
        vec3 x3=x0-D.yyy;
        i=mod289(i);
        vec4 p=perm(perm(perm(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
        float n_=0.142857142857;
        vec3 ns=n_*D.wyz-D.xzx;
        vec4 j=p-49.0*floor(p*ns.z*ns.z);
        vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
        vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy;
        vec4 h=1.0-abs(x)-abs(y);
        vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
        vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0;
        vec4 sh=-step(h,vec4(0.0));
        vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
        vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
        vec4 norm=inversesqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
        p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
        vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
        m=m*m;
        return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
      }

      float hash11(float p) {
        return fract(sin(p * 127.1) * 43758.5453123);
      }

      vec2 safeCoverUv(vec2 uv) {
        return clamp(uv, vec2(0.0012), vec2(0.9988));
      }

      vec3 sampleNewCoverColor(vec2 uv) {
        return texture2D(uCoverTex, safeCoverUv(uv)).rgb;
      }

      vec3 samplePrevCoverColor(vec2 uv) {
        return texture2D(uPrevCoverTex, safeCoverUv(uv)).rgb;
      }

      vec4 sampleEdgeColor(vec2 uv) {
        return texture2D(uEdgeTex, safeCoverUv(uv));
      }

      float rippleSumAt(vec2 p, out float maxAmp) {
        float sum = 0.0; maxAmp = 0.0;
        for (int ri = 0; ri < 12; ri++) {
          if (float(ri) >= uRippleCount) break;
          float vCoord = (float(ri) + 0.5) / 12.0;
          vec4 rd = texture2D(uRippleTex, vec2(0.5, vCoord));
          float age = rd.z; float str = rd.w;
          if (str < 0.005 || age < 0.0 || age > 2.0) continue;
          float dx = p.x - rd.x, dy = p.y - rd.y;
          float dist = sqrt(dx*dx + dy*dy);
          float lifeN = age / 2.0;
          float fadeIn  = smoothstep(0.0, 0.06, age);
          float fadeOut = 1.0 - smoothstep(0.7, 1.0, lifeN);
          float env = fadeIn * fadeOut;
          float bulgeW = 0.55 + age * 0.80;
          float bulge  = exp(-dist*dist / (2.0 * bulgeW * bulgeW)) * (1.0 - smoothstep(0.0, 0.55, lifeN));
          float waveR  = age * 2.10;
          float ringW  = 0.40 + age * 0.22;
          float ring   = exp(-pow((dist - waveR) / ringW, 2.0));
          float local  = (bulge * 2.4 + ring * 1.30) * env * str;
          sum += local;
          maxAmp = max(maxAmp, abs(local));
        }
        return sum;
      }

      void main(){
        float t = uTime * uSpeed;
        vec3 pos;
        vec2 sampleUv = safeCoverUv(aUv);
        vec3 newCol = sampleNewCoverColor(sampleUv);
        vec3 prevCol = samplePrevCoverColor(sampleUv);
        vec3 coverColor = mix(prevCol, newCol, clamp(uColorMixT, 0.0, 1.0));
        vec4 edge = sampleEdgeColor(sampleUv);
        float depthVal = edge.r;
        float edgeVal  = edge.g;
        float fgMask   = edge.b;
        float lumVal   = edge.a;
        float maxRippleAmp = 0.0;
        float rippleZ = 0.0;

        vec3 defaultColor = mix(
          vec3(0.36, 0.28, 0.72),
          mix(vec3(0.85, 0.55, 0.95), vec3(0.45, 0.78, 0.95), aUv.x),
          aUv.y
        );
        vColor = mix(defaultColor, coverColor, uHasCover);
        vAlpha = 1.0;

        float K = uIntensity * 1.6;

        // 进入动画
        float enterProgress = uProgress;
        float delay = aRand * 0.3;
        float t_enter = clamp(enterProgress - delay, 0.0, 1.0);
        t_enter = t_enter * t_enter * (3.0 - 2.0 * t_enter);

        // Preset 0: SILK
        if (uPreset < 0.5) {
          pos = position;
          rippleZ = rippleSumAt(pos.xy, maxRippleAmp);

          float midN = snoise(vec3(pos.x*1.4, pos.y*1.4, t*0.55)) * 0.6
                     + snoise(vec3(pos.x*2.8+5.0, pos.y*2.8-3.0, t*0.85)) * 0.4;
          float midMask = 0.55 + 0.45 * snoise(vec3(pos.x*0.4, pos.y*0.4, t*0.18));
          float midDisp = midN * uMid * 0.55 * midMask * K;

          float trebleJ = snoise(vec3(pos.x*6.5, pos.y*6.5, t*3.5 + aRand*4.0)) * uTreble * 0.18 * K;
          float bassBreath = snoise(vec3(pos.x*0.35, pos.y*0.35, t*0.4)) * uBass * 0.42 * K;

          float depthZ = (depthVal - 0.5) * uAiBoost * uDepth * 1.40 * uHasDepth;

          pos.z = rippleZ * 1.30 + midDisp + trebleJ + bassBreath + depthZ;
        }
        // 其他预设...
        else {
          pos = position;
        }

        // 应用进入动画（从当前位置开始）
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        float depthSize = 36.0 / max(0.5, -mvPos.z);
        float audioBoost = 1.0 + maxRippleAmp * 0.7 + uBeat * 0.30 + uBurstAmt * 0.5;
        float sz = clamp(depthSize * audioBoost, 1.05, 4.95);
        gl_PointSize = sz * uPixel * uPointScale * uBloomSize;
        gl_Position = projectionMatrix * mvPos;
      }
    `;

    const fragmentShader = `
      precision highp float;
      uniform sampler2D uDotTex;
      uniform float uAlpha, uBloomStrength, uPreset, uParticleDim;
      varying vec3 vColor;
      varying float vBright, vRipple, vEdgeBoost, vAlpha, vSourceLum;

      void main(){
        vec4 tex = texture2D(uDotTex, gl_PointCoord);
        if (tex.a < 0.01) discard;
        float soft = tex.a * tex.a;
        vec3 col = vColor * (0.55 + vBright * 0.62);
        col = mix(col, col + vec3(0.22, 0.18, 0.10), vEdgeBoost * 0.35);
        col = clamp(col, vec3(0.0), vec3(1.8));
        float pulse = 1.0 + vRipple * 0.65;
        float keepBlack = 1.0 - smoothstep(0.025, 0.115, vSourceLum);
        float bloomKeep = 1.0 - keepBlack * 0.92;
        gl_FragColor = vec4(col, soft * uAlpha * uBloomStrength * uParticleDim * pulse * 0.55 * vAlpha * bloomKeep);
      }
    `;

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
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
  }, []);

  // 创建星空粒子（完全复制 Mineradio 的 ensureLyricStarRiver）
  const createStarRiver = useCallback(() => {
    if (!sceneRef.current || starRiverRef.current) return;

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
      vertexShader: `
        attribute float seed, lane, depthSeed;
        uniform float uTime, uWidth, uHeight;
        varying float vSeed, vLane, vGlow;
        float hash(float n) { return fract(sin(n) * 43758.5453123); }
        void main() {
          float laneBand = floor(lane * 8.0);
          float speed = 0.030 + hash(seed * 1.71) * 0.055 + laneBand * 0.005;
          float flow = fract(hash(seed * 2.13) + uTime * speed);
          float x = (flow - 0.5) * uWidth * (1.08 + hash(seed * 5.1) * 0.18);
          float curve = sin(flow * 6.2831853 * (0.92 + hash(seed * 4.0) * 0.46) + seed * 0.071 + uTime * 0.34);
          float breath = sin(uTime * (0.42 + hash(seed * 6.9) * 0.42) + seed * 0.093);
          float y = (laneBand - 4.0) * uHeight * 0.135 + curve * uHeight * (0.20 + hash(seed * 9.0) * 0.18) + breath * uHeight * 0.10;
          float z = -0.08 + (depthSeed - 0.5) * 0.6;
          vec3 pos = vec3(x, y, z);
          float edge = smoothstep(0.0, 0.18, flow) * (1.0 - smoothstep(0.82, 1.0, flow));
          vSeed = seed;
          vLane = lane;
          vGlow = edge * (0.62 + 0.38 * sin(uTime * (0.9 + hash(seed * 8.0) * 0.7) + seed));
          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          float dist = max(0.45, -mv.z);
          // 增加粒子大小
          float size = (0.15 + hash(seed * 12.0) * 0.15 + vGlow * 0.10) * 2.5;
          gl_PointSize = clamp(size * 250.0 / dist, 3.0, 22.0);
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
          float alpha = uOpacity * (0.70 + vGlow * 0.78 + tw * 0.62);
          gl_FragColor = vec4(col * (1.5 + vGlow * 1.0 + tw * 0.6), alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geo, mat);
    points.renderOrder = 45;
    points.position.set(-0.8, 0.20, 1.53); // 与其他粒子保持一致的左偏移
    sceneRef.current.add(points);
    starRiverRef.current = points;
  }, []);

  // 创建星空（静态闪烁星星）
  const createStars = useCallback(() => {
    if (!sceneRef.current || starsRef.current) return;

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
      vertexShader: `
        attribute float aSize;
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixel;
        varying float vBrightness;

        void main() {
          // 闪烁效果
          float twinkle = 0.6 + 0.4 * sin(uTime * (1.0 + aPhase * 0.5) + aPhase);
          vBrightness = twinkle;

          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          float dist = max(1.0, -mvPos.z);
          gl_PointSize = clamp(aSize * uPixel * 80.0 / dist, 1.0, 6.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        varying float vBrightness;

        void main() {
          vec2 center = gl_PointCoord - 0.5;
          float dist = length(center);
          if (dist > 0.5) discard;

          // 柔和的圆形星星
          float alpha = (1.0 - dist * 2.0) * vBrightness;
          vec3 color = vec3(0.9, 0.95, 1.0); // 偏蓝白色

          gl_FragColor = vec4(color, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });

    const stars = new THREE.Points(geo, mat);
    stars.renderOrder = 1;
    stars.position.set(-0.8, 0, 0); // 与其他粒子保持一致的左偏移
    sceneRef.current.add(stars);
    starsRef.current = stars;
  }, []);

  // 处理鼠标拖拽旋转
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (!cameraRef.current) return;

    // 计算鼠标NDC坐标
    const rect = (e.target as HTMLElement).getBoundingClientRect();
    mouseRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouseRef.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    // 检测是否点击了播放器（包括进度条拖动开始）
    raycasterRef.current.setFromCamera(mouseRef.current, cameraRef.current);
    if (player3DRef.current?.handleClick(raycasterRef.current)) {
      return; // 命中播放器，不触发场景拖拽
    }

    // 否则开始拖拽旋转
    isDraggingRef.current = true;
    previousMouseRef.current = { x: e.clientX, y: e.clientY };
  }, []);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!cameraRef.current) return;

    // 计算鼠标NDC坐标
    const rect = (e.target as HTMLElement).getBoundingClientRect();
    mouseRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouseRef.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    // 检测播放器hover和进度条拖动
    raycasterRef.current.setFromCamera(mouseRef.current, cameraRef.current);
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

  const handleMouseUp = useCallback(() => {
    isDraggingRef.current = false;
    player3DRef.current?.handleDragEnd();
  }, []);

  // 渲染循环
  const animate = useCallback(() => {
    if (!rendererRef.current || !sceneRef.current || !cameraRef.current) return;

    frameRef.current = requestAnimationFrame(animate);

    const dt = 0.016; // 固定时间步长
    const time = uniformsRef.current?.uTime.value || 0;
    if (uniformsRef.current) {
      // 只有在播放时才快速增加时间
      if (isPlaying) {
        uniformsRef.current.uTime.value += dt;
      } else {
        // 暂停时时间几乎停止（只增加 1/10 的速度）
        uniformsRef.current.uTime.value += dt * 0.1;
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
        uniformsRef.current.uBass.value = bass * 1.5;
        uniformsRef.current.uMid.value = mid * 1.2;
        uniformsRef.current.uTreble.value = treble * 1.0;
        uniformsRef.current.uBeat.value = energy * 1.3;
        uniformsRef.current.uEnergy.value = energy * 1.2;
        uniformsRef.current.uBurstAmt.value = energy * 0.8;

        uniformsRef.current.uIntensity.value = 1.2;
        uniformsRef.current.uSpeed.value = 1.3;
      } else {
        // 没有频谱数据时，使用默认动画
        const t = time;
        const defaultBass = 0.3 + 0.2 * Math.sin(t * 0.5);
        const defaultMid = 0.25 + 0.15 * Math.sin(t * 0.7 + 1.0);
        const defaultTreble = 0.2 + 0.1 * Math.sin(t * 1.2 + 2.0);
        const defaultEnergy = 0.3 + 0.15 * Math.sin(t * 0.3);

        uniformsRef.current.uBass.value = defaultBass;
        uniformsRef.current.uMid.value = defaultMid;
        uniformsRef.current.uTreble.value = defaultTreble;
        uniformsRef.current.uBeat.value = defaultEnergy;
        uniformsRef.current.uEnergy.value = defaultEnergy;
        uniformsRef.current.uBurstAmt.value = defaultEnergy * 0.3;

        uniformsRef.current.uIntensity.value = 0.85;
        uniformsRef.current.uSpeed.value = 0.8;
      }
    }

    if (starRiverRef.current) {
      const mat = starRiverRef.current.material as THREE.ShaderMaterial;
      mat.uniforms.uTime.value += dt;
      mat.uniforms.uOpacity.value = 0.8;
    }

    // 更新星空闪烁
    if (starsRef.current) {
      const mat = starsRef.current.material as THREE.ShaderMaterial;
      mat.uniforms.uTime.value += dt;
    }

    // 更新 bloom 粒子（与主粒子使用相同的 uniforms）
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

    // 摄像机环绕（平滑插值）
    sphericalRef.current.theta += (targetSphericalRef.current.theta - sphericalRef.current.theta) * 0.1;
    sphericalRef.current.phi += (targetSphericalRef.current.phi - sphericalRef.current.phi) * 0.1;

    // 球坐标转笛卡尔坐标，更新摄像机位置
    const { radius, theta, phi } = sphericalRef.current;
    cameraRef.current.position.x = radius * Math.sin(phi) * Math.sin(theta);
    cameraRef.current.position.y = radius * Math.cos(phi);
    cameraRef.current.position.z = radius * Math.sin(phi) * Math.cos(theta);
    cameraRef.current.lookAt(0, 0, 0);

    // 更新3D播放器状态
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
    window.addEventListener("mouseup", handleMouseUp);
    animate();

    const geometry = createParticleGeometry();
    const dotTexture = createDotTexture();

    loadCoverTexture(current?.cover || "").then((coverTexture) => {
      const material = createParticleMaterial(coverTexture, dotTexture);
      const particles = new THREE.Points(geometry, material);
      particles.frustumCulled = false;
      particles.renderOrder = 1;
      particles.position.x = -0.8; // 向左偏移
      scene.scene.add(particles);
      particlesRef.current = particles;

      const bloomMaterial = createBloomMaterial(coverTexture, dotTexture);
      const bloomParticles = new THREE.Points(geometry, bloomMaterial);
      bloomParticles.frustumCulled = false;
      bloomParticles.renderOrder = 0;
      bloomParticles.position.x = -0.8; // 向左偏移
      scene.scene.add(bloomParticles);
      bloomParticlesRef.current = bloomParticles;

      gsap.to(uniformsRef.current.uProgress, {
        value: 1,
        duration: 1.5,
        ease: "power2.out",
      });
    });

    createStarRiver();
    createStars();

    // 创建3D播放器
    const player3D = new Player3D({
      onToggle: () => usePlayerStore.getState().toggle(),
      onPrev: () => usePlayerStore.getState().playPrevious(),
      onNext: () => usePlayerStore.getState().playNext(),
      onSeek: (progress) => usePlayerStore.getState().seekTo(progress),
      onVolumeChange: (volume) => usePlayerStore.getState().setVolume(volume),
      onToggleMute: () => usePlayerStore.getState().toggleMute(),
    });
    player3D.group.position.set(-0.8, -2, 1);
    scene.scene.add(player3D.group);
    player3DRef.current = player3D;

    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("mouseup", handleMouseUp);
      cancelAnimationFrame(frameRef.current);

      // 清理播放器
      if (player3DRef.current) {
        player3DRef.current.dispose();
        player3DRef.current = null;
      }

      if (particlesRef.current) {
        sceneRef.current?.remove(particlesRef.current);
        particlesRef.current.geometry.dispose();
        (particlesRef.current.material as THREE.ShaderMaterial).dispose();
        particlesRef.current = null;
      }
      if (bloomParticlesRef.current) {
        sceneRef.current?.remove(bloomParticlesRef.current);
        bloomParticlesRef.current.geometry.dispose();
        (bloomParticlesRef.current.material as THREE.ShaderMaterial).dispose();
        bloomParticlesRef.current = null;
      }
      if (starRiverRef.current) {
        sceneRef.current?.remove(starRiverRef.current);
        starRiverRef.current.geometry.dispose();
        (starRiverRef.current.material as THREE.ShaderMaterial).dispose();
        starRiverRef.current = null;
      }
      if (starsRef.current) {
        sceneRef.current?.remove(starsRef.current);
        starsRef.current.geometry.dispose();
        (starsRef.current.material as THREE.ShaderMaterial).dispose();
        starsRef.current = null;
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
    createDotTexture,
    loadCoverTexture,
    createParticleMaterial,
    createBloomMaterial,
    createStarRiver,
    createStars,
    animate,
    handleResize,
    handleMouseUp,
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
      className="fixed inset-0 z-[100] bg-black"
    >
      {/* Three.js 画布 */}
      <div
        ref={canvasRef}
        className="absolute inset-0 cursor-default"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      />

      {/* 顶部拖拽区域（Tauri 窗口拖拽） */}
      <div className="absolute top-0 left-0 right-0 h-10 flex">
        {/* 左侧红绿灯让位 */}
        <div className="w-[80px]" />
        {/* 可拖动区域 */}
        <div
          data-tauri-drag-region
          className="flex-1"
        />
      </div>

      {/* 歌曲信息 */}
      {current && (
        <div className="absolute top-10 left-6 flex items-center gap-3 pointer-events-auto z-10 select-none">
          {current.cover && (
            <img
              src={current.cover}
              alt={current.title}
              className="w-10 h-10 rounded-lg object-cover"
            />
          )}
          <div>
            <h2 className="text-white text-sm font-medium">{current.title}</h2>
            <p className="text-white/60 text-xs">{current.artist}</p>
          </div>
        </div>
      )}

      {/* 歌词面板 */}
      <LyricsPanel visible={visible} />
    </div>
  );
}
