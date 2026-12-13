import { useEffect, useRef, useState } from 'react'

/**
 * Liquid background: a domain-warped noise field rendered with WebGL, so the
 * colours flow into each other like a liquid, with thin light reflections
 * gliding over the top-left corner. Colours come from CSS variables
 * (`--liquid-*`) and follow the theme.
 *
 * Cheap on purpose: rendered at half resolution, capped at 30 fps, paused in
 * hidden tabs, a single still frame with reduced motion. Without WebGL the CSS
 * lights (`.ambient`) are shown instead.
 */

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`

const FRAG = `
precision mediump float;
uniform vec2 uRes;
uniform float uTime;
uniform vec3 uBase;
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uC3;
uniform vec3 uC4;
uniform float uSheen;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = m * p;
    a *= 0.5;
  }
  return v;
}

float aspect;
vec2 warped;

float blob(vec2 at, vec2 a, float s) {
  vec2 d = (at - a) * vec2(aspect, 1.0);
  return exp(-dot(d, d) / (s * s));
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  aspect = uRes.x / uRes.y;
  vec2 p = vec2(uv.x * aspect, uv.y);
  float t = uTime;

  // two rounds of domain warping: the liquid swirl
  vec2 q = vec2(fbm(p * 1.1 + vec2(0.0, t * 0.05)), fbm(p * 1.1 + vec2(5.2, -t * 0.04)));
  vec2 r = vec2(fbm(p * 1.3 + 2.2 * q + vec2(1.7, 9.2) + t * 0.06),
                fbm(p * 1.3 + 2.2 * q + vec2(8.3, 2.8) - t * 0.05));
  float f = fbm(p * 1.2 + 2.0 * r);
  warped = uv + (r - 0.5) * 0.6;

  // colour pools carried around by the flow (uv has y pointing up)
  vec3 col = uBase;
  col = mix(col, uC4, blob(warped, vec2(0.0, 0.3), 0.55) * 0.75);
  col = mix(col, uC3, blob(warped, vec2(1.0, 0.72), 0.62) * 0.85);
  col = mix(col, uC2, blob(warped, vec2(0.55, 1.05), 0.55) * 0.9);
  col = mix(col, uC1, blob(warped, vec2(0.02, 1.0), 0.6) * 0.95);
  col *= 0.95 + 0.1 * f;

  // light on the liquid: thin moving reflections, strongest top-left
  float glare = blob(uv, vec2(0.08, 0.95), 0.7);
  float ripple = abs(sin(f * 9.0 - t * 0.45 + r.x * 4.0));
  // broad soft sheen with a brighter core, like light on a moving surface
  float reflection = pow(1.0 - ripple, 5.0) * 0.55 + pow(1.0 - ripple, 18.0) * 0.45;
  float specular = smoothstep(0.45, 0.85, q.x) * smoothstep(0.3, 0.7, r.y);
  col += uSheen * glare * (reflection * 0.4 + specular * 0.35);

  // dither against banding
  col += (hash(gl_FragCoord.xy) - 0.5) / 160.0;
  gl_FragColor = vec4(col, 1.0);
}
`

const SCALE = 0.5
const FRAME_MS = 1000 / 30
const STILL_TIME = 24

function hexToRgb(value: string): [number, number, number] {
  const hex = value.trim().replace('#', '')
  const n = parseInt(hex.length === 3 ? hex.replace(/./g, (c) => c + c) : hex, 16)
  if (Number.isNaN(n)) return [0.5, 0.5, 0.5]
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

function readPalette() {
  const cs = getComputedStyle(document.documentElement)
  const get = (name: string) => hexToRgb(cs.getPropertyValue(name))
  return {
    base: get('--liquid-base'),
    c1: get('--liquid-1'),
    c2: get('--liquid-2'),
    c3: get('--liquid-3'),
    c4: get('--liquid-4'),
    sheen: parseFloat(cs.getPropertyValue('--liquid-sheen')) || 0,
  }
}

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

/** CSS fallback: soft lights drifting with keyframes. */
function AmbientLights() {
  return (
    <div className="ambient" aria-hidden="true">
      <span className="glow-a" />
      <span className="glow-b" />
      <span className="glow-c" />
      <span className="glow-d" />
      <span className="sheen-a" />
      <span className="sheen-b" />
    </div>
  )
}

export function LiquidBackground() {
  const ref = useRef<HTMLCanvasElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' })
    if (!gl) return setFailed(true)

    const vs = compile(gl, gl.VERTEX_SHADER, VERT)
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG)
    const program = gl.createProgram()
    if (!vs || !fs || !program) return setFailed(true)
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return setFailed(true)
    gl.useProgram(program)

    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const aPos = gl.getAttribLocation(program, 'aPos')
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

    const u = (name: string) => gl.getUniformLocation(program, name)
    const uRes = u('uRes')
    const uTime = u('uTime')
    const uBase = u('uBase')
    const uC = [u('uC1'), u('uC2'), u('uC3'), u('uC4')]
    const uSheen = u('uSheen')

    let palette = readPalette()
    function applyPalette() {
      gl!.uniform3fv(uBase, palette.base)
      ;[palette.c1, palette.c2, palette.c3, palette.c4].forEach((c, i) => gl!.uniform3fv(uC[i], c))
      gl!.uniform1f(uSheen, palette.sheen)
    }
    applyPalette()

    function resize() {
      const w = Math.max(1, Math.round(window.innerWidth * SCALE))
      const h = Math.max(1, Math.round(window.innerHeight * SCALE))
      // the canvas may already have the right size (StrictMode runs effects twice),
      // but this program still needs the viewport and resolution
      if (canvas!.width !== w || canvas!.height !== h) {
        canvas!.width = w
        canvas!.height = h
      }
      gl!.viewport(0, 0, w, h)
      gl!.uniform2f(uRes, w, h)
    }
    resize()

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    const start = performance.now() - STILL_TIME * 1000
    let raf = 0
    let last = 0

    function draw(seconds: number) {
      gl!.uniform1f(uTime, seconds)
      gl!.drawArrays(gl!.TRIANGLES, 0, 3)
    }

    function frame(now: number) {
      raf = requestAnimationFrame(frame)
      if (now - last < FRAME_MS) return
      last = now
      draw((now - start) / 1000)
    }

    function run() {
      cancelAnimationFrame(raf)
      raf = 0
      if (reduce.matches || document.hidden) draw(STILL_TIME)
      else raf = requestAnimationFrame(frame)
    }
    run()

    const onResize = () => {
      resize()
      if (!raf) draw(STILL_TIME)
    }
    const themeObserver = new MutationObserver(() => {
      palette = readPalette()
      applyPalette()
      if (!raf) draw(STILL_TIME)
    })
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    const onLost = (e: Event) => {
      e.preventDefault()
      setFailed(true)
    }
    window.addEventListener('resize', onResize)
    document.addEventListener('visibilitychange', run)
    reduce.addEventListener('change', run)
    canvas.addEventListener('webglcontextlost', onLost)

    return () => {
      cancelAnimationFrame(raf)
      themeObserver.disconnect()
      window.removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', run)
      reduce.removeEventListener('change', run)
      canvas.removeEventListener('webglcontextlost', onLost)
      gl.deleteProgram(program)
      gl.deleteBuffer(buffer)
    }
  }, [])

  if (failed) return <AmbientLights />
  return <canvas ref={ref} className="liquid-bg" aria-hidden="true" />
}
