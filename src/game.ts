import Matter from 'matter-js'
import { SenbeiAudio } from './audio'
import {
  cracker, drawCracker, drawPlate, drawSky, makeBody,
  PIXELS_PER_CM, PLATE_LEFT, PLATE_RIGHT, PLATE_Y, WIDTH,
} from './senbei'
import type { Cracker } from './senbei'
import type { Situation } from './voice'

const { Bodies, Body, Composite, Engine, Events, Sleeping } = Matter
const STEP = 1000 / 120
const CRACK_SPEED = 13.2
const BREAK_SPEED = 11.7
const SETTLE_TIME = 500
const TRAY_MARGIN = 43
const RECORD_KEY = 'hoshi-senbei-tower.best'

type Biscuit = { body: Matter.Body; art: Cracker; cracked: boolean; landed: boolean }
type Crumb = { x: number; y: number; vx: number; vy: number; size: number; age: number }
type Wind = { start: number; direction: number; announced: boolean; blowing: boolean }
type View = {
  score: (height: number, count: number, best: number) => void
  impact: (label: string, level: number, visible: boolean) => void
  wind: (label: string) => void
  next: (piece: Cracker) => void
  voice: (situation: Situation) => void
  end: (reason: string, height: number, count: number) => void
}

function readRecord() {
  try {
    const value = Number(localStorage.getItem(RECORD_KEY))
    return Number.isSafeInteger(value) && value > 0 ? value : 0
  } catch {
    return 0
  }
}

export class Game {
  private engine = Engine.create({ enableSleeping: true, positionIterations: 9, velocityIterations: 7 })
  private biscuits = new Map<number, Biscuit>()
  private crumbs: Crumb[] = []
  private plate = Bodies.rectangle(WIDTH / 2, PLATE_Y + 9, PLATE_RIGHT - PLATE_LEFT, 18, {
    isStatic: true, friction: 0.85, frictionStatic: 1, restitution: 0,
  })
  private hits = new Map<Biscuit, number>()
  private active?: Biscuit
  private piece = cracker('star')
  private queued = cracker()
  private aim = WIDTH / 2
  private state: 'ready' | 'falling' | 'over' = 'ready'
  private count = 0
  private height = 0
  private peak = 0
  private best = readRecord()
  private milestone = 0
  private now = 0
  private quietSince = 0
  private nextIdle = 12000
  private saidWobble = false
  private impactUntil = 0
  private windEnabled = true
  private gust: Wind = this.scheduleWind()
  private screenHeight = 400
  private cameraY = 0
  private cameraInitialized = false

  constructor(private view: View, private audio: SenbeiAudio) {
    Events.on(this.engine, 'collisionStart', event => {
      for (const pair of event.pairs) {
        const a = pair.collision.parentA
        const b = pair.collision.parentB
        const normal = pair.collision.normal
        // Matter's collision normal points from B toward A. Use contact-point
        // velocities so a fast rotating tip counts as a hit.
        const point = pair.collision.supports[0]
        const av = Body.getVelocity(a)
        const bv = Body.getVelocity(b)
        const aSpin = Body.getAngularVelocity(a)
        const bSpin = Body.getAngularVelocity(b)
        const dx = av.x - bv.x - aSpin * (point.y - a.position.y) + bSpin * (point.y - b.position.y)
        const dy = av.y - bv.y + aSpin * (point.x - a.position.x) - bSpin * (point.x - b.position.x)
        const speed = Math.max(0, -(dx * normal.x + dy * normal.y))
        for (const body of [a, b]) {
          const biscuit = this.biscuits.get(body.id)
          if (biscuit) this.hits.set(biscuit, Math.max(speed, this.hits.get(biscuit) ?? 0))
        }
      }
    })
    this.reset()
  }

  get ready() { return this.state === 'ready' }

  reset() {
    Composite.clear(this.engine.world, false)
    Engine.clear(this.engine)
    Composite.add(this.engine.world, this.plate)
    this.biscuits.clear()
    this.hits.clear()
    this.crumbs = []
    this.active = undefined
    this.piece = cracker('star')
    this.queued = cracker()
    this.aim = WIDTH / 2
    this.state = 'ready'
    this.count = this.height = this.peak = this.milestone = 0
    this.quietSince = this.impactUntil = 0
    this.nextIdle = this.now + 12000
    this.saidWobble = false
    this.gust = this.scheduleWind()
    this.cameraInitialized = false
    this.view.wind('')
    this.view.impact('', 0, false)
    this.view.next(this.queued)
    this.view.score(0, 0, this.best)
    this.view.voice('start')
  }

  position(x: number) {
    if (this.ready) this.aim = Math.max(26, Math.min(WIDTH - 26, x))
  }

