<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDashed,
  ExternalLink,
  Inbox,
  Pencil,
  Sprout,
  Star,
} from 'lucide-vue-next'
import { latest, monday, shiftDay, summary, type Entry, type Journal, type Skill } from './model'
import { useLocalDay } from './draft'
import './review.css'

const props = defineProps<{
  data: Journal
  busy: boolean
  onOpen: (skillId: string) => void
  onEdit: (entry: Entry) => void
  onPractice: (id?: string) => void
  onUpdate: (skill: Skill, message: string) => Promise<boolean>
}>()

const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const monthDay = (day: string) => day.slice(5).replace('-', '/')
const longDate = (day: string) => day.replaceAll('-', '/')
function duration(minutes: number) {
  if (!minutes) return '未计时'
  if (minutes < 60) return minutes + ' 分钟'
  const rest = minutes % 60
  return Math.floor(minutes / 60) + ' 小时' + (rest ? ' ' + rest + ' 分钟' : '')
}

const now = useLocalDay()
const week = computed(() => monday(now.value))
const chosenWeek = ref<string | null>(null)
const start = computed(() => chosenWeek.value ?? week.value)
const end = computed(() => shiftDay(start.value, 6))
const selected = ref<string | null>()
const expanded = ref(false)
const plans = reactive(new Map<string, string>())
const saving = ref(false)
const waiting = computed(() => saving.value || props.busy)

function selectWeek(date: string) {
  chosenWeek.value = date >= week.value ? null : date
  selected.value = undefined
}

const entries = computed(() =>
  latest(props.data.entries.filter((e) => e.day >= start.value && e.day <= end.value)),
)
const totals = computed(() => summary(entries.value))
const days = computed(() =>
  weekdays.map((name, i) => {
    const day = shiftDay(start.value, i)
    const { minutes, count, unknown } = summary(entries.value.filter((e) => e.day === day))
    const label =
      longDate(day) +
      ' ' +
      name +
      '，' +
      count +
      ' 条记录' +
      (minutes ? '，' + minutes + ' 分钟' : '') +
      (unknown ? '，' + unknown + ' 条未计时' : '')
    return { day, name, minutes, count, label }
  }),
)
const max = computed(() => Math.max(...days.value.map((day) => day.minutes), 1))
const activeDays = computed(() => days.value.filter((d) => d.count).length)

// Only the primary skill receives time. Unassigned entries stay visible for sorting.
const groups = computed(() => {
  const grouped = new Map<string | null, Entry[]>()
  for (const e of entries.value) {
    const group = grouped.get(e.skillId)
    if (group) group.push(e)
    else grouped.set(e.skillId, [e])
  }
  const skills = new Map(props.data.skills.map((s) => [s.id, s]))
  return Array.from(grouped, ([id, logs]) => ({
    id,
    skill: id ? skills.get(id) : undefined,
    logs: logs.reverse(),
    ...summary(logs),
  })).sort((a, b) => Number(!a.id) - Number(!b.id))
})

const current = computed(() => groups.value.find((g) => g.id === selected.value) ?? groups.value[0])
const skill = computed(() => current.value?.skill)
const logs = computed(() => current.value?.logs ?? [])
const collapsible = computed(() => !!skill.value && logs.value.length > 2)
const visible = computed(() =>
  collapsible.value && !expanded.value ? [logs.value[0], logs.value[logs.value.length - 1]] : logs.value,
)
watch([start, () => current.value?.id], () => (expanded.value = false))

function attemptLabel(index: number) {
  if (visible.value.length === 1) return '本次练习'
  if (index === 0) return '首次'
  if (index === visible.value.length - 1) return '最近'
  return '第 ' + (index + 1) + ' 次'
}

const pending = computed(() => props.data.skills.filter((s) => s.archivedAt === null && s.next))
const next = computed({
  get: () => (skill.value ? (plans.get(skill.value.id) ?? skill.value.next) : ''),
  set: (value: string) => {
    if (skill.value) plans.set(skill.value.id, value)
  },
})
const changed = computed(() => !!skill.value && next.value.trim() !== skill.value.next)

