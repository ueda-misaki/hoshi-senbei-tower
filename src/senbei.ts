import Matter from 'matter-js'

const { Bodies, Body, Vertices } = Matter
const kinds = ['star', 'round', 'heart', 'chipped', 'mini'] as const
type Kind = typeof kinds[number]
type Point = Matter.Vector
export type Cracker = {
  outline: Point[]
  seed: number
  tone: number
  name: string
  light: boolean
}
const names: Record<Kind, string> = {
  star: '星煎餅', round: '丸煎餅', heart: 'ハート煎餅', chipped: '欠け星煎餅', mini: 'ちび星煎餅',
}
const tau = 2 * Math.PI

export const WIDTH = 360
export const PLATE_Y = 0
export const PLATE_LEFT = 50
export const PLATE_RIGHT = 310
export const PIXELS_PER_CM = 5.25

export function randomFrom(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

export function cracker(kind: Kind = kinds[Math.floor(Math.random() * kinds.length)]): Cracker {
  const seed = Math.floor(Math.random() * 4294967296)
  const random = randomFrom(seed)
  const size = (kind === 'mini' ? 13 : kind === 'star' || kind === 'chipped' ? 25 : 21) * (0.93 + random() * 0.14)
  const vertexCount = kind === 'round' ? 20 : kind === 'heart' ? 36 : 10
  const outline = Array.from({ length: vertexCount }, (_, i) => {
    const angle = i * tau / vertexCount - Math.PI / 2
    const variation = kind === 'round' ? 1 : 0.96 + random() * 0.08
    if (kind === 'heart') {
      const t = angle + Math.PI / 2
      return {
        x: size * Math.sin(t) ** 3 * variation,
        y: -variation * size * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16,
      }
    }
    const radius = kind === 'round' || (i % 2 === 0 && !(kind === 'chipped' && i === 2)) ? size : size * 0.58
    return { x: Math.cos(angle) * radius * variation, y: Math.sin(angle) * radius * variation }
  })
  if (kind === 'heart') outline.reverse()
  return { outline, seed, tone: random(), name: names[kind], light: kind === 'mini' || kind === 'chipped' }
}

export function makeBody(piece: Cracker, x: number, y: number) {
  // The outlines are star-shaped about the origin. A triangle fan preserves the
  // concave edges in Matter, including the notch on the chipped cracker.
  const options = {
    friction: 0.72, frictionStatic: 0.95, frictionAir: 0.009,
    restitution: 0.04, slop: 0.045, sleepThreshold: 60,
  }
  const body = Vertices.isConvex(piece.outline)
    ? Bodies.fromVertices(0, 0, [piece.outline.map(point => ({ ...point }))], options)
    : Body.create({
      ...options,
      parts: piece.outline.map((point, i) => {
        const vertices = Vertices.clockwiseSort([
          { x: 0, y: 0 }, point, piece.outline[(i + 1) % piece.outline.length],
        ])
        const center = Vertices.centre(vertices as Matter.Vertex[])
        return Bodies.fromVertices(center.x, center.y, [vertices])
      }),
    })
  // Match the silhouette's local origin to the compound body's center of mass.
  const localOutline = piece.outline.map(point => ({
    x: point.x - body.position.x,
    y: point.y - body.position.y,
  }))
  Body.setPosition(body, { x, y })
  return { body, art: { ...piece, outline: localOutline } }
}

function shape(ctx: CanvasRenderingContext2D, outline: Point[]) {
  ctx.beginPath()
  ctx.moveTo(outline[0].x, outline[0].y)
  for (const point of outline.slice(1)) ctx.lineTo(point.x, point.y)
  ctx.closePath()
}

export function drawCracker(ctx: CanvasRenderingContext2D, piece: Cracker, x: number, y: number, angle = 0, cracked = false) {
  const random = randomFrom(piece.seed)
  const radius = Math.max(...piece.outline.map(point => Math.hypot(point.x, point.y)))
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  shape(ctx, piece.outline)
  ctx.fillStyle = '#88502e'
  ctx.strokeStyle = '#794729'
  ctx.lineWidth = 3.5
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.fill()
  const glaze = ctx.createLinearGradient(-radius * 0.45, -radius, radius * 0.55, radius)
  glaze.addColorStop(0, '#f8d48a')
  glaze.addColorStop(0.4, `hsl(${37 + 5 * piece.tone} 75% 58%)`)
  glaze.addColorStop(1, `hsl(${24 + 7 * piece.tone} 63% 38%)`)
  ctx.fillStyle = glaze
  ctx.fill()
  ctx.clip()
  for (let i = 0; i < 80; i++) {
    const sx = (random() * 2 - 1) * radius
    const sy = (random() * 2 - 1) * radius
    const type = random()
    ctx.fillStyle = type < 0.2 ? '#493324' : type < 0.42 ? '#ffe7ac' : '#7b471d42'
    ctx.beginPath()
    ctx.ellipse(sx, sy, type < 0.42 ? 1.35 : 0.65, 0.55, random() * tau, 0, tau)
    ctx.fill()
  }
  ctx.strokeStyle = '#fff5c775'
  ctx.lineWidth = 1.8
  ctx.beginPath()
  ctx.ellipse(-radius * 0.22, -radius * 0.23, radius * 0.24, radius * 0.09, -0.45, Math.PI, tau)
  ctx.stroke()
  if (cracked) {
    ctx.scale(radius / 20, radius / 20)
    ctx.strokeStyle = '#56301f'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(-12, -23)
    ctx.lineTo(-4, -8)
    ctx.lineTo(-6, -2)
    ctx.lineTo(3, 2)
    ctx.lineTo(2, 9)
    ctx.lineTo(16, 20)
    ctx.moveTo(3, 2)
    ctx.lineTo(13, -2)
    ctx.lineTo(23, 0)
    ctx.stroke()
  }
  ctx.restore()
}

const dust = randomFrom(91)
const stars = Array.from({ length: 39 }, () => ({
  x: dust() * WIDTH, y: dust(), speed: 1.4 + dust() * 4, radius: 0.65 + dust() * 2,
}))

export function drawSky(ctx: CanvasRenderingContext2D, height: number, time: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, height)
  sky.addColorStop(0, '#fff9e9')
  sky.addColorStop(1, '#f5e8cb')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, WIDTH, height)
  ctx.fillStyle = '#70705013'
  for (let y = 4; y < height; y += 6) {
    const offset = y % 11
    for (let x = offset; x < WIDTH; x += 8) ctx.fillRect(x, y, 0.8, 0.7)
  }
  ctx.fillStyle = '#c3994590'
  for (const star of stars) {
    const x = (star.x + time * star.speed) % WIDTH
    const y = star.y * height + Math.sin(time * 0.6 + star.x) * 4
    const r = star.radius
    ctx.beginPath()
    ctx.moveTo(x, y - r)
    ctx.quadraticCurveTo(x + r * 0.22, y - r * 0.22, x + r, y)
    ctx.quadraticCurveTo(x + r * 0.22, y + r * 0.22, x, y + r)
    ctx.quadraticCurveTo(x - r * 0.22, y + r * 0.22, x - r, y)
    ctx.quadraticCurveTo(x - r * 0.22, y - r * 0.22, x, y - r)
    ctx.fill()
  }
}

