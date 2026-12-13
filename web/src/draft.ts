import { onMounted, onUnmounted, ref } from 'vue'
import { today } from './model'

export type EntryDraft = {
  body: string
  primary: string | null
  day: string
  minutes: string
  related: string[]
  url: string
  next: string
  completed: string | null
  adding: boolean
  name: string
  group: string
  more: boolean
}

// A long-running tab must switch to the new day, including after sleep.
export function useLocalDay() {
  const day = ref(today())
  let timer: number
  function sync() {
    day.value = today()
    const now = new Date()
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
    window.clearTimeout(timer)
    timer = window.setTimeout(sync, midnight.getTime() - now.getTime() + 100)
  }
  onMounted(() => {
    sync()
    window.addEventListener('focus', sync)
  })
  onUnmounted(() => {
    window.clearTimeout(timer)
    window.removeEventListener('focus', sync)
  })
  return day
}
