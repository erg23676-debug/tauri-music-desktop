"use client";

import { useEffect, useRef, useCallback } from "react";
import * as THREE from "three";
import { useThreeScene, useAnimationLoop } from "../hooks";

const PARTICLE_COUNT = 1000;
const VELOCITY_SCALE = 0.08;
const SIZE_MIN = 0.5;
const SIZE_MAX = 2.5;

function createDotTexture(): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 64;
  const ctx = cv.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 31);
  g.addColorStop(0.0, "rgba(255,255,255,0.9)");
  g.addColorStop(0.3, "rgba(255,255,255,0.6)");
  g.addColorStop(0.7, "rgba(255,255,255,0.2)");
  g.addColorStop(1.0, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(cv);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

function createParticleGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(PARTICLE_COUNT * 3);
  const sizes = new Float32Array(PARTICLE_COUNT);
  const phases = new Float32Array(PARTICLE_COUNT);
  const velocities = new Float32Array(PARTICLE_COUNT * 3);

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(Math.random() * 2 - 1);
    const r = 10 + Math.random() * 20;

    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = r * Math.cos(phi);

    sizes[i] = SIZE_MIN + Math.random() * (SIZE_MAX - SIZE_MIN);
    phases[i] = Math.random() * Math.PI * 2;

    velocities[i * 3] = (Math.random() - 0.5) * VELOCITY_SCALE;
    velocities[i * 3 + 1] = (Math.random() - 0.5) * VELOCITY_SCALE;
    velocities[i * 3 + 2] = (Math.random() - 0.5) * VELOCITY_SCALE;
  }

  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
  geo.setAttribute("aVelocity", new THREE.BufferAttribute(velocities, 3));
  return geo;
}

export function ParticleBackground() {
  const containerRef = useRef<HTMLDivElement>(null);
  const particlesRef = useRef<THREE.Points | null>(null);

  const { rendererRef, sceneRef, cameraRef, initScene, handleResize, dispose: disposeScene } = useThreeScene();

  const animate = useCallback((time: number) => {
    if (particlesRef.current) {
      const mat = particlesRef.current.material as THREE.ShaderMaterial;
      mat.uniforms.uTime.value = time;
    }
    if (rendererRef.current && sceneRef.current && cameraRef.current) {
      rendererRef.current.render(sceneRef.current, cameraRef.current);
    }
  }, [rendererRef, sceneRef, cameraRef]);

  const { start: startLoop, stop: stopLoop } = useAnimationLoop((time) => {
    animate(time);
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const refs = initScene(container);
    if (!refs) return;

    const dotTex = createDotTexture();
    const geo = createParticleGeometry();

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixel: { value: Math.min(window.devicePixelRatio, 2) },
        uTexture: { value: dotTex },
      },
      vertexShader: `
        attribute float aSize;
        attribute float aPhase;
        attribute vec3 aVelocity;
        uniform float uTime;
        uniform float uPixel;
        varying float vBrightness;

        void main() {
          float twinkle = 0.6 + 0.4 * sin(uTime + aPhase);
          vBrightness = twinkle;

          vec3 pos = position + aVelocity * uTime;

          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          float dist = max(1.0, -mvPos.z);
          gl_PointSize = clamp(aSize * uPixel * 80.0 / dist, 1.0, 6.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform sampler2D uTexture;
        varying float vBrightness;

        void main() {
          vec4 texColor = texture2D(uTexture, gl_PointCoord);
          gl_FragColor = vec4(texColor.rgb * vBrightness, texColor.a * 0.6);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const particles = new THREE.Points(geo, mat);
    refs.scene.add(particles);
    particlesRef.current = particles;

    window.addEventListener("resize", handleResize);
    startLoop();

    return () => {
      window.removeEventListener("resize", handleResize);
      stopLoop();
      refs.scene.remove(particles);
      geo.dispose();
      mat.dispose();
      dotTex.dispose();
      particlesRef.current = null;
      disposeScene();
    };
  }, [initScene, handleResize, disposeScene, startLoop, stopLoop]);

  return (
    <div
      ref={containerRef}
      aria-hidden
      className="pointer-events-none absolute inset-0 z-0"
    />
  );
}
