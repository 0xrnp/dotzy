import { smooth } from '../engine/painters/shared'
import { grain, type Pen } from './pen'
import {
  between,
  chance,
  none,
  numbers,
  type Pattern,
  Pushes,
  spreadX,
  spreadY,
  type World,
  waveAt,
} from './world'

/** Pixels of the page for each dot. */
const ROOM = 6600
const MOST_USUAL = 200
/** How far apart two joined dots are, for the way there usually is from one dot to the next. */
const REACH = 1.62
/** More than this and there would be more wires than anybody can look at, or a phone can draw. */
const MOST_REACH = 1.95
/** Pixels from one dot of a wire to the next, and where it begins beside its end. */
const PACE = 4.4
const BESIDE = 6
/** Nearer than this share of the reach a wire has two strands. */
const DOUBLE = 0.62
/** Nearer than this share of the reach two dots make way for each other. */
const ROOMY = 0.62
/** Dots for each light that runs. */
const FOR_ONE = 9
const RUN = 82

interface Light {
  from: number
  to: number
  /** Pixels it has run on this wire. */
  at: number
  /** It comes and goes slowly, also when the wire under it is gone. */
  on: number
  leaves: boolean
}

/** Dots that drift, joined by wires, with lights that run from one to the next. */
export class Net implements Pattern {
  #x = none()
  #y = none()
  #way = none()
  #depth = none()
  /** How bright a dot is because a light has just reached it. */
  #glow = none()
  /** Where the dots are drawn, with what pushes them. */
  #px = none()
  #py = none()
  #pushes = new Pushes()
  #lights: Light[] = []
  #reach = 100
  #edge = 50
  #from = new Uint16Array(0)
  #to = new Uint16Array(0)
  #links = 0
  #head = new Int32Array(0)
  #next = new Int32Array(0)
  #turns = 0

  usual(width: number, height: number): number {
    // In a narrow place they are closer together, or hardly any would be joined.
    const room = ROOM * Math.min(1, Math.max(0.42, width / 1000))
    return Math.min(MOST_USUAL, Math.max(14, (width * height) / room))
  }

  resize(count: number, world: World): void {
    this.#x = numbers(this.#x, count, spreadX)
    this.#y = numbers(this.#y, count, spreadY)
    this.#way = numbers(this.#way, count, (i) => chance(i, 3) * Math.PI * 2)
    this.#depth = numbers(this.#depth, count, (i) => chance(i, 4) ** 1.6)
    this.#glow = numbers(this.#glow, count, () => 0)
    this.#px = new Float32Array(count)
    this.#py = new Float32Array(count)
    this.#next = new Int32Array(count)
    this.#pushes.resize(count)
    this.#lights = this.#lights.filter(({ from, to }) => from < count && to < count)
    this.#place(world)
    this.#join(world)
  }

