<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight, Leaf, ArrowRight, Sprout } from 'lucide-vue-next'
import { type Entry, type Journal, shiftDay, summary } from './model'
import { type EntryDraft, useLocalDay } from './draft'
import { type LogActions, dateLabel } from './garden'
import EntryForm from './EntryForm.vue'
import LogList from './LogList.vue'
import { useRouter } from 'vue-router'
const props = defineProps<{
  data: Journal
  busy: boolean
  actions: LogActions
  draftStore: { current: EntryDraft | null }
  practice: (id: string) => void
  saveEntry: (j: Journal, e: Entry) => Promise<boolean>
  savedDay: { day: string; number: number } | null
}>()
const router = useRouter()
const now = useLocalDay()
const date = ref(now.value)
const search = ref('')
const mode = ref<'date' | 'loose' | 'all'>('date')
const pending = computed(() => props.data.skills.filter((s) => s.archivedAt === null && s.next))
const loose = computed(() => props.data.entries.filter((e) => !e.skillId))
const all = computed(() => {
  const skills = new Map(props.data.skills.map((s) => [s.id, s.name]))
  const q = search.value.trim().toLowerCase()
  return props.data.entries.filter((e) =>
    (e.body + ' ' + (skills.get(e.skillId || '') || '')).toLowerCase().includes(q),
  )
})
const list = computed(() =>
  mode.value === 'date'
    ? props.data.entries.filter((e) => e.day === date.value)
    : mode.value === 'loose'
      ? loose.value
      : all.value,
)
const count = computed(() => summary(list.value))
const totals = computed(() => summary(props.data.entries.filter((e) => e.day === now.value)))
const tabs = computed(
  () =>
    [
      ['date', '按天'],
      ['loose', '待整理' + (loose.value.length ? ' ' + loose.value.length : '')],
      ['all', '全部'],
    ] as const,
)
function setDate(e: Event) {
  const d = (e.target as HTMLInputElement).value
  if (d && d <= now.value && d > '0000-12-31') date.value = d
}
watch(now, (n, old) => {
  if (date.value === old) date.value = n
})
watch(
  () => props.savedDay,
  (v) => {
    if (v) {
      date.value = v.day
      mode.value = 'date'
    }
  },
)
</script>
<template>
  <header class="page-head">
    <div>
      <h1>今天</h1>
      <p class="muted">
        {{ dateLabel(now) }} · 星期{{ '日一二三四五六'[new Date(now + 'T12:00:00').getDay()] }}
      </p>
    </div>
    <slot />
  </header>
  <div class="columns day-layout">
    <div class="stack">
      <section class="card">
        <h2 class="section-title">记一笔</h2>
        <EntryForm :data="data" :busy="busy" :on-save="saveEntry" :draft-store="draftStore" />
      </section>
      <section class="card">
        <div class="row between wrap">
          <h2 class="section-title">学习记录</h2>
          <div class="tabs">
            <button v-for="[k, v] in tabs" :key="k" :aria-pressed="mode === k" @click="mode = k">
              {{ v }}
            </button>
          </div>
        </div>
        <div v-if="mode === 'date'" class="row date-row wrap">
          <button
            class="ib"
            aria-label="前一天"
            :disabled="date === '0001-01-01'"
            @click="date = shiftDay(date, -1)"
          >
            <ChevronLeft :size="16" />
          </button>
          <input aria-label="查看记录日期" type="date" :max="now" :value="date" @change="setDate" />
          <button class="ib" aria-label="后一天" :disabled="date >= now" @click="date = shiftDay(date, 1)">
            <ChevronRight :size="16" />
          </button>
          <button v-if="date !== now" class="link" @click="date = now">回今天</button>
        </div>
        <label v-if="mode === 'all'" class="field search"
          ><input type="search" aria-label="搜索记录" v-model="search" placeholder="搜索学习内容或技能"
        /></label>
        <template v-if="list.length">
          <p class="hint">
            {{ count.count }} 条记录{{ count.minutes ? ' · ' + count.minutes + ' 分钟' : ''
            }}{{ count.unknown ? ' · ' + count.unknown + ' 条未计时' : '' }}
          </p>
          <LogList :data="data" :actions="actions" :entries="list" />
        </template>
        <div v-else class="empty">
          <Leaf :size="26" />{{
            mode === 'date' ? '这天还没有记录' : mode === 'loose' ? '所有记录都已整理' : '没有匹配的记录'
          }}
        </div>
      </section>
    </div>
    <aside class="stack">
      <section class="card daily">
        <div class="row"><Leaf :size="18" />今日学习</div>
        <h2>{{ totals.count }} 条记录{{ totals.minutes ? ' · ' + totals.minutes + ' 分钟' : '' }}</h2>
        <small v-if="totals.unknown">其中 {{ totals.unknown }} 条未计时</small>
        <button class="link" @click="router.push('/review')">查看每周回顾 <ArrowRight :size="16" /></button>
      </section>
      <section class="card stack">
        <h2 class="section-title">继续练习</h2>
        <button v-for="s in pending" :key="s.id" class="plan" @click="practice(s.id)">
          <span
            ><strong>{{ s.name }}</strong
            >{{ s.next }}</span
          ><ChevronRight :size="18" />
        </button>
        <p v-if="!pending.length" class="muted">
          记录时展开「更多」，写下下次准备练什么，再回来就能从这里接着练。
        </p>
        <button class="link" @click="router.push('/tree')">
          <Sprout :size="17" />我的技能树 <ArrowRight :size="15" />
        </button>
      </section>
    </aside>
  </div>
</template>