async function savePlan(practice: boolean) {
  const s = skill.value
  if (!s || waiting.value) return
  if (changed.value) {
    const value = next.value.trim()
    saving.value = true
    try {
      const saved = await props.onUpdate({ ...s, next: value }, value ? '已保存下次练习' : '已清除下次练习')
      if (!saved) return
      plans.delete(s.id)
    } finally {
      saving.value = false
    }
  }
  if (practice) props.onPractice(s.id)
}

function toggleMastered() {
  const s = skill.value
  if (!s || waiting.value) return
  const mastered = s.masteredAt !== null
  void props.onUpdate(
    { ...s, masteredAt: mastered ? null : Date.now() },
    mastered ? '已撤回独立自评' : '已标为能独立做',
  )
}
</script>

<template>
  <div class="rv-page">
    <header class="rv-header">
      <h1 class="rv-title">每周回顾</h1>
      <div class="rv-controls">
        <div class="rv-pager">
          <button type="button" aria-label="上一周" @click="selectWeek(shiftDay(start, -7))">
            <ChevronLeft :size="18" />
          </button>
          <span class="rv-range" aria-live="polite">
            <CalendarDays :size="16" />
            {{ longDate(start) }} 至
            {{ start.slice(0, 4) === end.slice(0, 4) ? monthDay(end) : longDate(end) }}
          </span>
          <button
            type="button"
            aria-label="下一周"
            :disabled="start >= week"
            @click="selectWeek(shiftDay(start, 7))"
          >
            <ChevronRight :size="18" />
          </button>
        </div>
        <button v-if="start !== week" type="button" class="rv-button" @click="selectWeek(week)">
          回本周
        </button>
      </div>
    </header>

    <section class="rv-panel rv-overview" aria-label="所选周学习概览">
      <div class="rv-total">
        <p class="rv-muted">已记录时长</p>
        <p class="rv-time">
          <template v-if="totals.minutes > 0 || !totals.unknown">
            <strong>{{ totals.minutes.toLocaleString('zh-CN') }}</strong> 分钟
          </template>
          <strong v-else class="rv-unmeasured">未计时</strong>
        </p>
        <p class="rv-counts">
          <span
            >学习 <b>{{ activeDays }}</b> 天</span
          >
          <span
            ><b>{{ totals.count }}</b> 条记录</span
          >
          <span v-if="totals.unknown">{{ totals.unknown }} 条未计时</span>
        </p>
      </div>
      <figure class="rv-chart" aria-label="每日已记录的学习分钟数">
        <div
          v-for="d in days"
          :key="d.day"
          class="rv-column"
          :data-current="d.day === now"
          :aria-label="d.label"
          :title="d.label"
          role="img"
        >
          <div class="rv-track">
            <div
              class="rv-bar"
              :data-active="d.minutes > 0"
              :style="{ height: d.minutes ? (d.minutes / max) * 100 + '%' : '3px' }"
            >
              <span>{{ d.minutes || (d.count ? '未计时' : '') }}</span>
            </div>
          </div>
          <span>{{ d.name }}</span>
        </div>
      </figure>
    </section>

    <div v-if="current" class="rv-lower">
      <section class="rv-panel rv-skills">
        <h2 class="rv-heading">练习记录</h2>
        <div class="rv-choices">
          <button
            v-for="group in groups"
            :key="group.id ?? ''"
            class="rv-choice"
            type="button"
            :aria-pressed="current.id === group.id"
            @click="selected = group.id"
          >
            <Inbox v-if="!group.skill" :size="18" />
            <CheckCircle2 v-else-if="group.skill.masteredAt !== null" :size="18" />
            <CircleDashed v-else :size="18" />
            <span>
              <b>{{ group.skill?.name ?? '待整理' }}</b>
              <small
                >{{ group.skill ? group.skill.group + ' · ' : '' }}{{ group.count }} 条 ·
                {{ duration(group.minutes) }}</small
              >
            </span>
            <ChevronRight :size="16" />
          </button>
        </div>
      </section>
      <section class="rv-panel rv-detail">
        <div class="rv-row">
          <h2 class="rv-heading">{{ skill?.name ?? '待整理' }}</h2>
          <template v-if="skill">
            <span v-if="skill.archivedAt !== null" class="rv-muted">已归档</span>
            <button v-else type="button" class="rv-link" @click="onOpen(skill.id)">
              查看技能 <ArrowUpRight :size="16" />
            </button>
          </template>
        </div>
        <div class="rv-attempts">
          <article v-for="(entry, index) in visible" :key="entry.id" class="rv-attempt">
            <div class="rv-meta">
              <b>{{ attemptLabel(index) }}</b>
              <time :datetime="entry.day">{{ monthDay(entry.day) }}</time>
              <span>{{ entry.minutes ? duration(entry.minutes) : '未计时' }}</span>
              <span v-if="skill?.featuredId === entry.id" class="rv-featured"
                ><Star :size="14" />代表作</span
              >
              <button
                class="rv-link rv-edit"
                type="button"
                @click="onEdit(entry)"
                :aria-label="'编辑 ' + monthDay(entry.day) + ' 的记录'"
              >
                <Pencil :size="14" />{{ skill ? '编辑' : '整理' }}
              </button>
            </div>
            <p class="rv-body">{{ entry.body }}</p>
            <a
              v-if="entry.url"
              class="rv-link rv-work"
              :href="entry.url"
              target="_blank"
              rel="noopener noreferrer"
            >
              查看作品 <ExternalLink :size="14" />
            </a>
          </article>
          <button
            v-if="collapsible"
            class="rv-link"
            type="button"
            :aria-expanded="expanded"
            @click="expanded = !expanded"
          >
            {{ expanded ? '只看首次和最近' : '展开全部 ' + logs.length + ' 条记录' }}
          </button>
        </div>
        <div v-if="skill && skill.archivedAt === null" class="rv-actions">
          <div class="rv-row">
            <label class="rv-label" for="rv-next">下次练什么？</label>
            <button
              class="rv-link"
              type="button"
              :disabled="waiting"
              :aria-pressed="skill.masteredAt !== null"
              @click="toggleMastered"
            >
              <CheckCircle2 :size="16" />{{ skill.masteredAt !== null ? '撤回独立自评' : '标为能独立做' }}
            </button>
          </div>
          <textarea
            class="rv-input"
            id="rv-next"
            rows="2"
            placeholder="留一个下次可以直接开始的小任务"
            maxlength="280"
            v-model="next"
            :disabled="waiting"
          />
          <div class="rv-buttons">
            <button
              type="button"
              class="rv-button"
              :disabled="waiting || !changed"
              @click="savePlan(false)"
            >
              <Check :size="16" />保存计划
            </button>
            <button type="button" class="rv-button rv-primary" :disabled="waiting" @click="savePlan(true)">
              {{ changed ? '保存并继续练' : '继续练' }} <ArrowRight :size="16" />
            </button>
          </div>
        </div>
      </section>
    </div>
    <section v-else class="rv-panel rv-empty">
      <div class="rv-row">
        <h2 class="rv-heading"><Sprout :size="21" />这一周还没有记录</h2>
        <button type="button" class="rv-button rv-primary" @click="onPractice()">
          记一次练习 <ArrowRight :size="16" />
        </button>
      </div>
      <h3 v-if="pending.length" class="rv-label">上次留下的练习</h3>
      <div v-for="item in pending" class="rv-pending" :key="item.id">
        <div>
          <b>{{ item.name }}</b>
          <p class="rv-muted">{{ item.next }}</p>
        </div>
        <button type="button" class="rv-link" @click="onPractice(item.id)">
          继续练 <ArrowRight :size="16" />
        </button>
      </div>
    </section>
  </div>
</template>
