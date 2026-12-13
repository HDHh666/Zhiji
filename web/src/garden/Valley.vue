<script setup lang="ts">
import { onMounted, ref } from 'vue'

const canvas = ref<HTMLCanvasElement | null>(null)

// Use fixed coordinates to keep the illustration identical on every update.
onMounted(() => {
  const c = canvas.value?.getContext('2d')
  if (!c) return
  const W = 1600,
    H = 410
  let seed = 741
  function rand() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  c.clearRect(0, 0, W, H)
  const sky = c.createRadialGradient(327, 207, 0, 327, 207, 335)
  sky.addColorStop(0, '#ffd59388')
  sky.addColorStop(1, '#ffecbb00')
  c.fillStyle = sky
  c.fillRect(0, 0, W, H)
  c.fillStyle = '#ffc67c'
  c.beginPath()
  c.arc(327, 207, 55, 0, 7)
  c.fill()
  for (let k = 0; k < 5; k++) {
    const x = 478 + rand() * 195,
      y = 69 + rand() * 64,
      r = 9 + rand() * 7
    c.beginPath()
    c.moveTo(x - r, y - 4)
    c.quadraticCurveTo(x - 4, y - 5, x, y + 1)
    c.quadraticCurveTo(x + 4, y - 5, x + r, y - 5)
    c.lineWidth = 2
    c.strokeStyle = '#678777a8'
    c.stroke()
  }
  const fir = (x: number, y: number, h: number) => {
    c.beginPath()
    c.moveTo(x, y - h)
    for (const d of [-1, 1]) {
      c.moveTo(x, y - h)
      for (let t = 0.12; t <= 1; t += 0.046) {
        const w = (0.07 + rand() * 0.1) * t * h
        c.lineTo(x + d * w, y - h + t * h)
        c.lineTo(x + d * w * 0.45, y - h + (t - 0.035) * h)
      }
      c.lineTo(x, y)
      c.lineTo(x, y - h)
    }
    c.fill()
  }
  const layers = [
    [145, 186, 189, 239, 206, 147, 185, 122, 160, 101, 141, 91, 54],
    [140, 157, 182, 201, 249, 212, 252, 202, 171, 225, 173, 150, 121],
    [181, 192, 227, 230, 263, 303, 261, 295, 259, 240, 210, 200, 145],
    [192, 208, 275, 308, 331, 354, 320, 300, 315, 277, 244, 236, 210],
    [235, 272, 314, 334, 362, 371, 389, 347, 338, 309, 295, 259, 228],
    [285, 357, 369, 410, 435, 465, 430, 411, 405, 391, 355, 305, 282],
  ]
  layers.forEach((points, k) => {
    const heights: number[] = []
    c.fillStyle = ['#d6e7dcb3', '#c4ded0bf', '#aed0bfc2', '#91bdaa', '#669e89', '#3f7f6c'][k]
    let j = 0
    for (let x = 0; x <= W; x++) {
      const t = (x / W) * (points.length - 1),
        i = Math.min(Math.floor(t), points.length - 2)
      j = j * 0.95 + (rand() - 0.5) * 2
      heights.push(
        points[i] +
          (points[i + 1] - points[i]) * (t - i) +
          j +
          4 * Math.sin(x / 21 + k * 1.8) +
          Math.sin(x / 8) * 2,
      )
    }
    c.beginPath()
    c.moveTo(0, H)
    heights.forEach((y, x) => c.lineTo(x, y))
    c.lineTo(W, H)
    c.fill()
    if (k >= 2)
      for (let x = 0; x < W; x += 1 + Math.floor(rand() * (k * 2)))
        fir(x, heights[x] + 6, 7 + rand() * (k - 1) ** 2 * 3.8)
    if (k === 5)
      for (let i = 0; i < 42; i++) {
        const x = i % 2 ? Math.floor(rand() * 190) : W - 1 - Math.floor(rand() * 215)
        c.fillStyle = rand() > 0.4 ? '#397765' : '#285f50'
        fir(x, heights[x] + 42, (65 + rand() * 155) * (1 - Math.min(W - x, x) / 340))
      }
  })
})
</script>

<template>
  <canvas class="valley" width="1600" height="410" ref="canvas" aria-hidden="true" />
</template>
