// sin and cos from fdlibm, as V8 ships them (src/base/ieee754.cc), including the
// fused multiply-adds the compiler emits for that code on arm64. Math.sin and
// Math.cos differ in the last bit between JavaScript engines; one implementation
// keeps the built .glb files byte-identical on every runtime.
//
// ====================================================
// Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//
// Developed at SunSoft, a Sun Microsystems, Inc. business.
// Permission to use, copy, modify, and distribute this
// software is freely granted, provided that this notice
// is preserved.
// ====================================================

const scratch = new DataView(new ArrayBuffer(8))

function highWord(x: number): number {
  scratch.setFloat64(0, x, true)
  return scratch.getInt32(4, true)
}

function withHighWord(high: number): number {
  scratch.setInt32(4, high, true)
  scratch.setInt32(0, 0, true)
  return scratch.getFloat64(0, true)
}

function exponentBits(x: number): number {
  return (highWord(x) >> 20) & 0x7ff
}

// One step toward +Infinity (dir 1) or -Infinity (dir -1); x is finite and non-zero.
function nextToward(x: number, dir: number): number {
  scratch.setFloat64(0, x, true)
  let lo = scratch.getUint32(0, true)
  let hi = scratch.getUint32(4, true)
  const away = (x > 0) === (dir > 0)
  if (away) {
    lo = (lo + 1) >>> 0
    if (lo === 0) hi = (hi + 1) >>> 0
  } else {
    if (lo === 0) hi = (hi - 1) >>> 0
    lo = (lo - 1) >>> 0
  }
  scratch.setUint32(0, lo, true)
  scratch.setUint32(4, hi, true)
  return scratch.getFloat64(0, true)
}

function isOddMantissa(x: number): boolean {
  scratch.setFloat64(0, x, true)
  return (scratch.getUint32(0, true) & 1) === 1
}

const SPLITTER = 134217729

// a * b + c with a single rounding (Boldo and Melquiond, "Emulation of FMA and
// correctly rounded sums: proved algorithms using rounding to odd", 2008).
// Exact for the magnitudes used here: no overflow, no underflow.
export function fma(a: number, b: number, c: number): number {
  const p = a * b
  const ca = SPLITTER * a
  const ah = ca - (ca - a)
  const al = a - ah
  const cb = SPLITTER * b
  const bh = cb - (cb - b)
  const bl = b - bh
  const pErr = ((ah * bh - p) + ah * bl + al * bh) + al * bl

  const s = c + p
  const sv = s - c
  const sErr = (c - (s - sv)) + (p - sv)

  let tail = sErr + pErr
  const tv = tail - sErr
  const tailErr = (sErr - (tail - tv)) + (pErr - tv)
  if (tailErr !== 0 && !isOddMantissa(tail)) tail = nextToward(tail, tailErr)
  return s + tail
}

const NPIO2_HW = [
  0x3ff921fb, 0x400921fb, 0x4012d97c, 0x401921fb, 0x401f6a7a, 0x4022d97c, 0x4025fdbb, 0x402921fb,
  0x402c463a, 0x402f6a7a, 0x4031475c, 0x4032d97c, 0x40346b9c, 0x4035fdbb, 0x40378fdb, 0x403921fb,
  0x403ab41b, 0x403c463a, 0x403dd85a, 0x403f6a7a, 0x40407e4c, 0x4041475c, 0x4042106c, 0x4042d97c,
  0x4043a28c, 0x40446b9c, 0x404534ac, 0x4045fdbb, 0x4046c6cb, 0x40478fdb, 0x404858eb, 0x404921fb,
]
const INVPIO2 = 6.36619772367581382433e-1
const PIO2_1 = 1.57079632673412561417
const PIO2_1T = 6.07710050650619224932e-11
const PIO2_2 = 6.07710050630396597660e-11
const PIO2_2T = 2.02226624879595063154e-21
const PIO2_3 = 2.02226624871116645580e-21
const PIO2_3T = 8.47842766036889956997e-32

const S1 = -1.66666666666666324348e-1
const S2 = 8.33333333332248946124e-3
const S3 = -1.98412698298579493134e-4
const S4 = 2.75573137070700676789e-6
const S5 = -2.50507602534068634195e-8
const S6 = 1.58969099521155010221e-10

const C1 = 4.16666666666666019037e-2
const C2 = -1.38888888888741095749e-3
const C3 = 2.48015872894767294178e-5
const C4 = -2.75573143513906633035e-7
const C5 = 2.08757232129817482790e-9
const C6 = -1.13596475577881948265e-11

