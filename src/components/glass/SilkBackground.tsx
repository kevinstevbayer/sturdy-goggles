"use client";

import { useEffect, useRef, useState } from "react";
import { useLowEnd, useReducedMotion, useThemeAndContrast } from "@/lib/motion";

export interface SilkBackgroundProps {
  /** "work" = calm subtle backdrop; "hero" = sign-in; "presenter" = richest full-bleed ribbons */
  intensity?: "work" | "hero" | "presenter";
  className?: string;
}

const VERT_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

/**
 * Brushed-silk flowing ribbon shader with identical geometry in both Light and Dark themes.
 * Only the lighting/palette smoothly blends via u_dark (0.0 = Light pearl/taupe, 1.0 = Obsidian/gold ridge).
 */
const FRAG_SRC = `
precision mediump float;
varying vec2 v_uv;
uniform float u_time;
uniform float u_dark;
uniform vec2 u_res;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

void main() {
  vec2 uv = v_uv;
  float aspect = u_res.x / max(1.0, u_res.y);
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);

  float t = u_time * 0.16;

  // Two sweeping diagonal silk ribbon folds matching the reference video geometry
  float fold1 = p.y * 1.15 - p.x * 0.72 + 0.24 * sin(p.x * 2.1 + t) + 0.11 * cos(p.y * 2.6 - t * 0.8);
  float fold2 = p.y * 0.85 + p.x * 0.95 - 0.18 + 0.20 * cos(p.x * 1.8 - t * 0.75) + 0.09 * sin(p.y * 3.1 + t);

  float ridge1 = exp(-pow(abs(fold1) * 7.2, 1.35));
  float ridge2 = exp(-pow(abs(fold2 - 0.18) * 6.4, 1.35));
  float softWave = 0.5 + 0.5 * sin(fold1 * 3.8 + fold2 * 2.2);

  // Subtle brushed-silk micro-grain streaks along the ribbon curve
  float brush = sin((fold1 * 90.0 + fold2 * 24.0)) * 0.018 + (hash(floor(uv * u_res * 0.5)) - 0.5) * 0.012;

  // Light palette: warm ivory (#FEF9F6) -> soft taupe (#B5AEA9) with cream lit ridges (#FFF3E2)
  vec3 lightBase = mix(vec3(0.71, 0.682, 0.663), vec3(0.996, 0.976, 0.965), clamp(softWave * 0.78 + uv.y * 0.35, 0.0, 1.0));
  vec3 lightRidge = vec3(1.0, 0.968, 0.915);
  vec3 colLight = mix(lightBase, lightRidge, clamp(ridge1 * 0.85 + ridge2 * 0.65, 0.0, 1.0)) + brush;

  // Dark palette: obsidian (#080808) -> deep charcoal (#161313) with warm champagne-gold ridges
  vec3 darkBase = mix(vec3(0.031, 0.031, 0.031), vec3(0.11, 0.094, 0.088), clamp(softWave * 0.52 + (1.0 - uv.y) * 0.18, 0.0, 1.0));
  vec3 darkRidge = vec3(0.56, 0.43, 0.30);
  vec3 darkHot = vec3(1.0, 0.85, 0.63);
  vec3 colDark = darkBase + darkRidge * (ridge1 * 0.58 + ridge2 * 0.42) + darkHot * pow(max(ridge1, ridge2), 4.0) * 0.52 + brush * 0.45;

  vec3 finalCol = mix(colLight, colDark, u_dark);
  gl_FragColor = vec4(clamp(finalCol, 0.0, 1.0), 1.0);
}
`;

/**
 * Static vector silk fallback with identical ribbon geometry (zero GPU cost).
 */
