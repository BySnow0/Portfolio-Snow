"use client"

import { useEffect, useRef } from "react"

/**
 * A quiet, project-specific atmosphere behind a case study: snow for Snowtify, stars for
 * StarOptimizer, and so on. Purely decorative — it sits behind the content, never takes input,
 * fades as you scroll past the hero, pauses in background tabs and is skipped entirely with
 * prefers-reduced-motion.
 */

type Particle = { x: number; y: number; vx: number; vy: number; r: number; a: number; p: number; t: number }
type Ctx = { w: number; h: number; time: number; dt: number; mouse: { x: number; y: number } }
type Scene = {
  density: number // particles per 10 000 px², capped below
  max: number
  spawn: (c: Ctx, anywhere: boolean) => Particle
  step: (p: Particle, c: Ctx) => boolean // false = respawn
  draw: (g: CanvasRenderingContext2D, p: Particle, c: Ctx) => void
  overlay?: (g: CanvasRenderingContext2D, c: Ctx) => void
}

const rand = (a: number, b: number) => a + Math.random() * (b - a)

const glow = (g: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, a: number) => {
  const grad = g.createRadialGradient(x, y, 0, x, y, r)
  grad.addColorStop(0, `rgba(${rgb},${a})`)
  grad.addColorStop(1, `rgba(${rgb},0)`)
  g.fillStyle = grad
  g.fillRect(x - r, y - r, r * 2, r * 2)
}

/** Shooting star state for StarOptimizer (one at a time, rarely). */
let meteor: { x: number; y: number; vx: number; vy: number; life: number } | null = null
let nextMeteor = 6

const scenes: Record<string, Scene> = {
  // Gentle snowfall, nearer flakes bigger and faster, nudged by the cursor.
  snowtify: {
    density: 0.55,
    max: 90,
    spawn: ({ w, h }, anywhere) => {
      const depth = Math.random() ** 2
      return { x: rand(0, w), y: anywhere ? rand(0, h) : -6, vx: 0, vy: 10 + depth * 30, r: 0.8 + depth * 2.2, a: 0.18 + depth * 0.5, p: rand(0, 6.3), t: depth }
    },
    step: (p, { w, h, dt, time, mouse }) => {
      const dx = p.x - mouse.x
      const dy = p.y - mouse.y
      const d2 = dx * dx + dy * dy
      if (d2 < 8000) p.vx += (dx / Math.sqrt(d2 + 1)) * 500 * dt * (1 - d2 / 8000)
      p.vx *= 0.95
      p.x += (Math.sin(time * 0.2) * 6 * p.t + p.vx) * dt
      p.y += p.vy * dt
      return p.y < h + 8 && p.x > -20 && p.x < w + 20
    },
    draw: (g, p, { time }) => glow(g, p.x + Math.sin(time + p.p) * (4 + p.t * 8), p.y, p.r * 2.4, "226,245,255", p.a),
  },

  // Still, twinkling stars and an occasional shooting star.
  staroptimizer: {
    density: 0.4,
    max: 80,
    spawn: ({ w, h }) => ({ x: rand(0, w), y: rand(0, h), vx: 0, vy: 0, r: rand(0.4, 1.4), a: rand(0.15, 0.6), p: rand(0, 6.3), t: rand(0.3, 1.2) }),
    step: (p, { dt, h }) => {
      p.y -= 1.5 * p.t * dt // the sky drifts very slowly
      if (p.y < -4) p.y = h + 4
      return true
    },
    draw: (g, p, { time }) => {
      const tw = 0.55 + 0.45 * Math.sin(time * p.t * 1.6 + p.p)
      g.fillStyle = `rgba(255,236,196,${p.a * tw})`
      g.beginPath()
      g.arc(p.x, p.y, p.r, 0, Math.PI * 2)
      g.fill()
      if (p.r > 1.15) glow(g, p.x, p.y, p.r * 5, "255,214,140", p.a * tw * 0.25)
    },
    overlay: (g, { w, h, dt, time }) => {
      if (!meteor && time > nextMeteor) {
        meteor = { x: rand(w * 0.2, w), y: rand(0, h * 0.35), vx: -rand(380, 520), vy: rand(140, 220), life: 1 }
        nextMeteor = time + rand(7, 13)
      }
      if (!meteor) return
      meteor.x += meteor.vx * dt
      meteor.y += meteor.vy * dt
      meteor.life -= dt * 0.9
      const tail = 0.18
      const grad = g.createLinearGradient(meteor.x, meteor.y, meteor.x - meteor.vx * tail, meteor.y - meteor.vy * tail)
      grad.addColorStop(0, `rgba(255,240,210,${0.7 * meteor.life})`)
      grad.addColorStop(1, "rgba(255,240,210,0)")
      g.strokeStyle = grad
      g.lineWidth = 1.2
      g.beginPath()
      g.moveTo(meteor.x, meteor.y)
      g.lineTo(meteor.x - meteor.vx * tail, meteor.y - meteor.vy * tail)
      g.stroke()
      if (meteor.life <= 0) meteor = null
    },
  },

  // Rez Bot: soft blurple and gold motes rising like coins tossed in an economy channel.
  "rez-bot": {
    density: 0.28,
    max: 55,
    spawn: ({ w, h }, anywhere) => ({ x: rand(0, w), y: anywhere ? rand(0, h) : h + 8, vx: 0, vy: -rand(8, 22), r: rand(1, 2.6), a: rand(0.15, 0.45), p: rand(0, 6.3), t: Math.random() < 0.3 ? 1 : 0 }),
    step: (p, { dt, time }) => {
      p.x += Math.sin(time * 0.6 + p.p) * 6 * dt
      p.y += p.vy * dt
      return p.y > -10
    },
    draw: (g, p, { h }) => {
      const fade = Math.min(1, p.y / (h * 0.25))
      glow(g, p.x, p.y, p.r * 3, p.t ? "255,206,120" : "140,150,255", p.a * fade)
    },
  },

  // Python Mini Systems: a faint dot grid where cells quietly light up, like a terminal thinking.
  "py-mini-systems": {
    density: 0.12,
    max: 26,
    spawn: ({ w, h }) => ({ x: Math.round(rand(0, w) / 28) * 28, y: Math.round(rand(0, h) / 28) * 28, vx: 0, vy: 0, r: 1.4, a: 0, p: rand(0, 6.3), t: rand(0.25, 0.6) }),
    step: (p, { dt }) => {
      p.p += dt * p.t
      return p.p < Math.PI * 2 + 6.3
    },
    draw: (g, p) => {
      const a = Math.max(0, Math.sin(p.p)) * 0.55
      if (a <= 0) return
      glow(g, p.x, p.y, 10, p.t > 0.42 ? "255,212,59" : "75,139,190", a * 0.5)
      g.fillStyle = `rgba(230,236,240,${a})`
      g.fillRect(p.x - 1, p.y - 1, 2, 2)
    },
    overlay: (g, { w, h }) => {
      g.fillStyle = "rgba(255,255,255,0.035)"
      for (let y = 0; y < h; y += 28) for (let x = 0; x < w; x += 28) g.fillRect(x - 0.5, y - 0.5, 1, 1)
    },
  },

  // The portfolio itself: a monochrome dot grid that swells gently around the cursor.
  portfolio: {
    density: 0,
    max: 0,
    spawn: () => ({ x: 0, y: 0, vx: 0, vy: 0, r: 0, a: 0, p: 0, t: 0 }),
    step: () => true,
    draw: () => {},
    overlay: (g, { w, h, mouse, time }) => {
      for (let y = 0; y < h; y += 32) {
        for (let x = 0; x < w; x += 32) {
          const d = Math.hypot(x - mouse.x, y - mouse.y)
          const near = Math.max(0, 1 - d / 220)
          const wave = 0.5 + 0.5 * Math.sin(x * 0.012 + y * 0.008 + time * 0.6)
          const a = 0.03 + wave * 0.025 + near * 0.22
          const s = 1 + near * 1.6
          g.fillStyle = `rgba(255,255,255,${a})`
          g.fillRect(x - s / 2, y - s / 2, s, s)
        }
      }
    },
  },

  // Vibe: two slow aurora blobs breathing in the background.
  vibe: {
    density: 0,
    max: 0,
    spawn: () => ({ x: 0, y: 0, vx: 0, vy: 0, r: 0, a: 0, p: 0, t: 0 }),
    step: () => true,
    draw: () => {},
    overlay: (g, { w, h, time }) => {
      glow(g, w * (0.3 + 0.08 * Math.sin(time * 0.15)), h * (0.25 + 0.05 * Math.cos(time * 0.2)), Math.max(w, h) * 0.38, "168,120,255", 0.09)
      glow(g, w * (0.72 + 0.06 * Math.cos(time * 0.12)), h * (0.35 + 0.06 * Math.sin(time * 0.17)), Math.max(w, h) * 0.32, "90,220,200", 0.07)
    },
  },
}