// x reduced by multiples of pi/2 to y0 + y1; returns the multiple.
// Only |x| up to 2^19 * pi/2 is handled: the geometry never goes near that.
function remPio2(x: number, y: [number, number]): number {
  const hx = highWord(x)
  const ix = hx & 0x7fffffff
  if (ix <= 0x3fe921fb) {
    y[0] = x
    y[1] = 0
    return 0
  }
  if (ix < 0x4002d97c) {
    const sign = hx > 0 ? 1 : -1
    let z = x - sign * PIO2_1
    if (ix !== 0x3ff921fb) {
      y[0] = z - sign * PIO2_1T
      y[1] = (z - y[0]) - sign * PIO2_1T
    } else {
      z -= sign * PIO2_2
      y[0] = z - sign * PIO2_2T
      y[1] = (z - y[0]) - sign * PIO2_2T
    }
    return sign
  }
  if (ix > 0x413921fb) throw new RangeError(`sin/cos argument ${x} is out of range`)

  let t = Math.abs(x)
  const n = fma(t, INVPIO2, 0.5) | 0
  const fn = n
  let r = fma(fn, -PIO2_1, t)
  let w = fn * PIO2_1T
  if (n < 32 && ix !== NPIO2_HW[n - 1]) {
    y[0] = r - w
  } else {
    const j = ix >> 20
    y[0] = r - w
    if (j - exponentBits(y[0]) > 16) {
      t = r
      w = fn * PIO2_2
      r = t - w
      w = fma(fn, PIO2_2T, -((t - r) - w))
      y[0] = r - w
      if (j - exponentBits(y[0]) > 49) {
        t = r
        w = fn * PIO2_3
        r = t - w
        w = fma(fn, PIO2_3T, -((t - r) - w))
        y[0] = r - w
      }
    }
  }
  y[1] = (r - y[0]) - w
  if (hx < 0) {
    y[0] = -y[0]
    y[1] = -y[1]
    return -n
  }
  return n
}

function kernelSin(x: number, y: number, iy: number): number {
  const ix = highWord(x) & 0x7fffffff
  if (ix < 0x3e400000 && (x | 0) === 0) return x
  const z = x * x
  const v = z * x
  const r = fma(z, fma(z, fma(z, fma(z, S6, S5), S4), S3), S2)
  if (iy === 0) return fma(v, fma(z, r, S1), x)
  const negV = -v
  const inner = fma(y, 0.5, negV * r)
  return x - fma(negV, S1, fma(z, inner, -y))
}

function kernelCos(x: number, y: number): number {
  const ix = highWord(x) & 0x7fffffff
  if (ix < 0x3e400000 && (x | 0) === 0) return 1
  const z = x * x
  const r = z * fma(z, fma(z, fma(z, fma(z, fma(z, C6, C5), C4), C3), C2), C1)
  const tail = fma(z, r, -(x * y))
  if (ix < 0x3fd33333) return 1 - fma(z, 0.5, -tail)
  const qx = ix > 0x3fe90000 ? 0.28125 : withHighWord(ix - 0x00200000)
  const hz = fma(z, 0.5, -qx)
  const a = 1 - qx
  return a + (tail - hz)
}

const reduced: [number, number] = [0, 0]

export function sin(x: number): number {
  const ix = highWord(x) & 0x7fffffff
  if (ix <= 0x3fe921fb) return kernelSin(x, 0, 0)
  if (ix >= 0x7ff00000) return x - x
  const n = remPio2(x, reduced)
  const [y0, y1] = reduced
  switch (n & 3) {
    case 0:
      return kernelSin(y0, y1, 1)
    case 1:
      return kernelCos(y0, y1)
    case 2:
      return -kernelSin(y0, y1, 1)
    default:
      return -kernelCos(y0, y1)
  }
}

export function cos(x: number): number {
  const ix = highWord(x) & 0x7fffffff
  if (ix <= 0x3fe921fb) return kernelCos(x, 0)
  if (ix >= 0x7ff00000) return x - x
  const n = remPio2(x, reduced)
  const [y0, y1] = reduced
  switch (n & 3) {
    case 0:
      return kernelCos(y0, y1)
    case 1:
      return -kernelSin(y0, y1, 1)
    case 2:
      return -kernelCos(y0, y1)
    default:
      return kernelSin(y0, y1, 1)
  }
}