function platePath(ctx: CanvasRenderingContext2D, y: number) {
  const width = PLATE_RIGHT - PLATE_LEFT
  ctx.beginPath()
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(PLATE_LEFT, y, width, 18, [2, 2, 9, 9])
  } else {
    ctx.rect(PLATE_LEFT, y, width, 18)
  }
}

export function drawPlate(ctx: CanvasRenderingContext2D, y: number) {
  ctx.fillStyle = '#ebc5cc'
  ctx.fillRect(0, y + 13, WIDTH, 75)
  for (let row = 0; row < 4; row++) {
    for (let x = 6 + (row % 2) * 13; x < WIDTH; x += 27) {
      const flowerY = y + 20 + row * 15
      ctx.fillStyle = row % 2 ? '#fff0db' : '#cd7b91'
      for (let i = 0; i < 5; i++) {
        const angle = i * tau / 5
        ctx.beginPath()
        ctx.arc(x + Math.cos(angle) * 2.5, flowerY + Math.sin(angle) * 2.5, 2, 0, tau)
        ctx.fill()
      }
      ctx.fillStyle = '#82966d'
      ctx.fillRect(x + 4, flowerY + 2, 3, 1.3)
    }
  }
  const wood = ctx.createLinearGradient(0, y, 0, y + 18)
  wood.addColorStop(0, '#dda56d')
  wood.addColorStop(0.38, '#b8794f')
  wood.addColorStop(1, '#875036')
  ctx.fillStyle = wood
  ctx.strokeStyle = '#805032'
  ctx.lineWidth = 1.1
  platePath(ctx, y)
  ctx.fill()
  ctx.stroke()
  ctx.strokeStyle = '#6f3d2e75'
  for (const [offset, length] of [[5, 205], [9, 236], [13, 185]]) {
    ctx.beginPath()
    ctx.moveTo(PLATE_LEFT + 12, y + offset)
    ctx.bezierCurveTo(99, y + offset + 4, 174, y + offset - 3, PLATE_LEFT + length, y + offset)
    ctx.stroke()
  }
}