  shift(delta: number) {
    const previousAim = this.aim
    this.position(this.aim + delta)
    if (this.aim === previousAim) return

    const fraction = (this.aim - PLATE_LEFT) / (PLATE_RIGHT - PLATE_LEFT)
    let zone = '中央'
    if (fraction < 0 || fraction > 1) zone = '皿の外'
    else if (fraction < 1 / 3) zone = '皿の左寄り'
    else if (fraction > 2 / 3) zone = '皿の右寄り'
    return `${this.piece.name}、${zone}`
  }

  drop() {
    if (!this.ready) return
    this.active = {
      ...makeBody(this.piece, this.aim, this.spawnY()), cracked: false, landed: false,
    }
    if (this.piece.name === '欠け星煎餅') Body.setAngularVelocity(this.active.body, 0.023)
    this.biscuits.set(this.active.body.id, this.active)
    Composite.add(this.engine.world, this.active.body)
    this.quietSince = this.now
    this.saidWobble = false
    this.state = 'falling'
  }

  setWind(enabled: boolean) {
    this.windEnabled = enabled
    this.gust = this.scheduleWind()
    this.view.wind('')
  }

  private scheduleWind(): Wind {
    return { start: this.now + 15000 + Math.random() * 11000, direction: Math.random() < 0.5 ? -1 : 1, announced: false, blowing: false }
  }

  private updateWind() {
    if (!this.windEnabled) return
    const gust = this.gust
    if (this.now >= gust.start + 1450) {
      this.view.wind('')
      this.gust = this.scheduleWind()
    } else if (this.now >= gust.start) {
      if (!gust.blowing) {
        gust.blowing = true
        this.view.wind(gust.direction < 0 ? '左へ、ふわっ' : '右へ、ふわっ')
        this.audio.play('wind')
      }
      const envelope = Math.sin((this.now - gust.start) / 1450 * Math.PI)
      for (const biscuit of this.biscuits.values()) {
        if (!biscuit.art.light) continue
        if (biscuit.body.isSleeping) Sleeping.set(biscuit.body, false)
        Body.applyForce(biscuit.body, biscuit.body.position, {
          x: gust.direction * envelope * biscuit.body.mass * 0.0004, y: 0,
        })
      }
    } else if (this.now >= gust.start - 1000 && !gust.announced) {
      gust.announced = true
      this.view.wind('そよ風が来るよ')
      this.view.voice('wind')
    }
  }

  private top(ignoreActive = false) {
    let top = PLATE_Y
    for (const biscuit of this.biscuits.values()) {
      if (ignoreActive && biscuit === this.active) continue
      top = Math.min(top, biscuit.body.bounds.min.y)
    }
    return top
  }

  private spawnY() {
    const skyY = PLATE_Y - Math.min(390, this.screenHeight - TRAY_MARGIN - 64)
    return Math.min(skyY, this.top(true) - 122)
  }

  private processHits() {
    let strongest = 0
    let effect: 'drop' | 'crack' | 'break' | undefined
    for (const [biscuit, speed] of this.hits) {
      if (biscuit === this.active && !biscuit.landed) {
        biscuit.landed = true
        effect ??= 'drop'
        strongest = Math.max(strongest, speed)
      }
      if (speed < (biscuit.cracked ? BREAK_SPEED : CRACK_SPEED)) continue
      strongest = Math.max(strongest, speed)
      if (biscuit.cracked) {
        this.shatter(biscuit)
        effect = 'break'
      } else {
        biscuit.cracked = true
        if (effect !== 'break') effect = 'crack'
      }
    }
    this.hits.clear()
    if (!effect) return
    this.audio.play(effect)
    if (effect === 'crack' || effect === 'break') this.view.voice(effect)
    this.view.impact(
      effect === 'break' ? 'こなごな！' : effect === 'crack' ? 'ひび！' : '着地の衝撃',
      Math.min(1, strongest / 15.5), true,
    )
    this.impactUntil = this.now + 720
  }

  private shatter(biscuit: Biscuit) {
    const { body } = biscuit
    this.biscuits.delete(body.id)
    Composite.remove(this.engine.world, body)
    for (let i = 0; i < 19; i++) {
      this.crumbs.push({
        x: body.position.x + (Math.random() - 0.5) * 24,
        y: body.position.y + (Math.random() - 0.5) * 17,
        vx: (Math.random() - 0.5) * 130, vy: -25 - Math.random() * 75,
        size: 1 + Math.random() * 3, age: 0,
      })
    }
  }

  private end(reason: string) {
    this.state = 'over'
    this.audio.play('collapse')
    this.view.wind('')
    this.view.voice('collapse')
    this.view.end(reason, this.height, this.count)
  }