  /** Where every dot is now. */
  #place({ width, height, reach }: World): void {
    const count = this.#x.length
    const apart = Math.sqrt((width * height) / Math.max(1, count))
    this.#reach = Math.min(reach || Math.min(170, apart * REACH), apart * MOST_REACH)
    // They come and go outside of what is seen, so that no wire appears from nothing.
    this.#edge = this.#reach * 0.55
    const { x, y } = this.#pushes
    for (let i = 0; i < count; i++) {
      this.#px[i] = (this.#x[i] ?? 0) * (width + 2 * this.#edge) - this.#edge + (x[i] ?? 0)
      this.#py[i] = (this.#y[i] ?? 0) * (height + 2 * this.#edge) - this.#edge + (y[i] ?? 0)
    }
  }

  /** Finds the pairs that are near each other. Only dots in the same or the next field are compared. */
  #join({ width, height }: World): void {
    const count = this.#x.length
    const reach = this.#reach
    const columns = Math.max(1, Math.ceil((width + 4 * this.#edge) / reach))
    const rows = Math.max(1, Math.ceil((height + 4 * this.#edge) / reach))
    if (this.#head.length !== columns * rows) this.#head = new Int32Array(columns * rows)
    this.#head.fill(-1)
    const most = count * 12
    if (this.#from.length !== most) {
      this.#from = new Uint16Array(most)
      this.#to = new Uint16Array(most)
    }
    let links = 0
    for (let i = 0; i < count; i++) {
      const x = this.#px[i] ?? 0
      const y = this.#py[i] ?? 0
      const column = Math.min(columns - 1, Math.max(0, Math.floor((x + 2 * this.#edge) / reach)))
      const row = Math.min(rows - 1, Math.max(0, Math.floor((y + 2 * this.#edge) / reach)))
      for (let r = Math.max(0, row - 1); r <= Math.min(rows - 1, row + 1); r++) {
        for (let c = Math.max(0, column - 1); c <= Math.min(columns - 1, column + 1); c++) {
          for (let j = this.#head[r * columns + c] ?? -1; j >= 0; j = this.#next[j] ?? -1) {
            const dx = x - (this.#px[j] ?? 0)
            const dy = y - (this.#py[j] ?? 0)
            if (dx * dx + dy * dy >= reach * reach || links === most) continue
            this.#from[links] = j
            this.#to[links++] = i
          }
        }
      }
      const field = row * columns + column
      this.#next[i] = this.#head[field] ?? -1
      this.#head[field] = i
    }
    this.#links = links
  }

  step(world: World, drift: number, dt: number): boolean {
    const { width, height, pointer, waves, time } = world
    const count = this.#x.length
    const gather = this.#reach * 1.7
    let answers = false
    for (let i = 0; i < count; i++) {
      const depth = this.#depth[i] ?? 0
      const way = (this.#way[i] ?? 0) + 0.9 * Math.sin(time * 0.11 + i * 1.9)
      const pace = between(5, 15, depth) * drift
      const x = (this.#x[i] ?? 0) + (Math.cos(way) * pace) / width
      const y = (this.#y[i] ?? 0) + (Math.sin(way) * pace) / height
      this.#x[i] = x - Math.floor(x)
      this.#y[i] = y - Math.floor(y)
      let fx = 0
      let fy = 0
      if (pointer.on > 0) {
        const dx = pointer.x - (this.#px[i] ?? 0)
        const dy = pointer.y - (this.#py[i] ?? 0)
        const far = Math.sqrt(dx * dx + dy * dy) || 1
        if (far < gather) {
          // Towards the pointer, but not onto it.
          const pull = far < 46 ? (far - 46) * 16 : smooth(1 - far / gather) * 1050
          fx += (dx / far) * pull * pointer.on
          fy += (dy / far) * pull * pointer.on
        }
      }
      for (const wave of waves) {
        const dx = (this.#px[i] ?? 0) - wave.x
        const dy = (this.#py[i] ?? 0) - wave.y
        const lift = waveAt([wave], this.#px[i] ?? 0, this.#py[i] ?? 0)
        if (lift === 0) continue
        const far = Math.sqrt(dx * dx + dy * dy) || 1
        fx += (dx / far) * lift * 1900
        fy += (dy / far) * lift * 1900
        this.#glow[i] = Math.max(this.#glow[i] ?? 0, lift)
      }
      if (this.#pushes.step(i, fx, fy, dt)) answers = true
      const glow = (this.#glow[i] ?? 0) * Math.exp(-dt * 2.6)
      this.#glow[i] = glow < 0.01 ? 0 : glow
      if (glow >= 0.01) answers = true
    }
    this.#place(world)
    this.#join(world)
    if (drift > 0) {
      this.#part(world, drift)
      this.#run(drift)
    }
    return answers
  }

  /** Dots that come too close make way for each other, or their wires would become a knot. */
  #part({ width, height }: World, drift: number): void {
    const room = this.#reach * ROOMY
    for (let link = 0; link < this.#links; link++) {
      const a = this.#from[link] ?? 0
      const b = this.#to[link] ?? 0
      const dx = (this.#px[b] ?? 0) - (this.#px[a] ?? 0)
      const dy = (this.#py[b] ?? 0) - (this.#py[a] ?? 0)
      const far = Math.sqrt(dx * dx + dy * dy)
      if (far >= room || far === 0) continue
      const push = ((1 - far / room) * 34 * drift) / far
      this.#x[a] = (this.#x[a] ?? 0) - (dx * push) / width
      this.#y[a] = (this.#y[a] ?? 0) - (dy * push) / height
      this.#x[b] = (this.#x[b] ?? 0) + (dx * push) / width
      this.#y[b] = (this.#y[b] ?? 0) + (dy * push) / height
    }
  }

  #run(drift: number): void {
    const wanted = Math.min(16, Math.round(this.#x.length / FOR_ONE))
    if (this.#lights.length < wanted && this.#links > 0) {
      const link = Math.floor(chance(this.#turns++, 7) * this.#links)
      const [from, to] = [this.#from[link] ?? 0, this.#to[link] ?? 0]
      this.#lights.push({ from, to, at: chance(this.#turns, 8) * 40, on: 0, leaves: false })
    }
    for (const light of this.#lights) {
      const far = this.#between(light.from, light.to)
      if (far > this.#reach) light.leaves = true
      light.on += (light.leaves ? -3.5 : 3.5) * drift
      if (light.on > 1) light.on = 1
      light.at += RUN * drift
      if (light.at < far || light.leaves) continue
      this.#glow[light.to] = 1
      const next = this.#after(light)
      if (next < 0) light.leaves = true
      else {
        light.at -= far
        light.from = light.to
        light.to = next
      }
    }
    if (this.#lights.some(({ on, leaves }) => leaves && on <= 0))
      this.#lights = this.#lights.filter(({ on, leaves }) => !leaves || on > 0)
  }

  #between(a: number, b: number): number {
    return Math.hypot(
      (this.#px[a] ?? 0) - (this.#px[b] ?? 0),
      (this.#py[a] ?? 0) - (this.#py[b] ?? 0),
    )
  }

  /** Where a light goes next: straight on as well as it can, and not back. */
  #after({ from, to }: Light): number {
    const x = this.#px[to] ?? 0
    const y = this.#py[to] ?? 0
    const dx = x - (this.#px[from] ?? 0)
    const dy = y - (this.#py[from] ?? 0)
    let best = -1
    let most = -0.35
    for (let link = 0; link < this.#links; link++) {
      const [a, b] = [this.#from[link] ?? 0, this.#to[link] ?? 0]
      const other = a === to ? b : b === to ? a : from
      if (other === from) continue
      const far = this.#between(to, other)
      if (far > this.#reach * 0.9 || far === 0) continue
      const ox = (this.#px[other] ?? 0) - x
      const oy = (this.#py[other] ?? 0) - y
      const straight = (dx * ox + dy * oy) / far / (Math.hypot(dx, dy) || 1)
      const wish = straight + 0.8 * chance(this.#turns++, 9)
      if (wish > most) {
        most = wish
        best = other
      }
    }
    return best
  }

  /** How strong a dot may be here. It fades where it comes from and goes to. */
  #seen(i: number, { width, height }: World): number {
    const x = this.#px[i] ?? 0
    const y = this.#py[i] ?? 0
    const out = Math.max(-x, x - width, -y, y - height)
    return out <= 0 ? 1 : smooth(1 - out / this.#edge)
  }

  draw(world: World, pen: Pen): void {
    const { pointer, waves } = world
    const reach = this.#reach
    for (let link = 0; link < this.#links; link++) {
      const a = this.#from[link] ?? 0
      const b = this.#to[link] ?? 0
      const far = this.#between(a, b)
      const near = 1 - far / reach
      const deep = 0.6 + 0.4 * Math.max(this.#depth[a] ?? 0, this.#depth[b] ?? 0)
      const seen = Math.min(this.#seen(a, world), this.#seen(b, world))
      const glow = Math.max(this.#glow[a] ?? 0, this.#glow[b] ?? 0)
      this.#wire(
        pen,
        this.#px[a] ?? 0,
        this.#py[a] ?? 0,
        this.#px[b] ?? 0,
        this.#py[b] ?? 0,
        far,
        near,
        smooth(near * 3) * (0.34 + 0.4 * near) * deep * seen * (1 + 0.6 * glow),
        a * 7 + b * 3,
        waves.length > 0 ? world : null,
      )
    }
    for (let i = 0; i < this.#x.length; i++) {
      const depth = this.#depth[i] ?? 0
      const glow = this.#glow[i] ?? 0
      pen.dot(
        this.#px[i] ?? 0,
        this.#py[i] ?? 0,
        between(2.3, 4.6, depth) + glow * 1.7,
        Math.min(1, between(0.42, 0.85, depth) + glow * 0.5) * this.#seen(i, world),
        glow > 0.35,
      )
    }
    for (const { from, to, at, on } of this.#lights) {
      const far = this.#between(from, to) || 1
      const x = this.#px[from] ?? 0
      const y = this.#py[from] ?? 0
      const dx = ((this.#px[to] ?? 0) - x) / far
      const dy = ((this.#py[to] ?? 0) - y) / far
      const seen = Math.min(this.#seen(from, world), this.#seen(to, world))
      const ends = smooth(at / 14) * smooth((far - at) / 10)
      pen.runner(x + dx * at, y + dy * at + sag(at, far, dx), dx, dy, on * seen * ends)
    }
    if (pointer.on > 0.01) this.#toPointer(world, pen)
  }

  /** The pointer is one more dot of the net, and what is joined to it works. */
  #toPointer({ pointer, time }: World, pen: Pen): void {
    const reach = this.#reach * 1.3
    for (let i = 0; i < this.#x.length; i++) {
      const x = this.#px[i] ?? 0
      const y = this.#py[i] ?? 0
      const dx = x - pointer.x
      const dy = y - pointer.y
      const far = Math.sqrt(dx * dx + dy * dy)
      if (far >= reach || far < 1) continue
      const near = 1 - far / reach
      const strength = smooth(near * 2.6) * pointer.on
      this.#wire(pen, pointer.x, pointer.y, x, y, far, near, strength * 0.7, i, null)
      const at = ((time * 0.7 + chance(i, 11)) % 1) * far
      pen.runner(
        pointer.x + (dx / far) * at,
        pointer.y + (dy / far) * at + sag(at, far, dx / far),
        dx / far,
        dy / far,
        strength * smooth(at / 14) * smooth((far - at) / 10),
      )
    }
  }

  #wire(
    pen: Pen,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    far: number,
    near: number,
    strength: number,
    seed: number,
    lifted: World | null,
  ): void {
    if (strength < 0.015) return
    const dx = (bx - ax) / far
    const dy = (by - ay) / far
    const size = 1.15 + 0.6 * near
    const apart = Math.max(0, near - (1 - DOUBLE)) * 3.1
    const end = far - BESIDE
    let i = seed
    for (let at = BESIDE; at < end; at += PACE, i++) {
      const fade = smooth((at - BESIDE + 5) / 20) * smooth((end - at + 5) / 20)
      const x = ax + dx * at
      const y = ay + dy * at + sag(at, far, dx)
      const lift = lifted ? waveAt(lifted.waves, x, y) : 0
      const alpha = strength * (0.3 + 0.7 * fade) * grain(i) + lift * 0.75
      if (apart < 0.25) {
        pen.dot(x, y, size + lift, alpha, lift > 0.4)
        continue
      }
      // Together at the ends and apart in the middle, like the strands of every wire here.
      const side = apart * (0.4 + 0.6 * fade)
      pen.dot(x - dy * side, y + dx * side, size + lift, alpha, lift > 0.4)
      pen.dot(x + dy * side, y - dx * side, size + lift, alpha * grain(i + 91), lift > 0.4)
    }
  }
}

/** A wire hangs a little between its ends, more when it is long and level. */
const sag = (at: number, far: number, level: number) =>
  ((4 * at * (far - at)) / far) * 0.055 * Math.abs(level)
