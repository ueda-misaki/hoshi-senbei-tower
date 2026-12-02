export class SenbeiAudio {
  private context?: AudioContext
  private master?: GainNode
  private noise?: AudioBuffer
  enabled = true

  unlock() {
    if (!this.enabled) return
    try {
      if (!this.context) {
        const ctx = this.context = new AudioContext()
        this.master = ctx.createGain()
        this.master.gain.value = 0.24
        this.master.connect(ctx.destination)
        this.noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.4), ctx.sampleRate)
        const samples = this.noise.getChannelData(0)
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
      }
      if (this.context.state === 'suspended') void this.context.resume().catch(() => {})
    } catch {
      // The game can still be played on devices without WebAudio.
    }
  }

  mute(muted: boolean) {
    this.enabled = !muted
    if (this.master && this.context) this.master.gain.setTargetAtTime(muted ? 0 : 0.24, this.context.currentTime, 0.01)
    if (!muted) this.unlock()
  }

  private sine(at: number, duration: number, from: number, to: number, volume: number) {
    if (!this.context || !this.master) return
    const tone = this.context.createOscillator()
    const envelope = this.context.createGain()
    tone.frequency.setValueAtTime(from, at)
    tone.frequency.exponentialRampToValueAtTime(to, at + duration)
    envelope.gain.setValueAtTime(0.001, at)
    envelope.gain.exponentialRampToValueAtTime(volume, at + 0.006)
    envelope.gain.exponentialRampToValueAtTime(0.001, at + duration)
    tone.connect(envelope).connect(this.master)
    tone.start(at)
    tone.stop(at + duration)
  }

  private burst(at: number, duration: number, cutoff: number, volume: number) {
    if (!this.context || !this.master || !this.noise) return
    const source = this.context.createBufferSource()
    source.buffer = this.noise
    const filter = this.context.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = cutoff
    const envelope = this.context.createGain()
    envelope.gain.setValueAtTime(volume, at)
    envelope.gain.exponentialRampToValueAtTime(0.001, at + duration)
    source.connect(filter).connect(envelope).connect(this.master)
    source.start(at)
    source.stop(at + duration)
  }

  play(sound: 'drop' | 'crack' | 'break' | 'chime' | 'collapse' | 'wind') {
    if (!this.enabled || !this.context) return
    const at = this.context.currentTime
    switch (sound) {
      case 'drop':
        this.sine(at, 0.13, 132, 49, 0.46)
        this.burst(at, 0.08, 360, 0.22)
        break
      case 'crack':
      case 'break':
        this.burst(at, 0.13, 2400, 0.66)
        this.burst(at + 0.041, 0.09, 1050, 0.42)
        if (sound === 'break') this.burst(at + 0.077, 0.13, 3500, 0.45)
        break
      case 'chime':
        for (const [i, note] of [659.25, 880, 1318.51].entries()) {
          this.sine(at + 0.077 * i, 0.24, note * 1.015, note, 0.21)
          this.sine(at + 0.077 * i, 0.094, note * 2.76, note * 2.72, 0.078)
        }
        break
      case 'collapse':
        for (let i = 0; i < 7; i++) {
          this.burst(at + i * 0.057, 0.13, 1400 - i * 155, 0.47 - 0.043 * i)
        }
        this.sine(at, 0.27, 104, 38, 0.34)
        break
      case 'wind':
        this.burst(at, 0.38, 490, 0.13)
        break
    }
  }
}