function StaticSilkFallback({ dark, opacity }: { dark: boolean; opacity: number }) {
  return (
    <svg
      viewBox="0 0 1000 1000"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className="w-full h-full block"
      style={{ opacity, transition: "opacity 600ms ease" }}
    >
      <defs>
        <linearGradient id="silk-bg-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={dark ? "#0A0909" : "#FEF9F6"} />
          <stop offset="55%" stopColor={dark ? "#171413" : "#D9D2CC"} />
          <stop offset="100%" stopColor={dark ? "#080808" : "#B5AEA9"} />
        </linearGradient>
        <linearGradient id="silk-ridge-a" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor={dark ? "#FFD9A0" : "#FFFFFF"} stopOpacity="0" />
          <stop offset="50%" stopColor={dark ? "#FFD9A0" : "#FFF3E2"} stopOpacity={dark ? "0.42" : "0.92"} />
          <stop offset="100%" stopColor={dark ? "#FFD9A0" : "#FFFFFF"} stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="1000" height="1000" fill="url(#silk-bg-grad)" />
      <path
        d="M -120 760 C 160 540, 480 430, 1120 140 L 1120 420 C 560 660, 220 780, -120 1040 Z"
        fill={dark ? "#1A1514" : "#CFC8C2"}
        fillOpacity={dark ? "0.65" : "0.55"}
      />
      <path
        d="M -100 780 C 190 560, 500 450, 1120 150"
        fill="none"
        stroke="url(#silk-ridge-a)"
        strokeWidth="26"
        strokeLinecap="round"
      />
      <path
        d="M -80 260 C 260 440, 620 490, 1100 840"
        fill="none"
        stroke="url(#silk-ridge-a)"
        strokeWidth="18"
        strokeLinecap="round"
        opacity="0.72"
      />
    </svg>
  );
}

export function SilkBackground({ intensity = "work", className = "" }: SilkBackgroundProps) {
  const { theme, contrast } = useThemeAndContrast();
  const reducedMotion = useReducedMotion();
  const { lowEnd } = useLowEnd();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = theme === "dark";
  const isSunlight = contrast === "high";
  const targetDarkRef = useRef(isDark ? 1 : 0);
  const currentDarkRef = useRef(isDark ? 1 : 0);

  useEffect(() => {
    targetDarkRef.current = isDark ? 1 : 0;
  }, [isDark]);

  const useStaticFallback = !mounted || isSunlight || reducedMotion || lowEnd || webglFailed;
  const opacity = intensity === "presenter" ? 1 : intensity === "hero" ? 0.94 : 0.42;

  useEffect(() => {
    if (useStaticFallback) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power"
    });
    if (!gl) {
      setWebglFailed(true);
      return;
    }

    function compile(type: number, src: string) {
      const sh = gl!.createShader(type);
      if (!sh) return null;
      gl!.shaderSource(sh, src);
      gl!.compileShader(sh);
      if (!gl!.getShaderParameter(sh, gl!.COMPILE_STATUS)) {
        gl!.deleteShader(sh);
        return null;
      }
      return sh;
    }

    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      setWebglFailed(true);
      return;
    }

    const prog = gl.createProgram();
    if (!prog) {
      setWebglFailed(true);
      return;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      setWebglFailed(true);
      return;
    }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(prog, "u_time");
    const uDark = gl.getUniformLocation(prog, "u_dark");
    const uRes = gl.getUniformLocation(prog, "u_res");

    let rafId = 0;
    let lastInteraction = performance.now();
    let elapsedSec = 0;
    let lastFrameMs = performance.now();

    const resize = () => {
      // Half-res DPR cap keeps silk 60fps on mid-range Android/iOS
      const scale = Math.min(1, window.devicePixelRatio * 0.55);
      const w = Math.max(1, Math.floor(window.innerWidth * scale));
      const h = Math.max(1, Math.floor(window.innerHeight * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

    const bumpActivity = () => {
      lastInteraction = performance.now();
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointerdown", bumpActivity, { passive: true });
    window.addEventListener("keydown", bumpActivity, { passive: true });

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastFrameMs) / 1000);
      lastFrameMs = now;

      const isIdle = intensity === "work" && now - lastInteraction > 30_000;
      const darkDiff = targetDarkRef.current - currentDarkRef.current;
      const transitioning = Math.abs(darkDiff) > 0.002;

      if (!document.hidden && (!isIdle || transitioning)) {
        if (!isIdle) elapsedSec += dt;
        currentDarkRef.current += darkDiff * Math.min(1, dt * 3.4);

        gl.uniform1f(uTime, elapsedSec);
        gl.uniform1f(uDark, currentDarkRef.current);
        gl.uniform2f(uRes, canvas.width, canvas.height);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointerdown", bumpActivity);
      window.removeEventListener("keydown", bumpActivity);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [useStaticFallback, intensity]);

  if (!mounted || isSunlight) return null;

  return (
    <div
      aria-hidden="true"
      className={"fixed inset-0 -z-10 pointer-events-none overflow-hidden " + className}
      style={{ backgroundColor: "var(--bg)" }}
    >
      {useStaticFallback ? (
        <StaticSilkFallback dark={isDark} opacity={opacity} />
      ) : (
        <canvas
          ref={canvasRef}
          className="w-full h-full block"
          style={{ opacity, transition: "opacity 400ms ease" }}
        />
      )}
    </div>
  );
}
