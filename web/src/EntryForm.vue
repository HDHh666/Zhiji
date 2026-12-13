<script setup lang="ts">
import { computed, nextTick, reactive, ref, useId, watch } from 'vue'
import { Check, ChevronDown, Clock3, CornerDownRight, Plus, Sprout } from 'lucide-vue-next'
import { latest, today, uid, type Entry, type Journal, type Skill } from './model'
import { useLocalDay, type EntryDraft } from './draft'
import './entryForm.css'

const props = defineProps<{
  draftStore?: { current: EntryDraft | null }
  data: Journal
  initial?: Entry
  defaultSkill?: string | null
  defaultDay?: string
  busy: boolean
  onSave: (data: Journal, entry: Entry) => Promise<boolean>
  onCancel?: () => void
  compact?: boolean
}>()

const id = useId()
const form = ref<HTMLFormElement | null>(null)
const now = useLocalDay()
const error = ref('')
const pending = ref(false)
const waiting = computed(() => pending.value || props.busy)
let requestIds: { id: string; skillId: string } | undefined

function newDraft(): EntryDraft {
  return {
    body: '',
    primary: props.defaultSkill ?? null,
    day: props.defaultDay ?? '',
    minutes: '',
    related: [],
    url: '',
    next: '',
    completed: null,
    adding: false,
    name: '',
    group: '',
    more: false,
  }
}

function restore(): EntryDraft {
  const saved = props.initial
  if (saved) {
    return {
      ...newDraft(),
      body: saved.body,
      primary: saved.skillId,
      day: saved.day,
      minutes: saved.minutes?.toString() ?? '',
      related: [...saved.related],
      url: saved.url,
      more: Boolean(saved.url || saved.related.length),
    }
  }
  const draft = props.draftStore?.current
  if (!draft) return newDraft()
  const active = (key: string | null) =>
    props.data.skills.some((s) => s.id === key && s.archivedAt === null)
  return {
    ...draft,
    primary: active(draft.primary) ? draft.primary : (props.defaultSkill ?? null),
    related: draft.related.filter(active),
  }
}

const draft = reactive<EntryDraft>(restore())
watch(draft, (value) => {
  if (props.draftStore && !props.initial) {
    props.draftStore.current = { ...value, related: [...value.related] }
  }
})

const active = computed(() => props.data.skills.filter((s) => s.archivedAt === null))
const groups = computed(() => {
  const grouped = new Map<string, Skill[]>()
  for (const s of active.value) {
    const items = grouped.get(s.group)
    if (items) items.push(s)
    else grouped.set(s.group, [s])
  }
  return [...grouped]
})
const recent = computed(() => {
  const byId = new Map(active.value.map((s) => [s.id, s]))
  const items: Skill[] = []
  for (const key of [props.data.lastSkillId, ...latest(props.data.entries).map((e) => e.skillId)]) {
    const item = key && byId.get(key)
    if (item && !items.includes(item)) items.push(item)
    if (items.length === 3) break
  }
  return items
})
const archivedMain = computed(() =>
  props.data.skills.find((s) => s.archivedAt !== null && s.id === props.initial?.skillId),
)
const direction = computed(() => draft.group.trim() || '其他')
const sameName = (a: string, b: string) =>
  a.normalize('NFKC').toLowerCase() === b.normalize('NFKC').toLowerCase()
const selected = computed(() =>
  props.data.skills.find((s) =>
    draft.adding
      ? sameName(s.name, draft.name.trim()) && sameName(s.group, direction.value)
      : s.id === draft.primary,
  ),
)
const companions = computed(() =>
  props.data.skills.filter(
    (s) => s.id !== selected.value?.id && (s.archivedAt === null || props.initial?.related.includes(s.id)),
  ),
)
const included = computed(() => draft.related.filter((key) => key !== selected.value?.id))

function skillLabel(skill: Skill) {
  return props.data.skills.some((s) => s.id !== skill.id && s.name === skill.name)
    ? skill.group + ' / ' + skill.name
    : skill.name
}

function choose(key: string | null) {
  draft.adding = false
  draft.primary = key
  draft.related = draft.related.filter((id) => id !== key)
  draft.completed = null
  error.value = ''
}

function toggleRelated(key: string) {
  draft.related = included.value.includes(key)
    ? included.value.filter((id) => id !== key)
    : [...included.value, key]
}

