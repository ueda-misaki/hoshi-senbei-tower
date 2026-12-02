import './style.css'
import { SenbeiAudio } from './audio'
import { Game, STEP } from './game'
import { drawCracker, WIDTH } from './senbei'
import { makeVoice } from './voice'

function element<T extends HTMLElement>(id: string) {
  const found = document.getElementById(id)
  if (!found) throw new Error(`Missing element: ${id}`)
  return found as T
}

const canvas = element<HTMLCanvasElement>('game')
const preview = element<HTMLCanvasElement>('next')
const ctx = canvas.getContext('2d')
const nextCtx = preview.getContext('2d')
if (!ctx || !nextCtx) throw new Error('Canvas unavailable')

const heightEl = element('height')
const countEl = element('count')
const bestEl = element('best')
const wind = element('wind')
const windText = element('wind-text')
const impact = element('impact')
const impactLabel = element('impact-label')
const meter = element<HTMLMeterElement>('impact-level')
const aimStatus = element('aim-status')
const gameOver = element('game-over')
const reasonEl = element('reason')
const result = element('result-score')
const retry = element<HTMLButtonElement>('retry')
const soundToggle = element<HTMLInputElement>('sound')
const windToggle = element<HTMLInputElement>('wind-toggle')
const audio = new SenbeiAudio()

const game = new Game({
  score(height, count, best) {
    heightEl.textContent = String(height)
    countEl.textContent = String(count)
    bestEl.textContent = String(best)
  },
  impact(label, level, visible) {
    impactLabel.textContent = label
    meter.value = level
    impact.hidden = !visible
  },
  wind(label) {
    windText.textContent = label
    wind.hidden = !label
  },
  next(piece) {
    nextCtx.clearRect(0, 0, 84, 84)
    nextCtx.save()
    nextCtx.translate(42, 42)
    nextCtx.scale(1.16, 1.39)
    drawCracker(nextCtx, piece, 0, 0)
    nextCtx.restore()
    preview.setAttribute('aria-label', `つぎは${piece.name}`)
  },
  voice: makeVoice(element('line')),
  end(reason, height, count) {
    reasonEl.textContent = reason
    result.textContent = `${height} cm ・ ${count} 枚`
    gameOver.hidden = false
    retry.focus({ preventScroll: true })
  },
}, audio)

soundToggle.checked = true
windToggle.checked = true
soundToggle.addEventListener('change', () => audio.mute(!soundToggle.checked))
windToggle.addEventListener('change', () => game.setWind(windToggle.checked))
function restart() {
  if (gameOver.hidden) return
  audio.unlock()
  gameOver.hidden = true
  game.reset()
  canvas.focus({ preventScroll: true })
}
retry.addEventListener('click', restart)
retry.addEventListener('pointerup', event => {
  if (event.pointerType === 'touch' && retry.contains(document.elementFromPoint(event.clientX, event.clientY))) {
    restart()
  }
})

let pointer: { id: number, x: number, y: number } | undefined
function aimAt(clientX: number) {
  const rect = canvas.getBoundingClientRect()
  game.position((clientX - rect.left) * WIDTH / rect.width)
}
canvas.addEventListener('pointerdown', event => {
  if (!game.ready || pointer !== undefined || event.button !== 0) return
  event.preventDefault()
  audio.unlock()
  aimAt(event.clientX)
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY }
  canvas.setPointerCapture(pointer.id)
})
canvas.addEventListener('pointermove', event => {
  if (pointer?.id === event.pointerId) aimAt(event.clientX)
})
canvas.addEventListener('pointerup', event => {
  if (pointer?.id !== event.pointerId) return
  const dx = Math.abs(event.clientX - pointer.x)
  const dy = Math.abs(event.clientY - pointer.y)
  pointer = undefined
  if (dy > 24 && dy > dx) return
  aimAt(event.clientX)
  game.drop()
  aimStatus.textContent = ''
})
for (const type of ['pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(type, event => {
    if ((event as PointerEvent).pointerId === pointer?.id) pointer = undefined
  })
}
canvas.addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault()
    const announcement = game.shift(event.key === 'ArrowLeft' ? -7 : 7)
    if (announcement && aimStatus.textContent !== announcement) aimStatus.textContent = announcement
  } else if (event.key === ' ' || event.key === 'Enter') {
    event.preventDefault()
    if (event.repeat) return
    audio.unlock()
    game.drop()
    aimStatus.textContent = ''
  }
})

let width = 0
let height = 0
function resize() {
  if (!ctx) return
  const rect = canvas.getBoundingClientRect()
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  width = rect.width
  height = rect.height
  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(height * dpr)
}
resize()
new ResizeObserver(resize).observe(canvas)

let previous = performance.now()
let accumulated = 0
let firstDrawComplete = false
function tick(time: number) {
  if (!ctx) return
  const delta = Math.min(100, time - previous)
  previous = time
  accumulated += delta
  while (accumulated >= STEP) {
    game.advance()
    accumulated -= STEP
  }
  if (width > 0 && height > 0) {
    const scale = canvas.width / WIDTH
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    game.draw(ctx, canvas.height / scale, delta)
    if (!firstDrawComplete) {
      Object.assign(window, { senbeiReady: true })
      firstDrawComplete = true
    }
  }
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