  private updateScore() {
    const newRecord = this.height > this.best
    if (newRecord) {
      this.best = this.height
      try { localStorage.setItem(RECORD_KEY, String(this.best)) } catch { /* storage can be disabled */ }
    }
    const band = Math.floor(this.height / 50)
    if (band > this.milestone) {
      this.milestone = band
      this.audio.play('chime')
    }
    this.view.score(this.height, this.count, this.best)
    return newRecord
  }

  private step() {
    this.now += STEP
    for (const crumb of this.crumbs) {
      crumb.age += STEP / 1000
      crumb.vy += 185 * STEP / 1000
      crumb.x += crumb.vx * STEP / 1000
      crumb.y += crumb.vy * STEP / 1000
    }
    this.crumbs = this.crumbs.filter(crumb => crumb.age < 0.82)
    if (this.impactUntil && this.now >= this.impactUntil) {
      this.impactUntil = 0
      this.view.impact('', 0, false)
    }
    if (this.state !== 'over') this.updateWind()
    Engine.update(this.engine, STEP)
    if (this.state === 'over') {
      this.hits.clear()
      return
    }

    for (const { body } of this.biscuits.values()) {
      if (body.bounds.min.y > PLATE_Y + 11) {
        this.hits.clear()
        this.end('木のお皿から、ころり。')
        return
      }
    }
    this.processHits()
    let moving = false
    let wobbling = false
    for (const biscuit of this.biscuits.values()) {
      const { body } = biscuit
      if (!body.isSleeping && (Body.getSpeed(body) > 0.42 || Body.getAngularSpeed(body) > 0.022)) moving = true
      if (biscuit.landed && (Math.abs(Body.getVelocity(body).x) > 1.25 || Body.getAngularSpeed(body) > 0.055)) wobbling = true
    }
    if (wobbling && !this.saidWobble && !this.impactUntil && this.state === 'falling') {
      this.saidWobble = true
      this.view.voice('wobble')
    }
    if (moving) this.quietSince = this.now
    if (this.now - this.quietSince < SETTLE_TIME || (this.active && !this.active.landed)) return

    const height = Math.round((PLATE_Y - this.top()) / PIXELS_PER_CM)
    const previousHeight = this.height
    this.height = height
    if (height < this.peak / 2) {
      this.view.score(this.height, this.count, this.best)
      this.end('塔が、半分より小さくなっちゃった。')
      return
    }
    this.peak = Math.max(this.peak, height)
    if (this.state === 'falling') {
      if (this.active && this.biscuits.has(this.active.body.id)) this.count++
      this.active = undefined
      this.piece = this.queued
      this.queued = cracker()
      this.state = 'ready'
      this.nextIdle = this.now + 14500
      this.view.next(this.queued)
      const isRecord = this.updateScore()
      this.view.voice(isRecord ? 'record' : height >= 33 ? 'height' : 'calm')
    } else if (height !== previousHeight) {
      if (this.updateScore()) this.view.voice('record')
    } else if (this.now >= this.nextIdle && !this.gust.announced) {
      this.nextIdle = this.now + 16000
      this.view.voice('idle')
    }
  }

  advance() { this.step() }

  draw(ctx: CanvasRenderingContext2D, screenHeight: number, elapsed: number) {
    this.screenHeight = screenHeight
    const highest = this.state === 'over' ? this.top() : Math.min(this.spawnY(), this.top())
    const target = Math.min(PLATE_Y + TRAY_MARGIN - screenHeight, highest - 64)
    if (!this.cameraInitialized) {
      this.cameraY = target
      this.cameraInitialized = true
    }
    this.cameraY += (target - this.cameraY) * (1 - Math.exp(-elapsed / 135))
    drawSky(ctx, screenHeight, this.now / 1000)
    ctx.save()
    ctx.translate(0, -this.cameraY)
    drawPlate(ctx, PLATE_Y)
    if (this.ready) {
      const y = this.spawnY()
      ctx.strokeStyle = '#77504462'
      ctx.lineWidth = 1
      ctx.setLineDash([3, 6])
      ctx.beginPath()
      ctx.moveTo(this.aim, y + 25)
      ctx.lineTo(this.aim, PLATE_Y)
      ctx.stroke()
      ctx.setLineDash([])
      drawCracker(ctx, this.piece, this.aim, y)
    }
    for (const { body, art, cracked } of this.biscuits.values()) {
      if (body.bounds.max.y >= this.cameraY && body.bounds.min.y <= this.cameraY + screenHeight) {
        drawCracker(ctx, art, body.position.x, body.position.y, body.angle, cracked)
      }
    }
    for (const crumb of this.crumbs) {
      ctx.globalAlpha = Math.min(1, (0.82 - crumb.age) * 4)
      ctx.fillStyle = '#be7936'
      ctx.fillRect(crumb.x, crumb.y, crumb.size, crumb.size * 0.78)
    }
    ctx.restore()
  }
}

export { STEP }