export default function ProjectAmbience({ slug }: { slug: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const scene = scenes[slug]

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || !scene) return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const g = canvas.getContext("2d")
    if (!g) return

    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    const c: Ctx = { w: 0, h: 0, time: 0, dt: 0, mouse: { x: -999, y: -999 } }
    let particles: Particle[] = []
    let raf = 0
    let last = performance.now()
    meteor = null
    nextMeteor = 4

    const resize = () => {
      c.w = window.innerWidth
      c.h = window.innerHeight
      canvas.width = Math.round(c.w * ratio)
      canvas.height = Math.round(c.h * ratio)
      g.setTransform(ratio, 0, 0, ratio, 0, 0)
      const count = Math.min(scene.max, Math.round((c.w * c.h) / 10000 * scene.density))
      particles = Array.from({ length: count }, () => scene.spawn(c, true))
    }
    const onMove = (e: PointerEvent) => {
      c.mouse.x = e.clientX
      c.mouse.y = e.clientY
    }
    const onScroll = () => {
      // Full strength over the hero, settling to a whisper further down.
      const fade = 1 - Math.min(1, window.scrollY / (window.innerHeight * 1.2)) * 0.65
      canvas.style.opacity = String(fade)
    }

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      if (document.hidden) return
      c.dt = Math.min(0.05, (now - last) / 1000)
      last = now
      c.time += c.dt
      g.clearRect(0, 0, c.w, c.h)
      scene.overlay?.(g, c)
      for (let i = 0; i < particles.length; i++) {
        if (!scene.step(particles[i], c)) particles[i] = scene.spawn(c, false)
        scene.draw(g, particles[i], c)
      }
    }

    resize()
    onScroll()
    canvas.dataset.on = ""
    window.addEventListener("resize", resize)
    window.addEventListener("pointermove", onMove, { passive: true })
    window.addEventListener("scroll", onScroll, { passive: true })
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener("resize", resize)
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("scroll", onScroll)
    }
  }, [scene])

  if (!scene) return null
  return <canvas ref={ref} className="project-ambience" aria-hidden="true" />
}