function toggleCreate() {
  draft.adding = !draft.adding
  draft.completed = null
  error.value = ''
  if (draft.adding) focusField('name')
}

function focusField(field: string) {
  nextTick(() => form.value?.querySelector<HTMLElement>('[name="' + field + '"]')?.focus())
}

function invalid(field: string, message: string) {
  error.value = message
  focusField(field)
}

function keyboard(event: KeyboardEvent) {
  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.isComposing) {
    event.preventDefault()
    if (!event.repeat) form.value?.requestSubmit()
  }
}

async function submit() {
  if (waiting.value) return
  const day = draft.day || today()
  const skill = selected.value
  const next = draft.next.trim()
  const url = draft.url.trim()
  if (!draft.body.trim()) return invalid('body', '请先写下这次学了什么。')
  if (draft.adding && !draft.name.trim()) return invalid('name', '请填写新技能的名称。')
  if (draft.adding && skill && skill.archivedAt !== null) {
    return invalid('name', '同名技能已归档，请先恢复它，或换个名称。')
  }
  if (day > today() || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return invalid('day', '请选今天或过去的日期。')
  if (
    !form.value?.querySelector<HTMLInputElement>('[name="minutes"]')?.validity.valid ||
    (draft.minutes && !/^\d+$/.test(draft.minutes))
  ) {
    return invalid('minutes', '时长可留空，填写时请输入 1 到 1440 的整数分钟。')
  }
  if (url) {
    try {
      if (!/^https?:\/\//i.test(url) || /[\s\\]/.test(url) || !new URL(url).hostname) throw new Error()
    } catch {
      draft.more = true
      return invalid('url', '作品链接请以 https:// 或 http:// 开头，并填写完整地址。')
    }
  }
  if (next && !draft.adding && !skill) return invalid('primary', '请为下次练习选择主练技能。')

  pending.value = true
  error.value = ''
  try {
    // Reuse IDs after a failed network request until this draft is saved.
    requestIds ??= { id: props.initial?.id ?? uid(), skillId: uid() }
    const created = draft.adding && !skill
    const skillId = created ? requestIds.skillId : (skill?.id ?? null)
    const stamp = Date.now()
    const entry: Entry = {
      id: requestIds.id,
      body: draft.body.trim(),
      skillId,
      day,
      url,
      minutes: draft.minutes ? Number(draft.minutes) : null,
      related: included.value,
      createdAt: props.initial?.createdAt ?? stamp,
      updatedAt: stamp,
    }
    let skills = props.data.skills
    if (created) {
      skills = [
        ...skills,
        {
          id: requestIds.skillId,
          name: draft.name.trim(),
          group: direction.value,
          next,
          archivedAt: null,
          masteredAt: null,
          featuredId: null,
        },
      ]
    } else if (skillId && (next || draft.completed === skillId)) {
      skills = skills.map((s) => (s.id === skillId ? { ...s, next } : s))
    }
    const updated: Journal = {
      ...props.data,
      skills,
      lastSkillId: skillId,
      entries: props.initial
        ? props.data.entries.map((e) => (e.id === entry.id ? entry : e))
        : [...props.data.entries, entry],
    }
    if (!(await props.onSave(updated, entry))) return
    requestIds = undefined
    if (props.draftStore && !props.initial) props.draftStore.current = null
    Object.assign(draft, newDraft())
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '保存失败，请保留内容后重试。'
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <form
    ref="form"
    class="ef-root"
    :class="{ 'ef-compact': compact }"
    novalidate
    @submit.prevent="submit"
    @input="error = ''"
    @keydown="keyboard"
  >
    <fieldset class="ef-fields" :disabled="waiting">
      <textarea
        v-model="draft.body"
        name="body"
        class="ef-body"
        :rows="compact ? 3 : 4"
        required
        aria-label="学习内容"
        placeholder="刚才学了什么？"
      />
      <div v-if="selected?.next" class="ef-plan">
        <CornerDownRight :size="16" aria-hidden="true" />
        <p><b>上次留下的练习</b>{{ selected.next }}</p>
        <label v-if="!initial">
          <input type="checkbox" v-model="draft.completed" :true-value="selected.id" :false-value="null" />
          已完成
        </label>
      </div>
      <div class="ef-main">
        <label class="ef-primary"
          >主练技能
          <span class="ef-control">
            <Sprout :size="16" aria-hidden="true" />
            <select
              name="primary"
              aria-label="主练技能"
              :value="draft.adding ? '' : (draft.primary ?? '')"
              @change="choose(($event.target as HTMLSelectElement).value || null)"
            >
              <option value="">{{ draft.adding ? '新建技能' : '待整理' }}</option>
              <optgroup v-for="[group, items] in groups" :key="group" :label="group">
                <option v-for="s in items" :key="s.id" :value="s.id">{{ skillLabel(s) }}</option>
              </optgroup>
              <option v-if="archivedMain" :value="archivedMain.id">
                {{ archivedMain.name }}（已归档）
              </option>
            </select>
            <ChevronDown :size="15" aria-hidden="true" />
          </span>
        </label>
        <label
          >学习日期
          <input
            name="day"
            type="date"
            required
            :value="draft.day || now"
            :max="now"
            @input="draft.day = ($event.target as HTMLInputElement).value"
          />
        </label>
        <label
          >用时
          <span class="ef-control">
            <Clock3 :size="15" aria-hidden="true" />
            <input
              name="minutes"
              aria-label="用时（分钟）"
              type="number"
              inputmode="numeric"
              min="1"
              max="1440"
              step="1"
              placeholder="选填"
              :value="draft.minutes"
              @input="draft.minutes = ($event.target as HTMLInputElement).value"
            />
            <span aria-hidden="true">分钟</span>
          </span>
        </label>
      </div>
      <div class="ef-quick">
        <button
          v-for="s in recent"
          type="button"
          :key="s.id"
          :aria-pressed="s.id === selected?.id"
          @click="choose(s.id === selected?.id ? null : s.id)"
        >
          {{ skillLabel(s) }}
        </button>
        <button
          type="button"
          class="ef-create"
          :aria-expanded="draft.adding"
          :aria-controls="id + '-new'"
          @click="toggleCreate"
        >
          <Plus :size="14" />{{ draft.adding ? '取消新建' : '新建技能' }}
        </button>
      </div>
      <div v-if="draft.adding" class="ef-new" :id="id + '-new'">
        <label
          >技能名称
          <input name="name" v-model="draft.name" required maxlength="80" placeholder="例如，声音衔接" />
        </label>
        <label
          >方向
          <input
            name="group"
            v-model="draft.group"
            :list="id + '-groups'"
            maxlength="45"
            placeholder="选填，默认归入其他"
          />
        </label>
        <datalist :id="id + '-groups'">
          <option v-for="[g] in groups" :key="g" :value="g" />
        </datalist>
        <p v-if="selected?.archivedAt === null">同方向已有「{{ selected.name }}」，保存时会直接使用。</p>
      </div>
      <div v-if="draft.more" class="ef-more" :id="id + '-extra'">
        <label
          >作品链接
          <input name="url" type="url" inputmode="url" placeholder="https://" v-model="draft.url" />
        </label>
        <label
          >下次练习
          <input
            name="next"
            v-model="draft.next"
            maxlength="280"
            :placeholder="
              selected?.next ? '填写后更新这项技能的练习计划' : '下一次想在这项技能上试试什么？'
            "
          />
        </label>
        <div v-if="companions.length" class="ef-related" role="group" aria-label="关联技能">
          <p>关联技能<span>时长仅计入主练</span></p>
          <div class="ef-quick">
            <button
              v-for="s in companions"
              type="button"
              :key="s.id"
              :aria-pressed="included.includes(s.id)"
              @click="toggleRelated(s.id)"
            >
              <Check v-if="included.includes(s.id)" :size="13" />
              {{ skillLabel(s) }}{{ s.archivedAt !== null ? '（已归档）' : '' }}
            </button>
          </div>
        </div>
      </div>
      <p v-if="error" role="alert" class="ef-error">{{ error }}</p>
      <div class="ef-actions">
        <button
          class="ef-expand"
          type="button"
          :aria-expanded="draft.more"
          :aria-controls="id + '-extra'"
          @click="draft.more = !draft.more"
        >
          {{ draft.more ? '收起' : '更多' }}<ChevronDown :size="15" />
        </button>
        <button v-if="onCancel" class="ef-cancel" type="button" @click="onCancel()">取消</button>
        <button type="submit" class="ef-save" title="Ctrl / ⌘ + Enter">
          <Check :size="16" />{{ pending ? '保存中…' : initial ? '保存修改' : '保存记录' }}
        </button>
      </div>
    </fieldset>
  </form>
</template>
