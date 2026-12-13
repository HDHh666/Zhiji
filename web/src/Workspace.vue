<script setup lang="ts">
import { computed, ref, shallowRef, watch, onBeforeUnmount, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  CalendarDays,
  ChartNoAxesColumn,
  Check,
  CircleCheck,
  Database,
  Download,
  Flag,
  GitFork,
  Leaf,
  LogOut,
  Pencil,
  Plus,
  Settings2,
  Undo2,
  Upload,
  X,
} from 'lucide-vue-next'
import { useJournal, reason } from './store'
import { backup, parseBackup, today, summary, type Entry, type Journal, type Skill } from './model'
import { example, type LogActions } from './garden'
import { type EntryDraft } from './draft'
import Today from './Today.vue'
import Tree from './Tree.vue'
import Start from './Start.vue'
import GroupIcon from './GroupIcon.vue'
import Status from './Status.vue'
import Review from './Review.vue'
import GoalForm from './GoalForm.vue'
import SkillEditor from './SkillEditor.vue'
import EntryForm from './EntryForm.vue'
import LogList from './LogList.vue'
import DialogBox from './DialogBox.vue'

defineProps<{ leave: (register: boolean) => void }>()
type Overlay =
  | { kind: 'skill'; item?: Skill; origin?: Entry }
  | { kind: 'entry'; initial?: Entry; id?: string | null }
  | { kind: 'goal' | 'settings' | 'archive' }
  | { kind: 'recover'; snapshot: Journal }
type Notice = { message: string; undo?: Journal; link?: string; selection?: string | null }
const pages = [
  ['day', '今天', CalendarDays],
  ['tree', '技能树', GitFork],
  ['review', '回顾', ChartNoAxesColumn],
] as const
const store = useJournal()
const { data, busy, demo, error, ready } = storeToRefs(store)
const route = useRoute(),
  router = useRouter()
const page = computed(() => route.name)
const sample = example()
const selection = ref<string | null>(data.value.lastSkillId)
const draftStore: { current: EntryDraft | null } = { current: null }
const file = ref<HTMLInputElement>()
const aside = ref<HTMLElement>()
const overlay = shallowRef<Overlay | null>(null)
const notice = shallowRef<Notice | null>(null)
const savedDay = ref<{ day: string; number: number } | null>(null)
const activeSkills = computed(() => data.value.skills.filter((s) => s.archivedAt === null))
const archived = computed(() => data.value.skills.filter((s) => s.archivedAt !== null))
const active = computed(
  () => activeSkills.value.find((s) => s.id === selection.value) || activeSkills.value[0],
)
const notes = computed(() => {
  const s = active.value
  return s ? data.value.entries.filter((e) => e.skillId === s.id || e.related.includes(s.id)) : []
})
const picked = computed(() => notes.value.find((e) => e.id === active.value?.featuredId))
const totals = computed(() => summary(notes.value.filter((e) => e.skillId === active.value?.id)))
let timeout: number
watch(notice, (v) => {
  clearTimeout(timeout)
  if (v) timeout = window.setTimeout(() => (notice.value = null), v.undo ? 12000 : 4800)
})
onBeforeUnmount(() => clearTimeout(timeout))
function show(m: Overlay | null) {
  if (busy.value) return
  overlay.value = m
  notice.value = null
  error.value = ''
}
function close() {
  show(null)
}
function practice(id?: string) {
  show({ kind: 'entry', id: id || null })
}
function upload() {
  file.value?.click()
}
async function open(id: string) {
  if (data.value.skills.find((s) => s.id === id)?.archivedAt != null) {
    show({ kind: 'archive' })
    return
  }
  selection.value = id
  notice.value = null
  if (page.value !== 'tree') await router.push('/tree')
  await nextTick()
  if (innerWidth <= 900) aside.value?.scrollIntoView({ block: 'start' })
  else window.scrollTo(0, 0)
}
async function write(
  next: Journal,
  message: string,
  opt: { undo?: boolean; replace?: boolean; link?: string } = {},
) {
  const old = data.value,
    selected = selection.value
  if (!(await store.save(next, opt.replace))) return false
  notice.value = { message, undo: opt.undo ? old : undefined, selection: selected, link: opt.link }
  return true
}
async function undo() {
  const item = notice.value
  if (item?.undo && (await write(item.undo, '已撤销'))) selection.value = item.selection || null
}
function updateSkill(s: Skill, message: string, undo = false) {
  return write({ ...data.value, skills: data.value.skills.map((q) => (q.id === s.id ? s : q)) }, message, {
    undo,
  })
}
async function saveSkill(s: Skill, ids: Set<string>) {
  const j = data.value
  const editing = j.skills.some((q) => q.id === s.id)
  const skills = editing ? j.skills.map((q) => (q.id === s.id ? s : q)) : [...j.skills, s]
  const entries = j.entries.map((e) => (ids.has(e.id) ? { ...e, skillId: s.id, updatedAt: Date.now() } : e))
  if (
    await write(
      { ...j, skills, entries },
      ids.size ? '已移动 ' + ids.size + ' 条记录' : editing ? '技能已更新' : '已添加「' + s.name + '」',
      { undo: ids.size > 0 },
    )
  ) {
    overlay.value = null
    selection.value = s.id
    await router.push('/tree')
    window.scrollTo(0, 0)
  }
}
async function saveEntry(next: Journal, e: Entry) {
  const s = next.skills.find((q) => q.id === e.skillId)
  const edited = data.value.entries.some((item) => item.id === e.id)
  const n = next.entries.filter((note) => note.skillId === s?.id).length
  const message = edited ? '记录已更新' : s ? s.name + ' · 第 ' + n + ' 条记录' : '已保存到待整理'
  if (!(await write(next, message, { link: s && s.archivedAt === null ? s.id : undefined }))) return false
  overlay.value = null
  if (page.value === 'day' && !edited) savedDay.value = { day: e.day, number: store.rev }
  if (s && s.archivedAt === null) selection.value = s.id
  return true
}
const actions: LogActions = {
  open,
  edit: (e) => show({ kind: 'entry', initial: e }),
  split: (e) => show({ kind: 'skill', origin: e }),
  remove: (e) =>
    void write({ ...data.value, entries: data.value.entries.filter((q) => q.id !== e.id) }, '记录已删除', {
      undo: true,
    }),
  feature: (s, e) =>
    void updateSkill(
      { ...s, featuredId: s.featuredId === e.id ? null : e.id },
      s.featuredId === e.id ? '已取消代表作' : '已设为代表作',
    ),
}
async function start(j: Journal) {
  if (await write(j, '已创建个人空间')) {
    selection.value = j.skills[0]?.id || null
    await router.replace(j.skills.length ? '/tree' : '/today')
  }
}
async function updateGoal(goal: string) {
  if (await write({ ...data.value, goal }, '目标已更新')) overlay.value = null
}
async function restoreSkill(s: Skill) {
  if (await updateSkill({ ...s, archivedAt: null }, '技能已恢复')) {
    overlay.value = null
    selection.value = s.id
    await router.push('/tree')
  }
}
function download() {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([backup(data.value)], { type: 'application/json' }))
  link.download =
    '枝记备份-' + today() + '-' + new Date().toTimeString().slice(0, 8).replaceAll(':', '') + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 15000)
}
async function inputFile(event: Event) {
  const input = event.target as HTMLInputElement
  const f = input.files?.[0]
  input.value = ''
  if (!f) return
  try {
    show({ kind: 'recover', snapshot: parseBackup(await f.text()) })
  } catch (ex) {
    error.value = reason(ex)
  }
}
async function previous() {
  const snapshot = await store.previous()
  if (snapshot) show({ kind: 'recover', snapshot })
}
async function recover(snapshot: Journal) {
  if (await write(snapshot, '已恢复备份', { replace: true })) {
    draftStore.current = null
    overlay.value = null
    selection.value = snapshot.lastSkillId
    await router.replace('/tree')
  }
}
const title = computed(() => {
  const v = overlay.value
  if (!v) return ''
  if (v.kind === 'entry') return v.initial ? '编辑记录' : '记一笔'
  if (v.kind === 'skill') return v.origin ? '单独练这个' : v.item ? '编辑技能' : '添加技能'
  return { goal: '当前目标', settings: '账号与备份', archive: '技能归档', recover: '确认恢复备份' }[v.kind]
})
</script>

<template>
  <input ref="file" type="file" hidden accept=".json,application/json" @change="inputFile" />
  <header class="top">
    <div class="shell bar">
      <div class="brand">
        <span><Leaf :size="23" /></span>枝记
      </div>
      <nav v-if="ready" aria-label="主要功能">
        <button
          v-for="[id, name, Icon] in pages"
          :key="id"
          :aria-current="page === id ? 'page' : undefined"
          @click="router.push({ name: id })"
        >
          <component :is="Icon" :size="18" />{{ name }}
        </button>
      </nav>
      <div class="row tools">
        <button v-if="demo" class="link" @click="leave(false)">退出示例</button>
        <template v-else>
          <span class="account-name">{{ store.auth?.username }}</span>
          <button v-if="!ready" class="link" @click="upload"><Upload :size="16" />导入备份</button>
          <button class="ib" title="账号与备份" aria-label="账号与备份" @click="show({ kind: 'settings' })">
            <Settings2 :size="20" />
          </button>
        </template>
        <button v-if="ready" class="btn solid" @click="practice(page === 'tree' ? active?.id : undefined)">
          <Plus />记一笔
        </button>
      </div>
    </div>
  </header>
  <main class="shell" :class="ready ? 'content' : 'welcome'">
    <Start v-if="!ready" :sample="sample" :busy="busy" :start="start" />
    <template v-else>
      <div v-if="demo" class="demo row between">
        <span>示例体验 · 修改仅在本次体验中保留</span
        ><button class="link" @click="leave(true)">创建我的技能树 <ArrowRight :size="15" /></button>
      </div>
      <template v-if="page === 'tree'">
        <header class="page-head">
          <div>
            <h1>我的技能树</h1>
            <button class="goal" @click="show({ kind: 'goal' })">
              <Flag :size="16" />{{ data.goal || '设置一个想完成的目标' }}<Pencil :size="14" />
            </button>
          </div>
          <div class="row">
            <button class="btn" @click="show({ kind: 'archive' })">
              <Archive />归档{{ archived.length ? ' · ' + archived.length : '' }}
            </button>
            <button class="btn solid" @click="show({ kind: 'skill' })"><Plus />添加技能</button>
          </div>
        </header>
        <div v-if="active" class="columns tree-layout">
          <Tree :data="data" :active="active.id" :choose="open" />
          <aside class="card side" ref="aside">
            <div class="row between">
              <span class="row group-name"><GroupIcon :name="active.group" />{{ active.group }}</span>
              <div class="row tight">
                <button
                  class="ib"
                  title="编辑技能"
                  aria-label="编辑技能"
                  @click="show({ kind: 'skill', item: active })"
                >
                  <Pencil :size="16" />
                </button>
                <button
                  class="ib"
                  title="归档技能"
                  aria-label="归档技能"
                  @click="updateSkill({ ...active, archivedAt: Date.now() }, '已移至归档', true)"
                >
                  <Archive :size="16" />
                </button>
              </div>
            </div>
            <div class="row between wrap">
              <h2>{{ active.name }}</h2>
              <Status :data="data" :id="active.id" />
            </div>
            <div class="metrics">
              <div>
                <b>{{ totals.count }}</b> 条
                <p>主练记录</p>
              </div>
              <div>
                <b v-if="totals.unknown && totals.unknown === totals.count">未计时</b
                ><template v-else
                  ><b>{{ totals.minutes }}</b> 分钟</template
                >
                <p>累计时长{{ totals.unknown ? ' · ' + totals.unknown + ' 条未计时' : '' }}</p>
              </div>
            </div>
            <div v-if="active.next" class="inset">
              <strong>下次练习</strong>
              <p>{{ active.next }}</p>
            </div>
            <button class="btn solid full" @click="practice(active.id)">
              <Plus />{{ active.next ? '继续练' : '记录这项技能' }}
            </button>
            <button
              class="link full"
              @click="
                updateSkill(
                  { ...active, masteredAt: active.masteredAt === null ? Date.now() : null },
                  active.masteredAt === null ? '已确认能独立做' : '已撤回自评',
                )
              "
            >
              <template v-if="active.masteredAt === null"><CircleCheck :size="17" />标为能独立做</template
              ><template v-else><Undo2 :size="15" />撤回独立自评</template>
            </button>
            <div v-if="picked" class="inset gold">
              <strong>代表作</strong>
              <p>{{ picked.body }}</p>
            </div>
            <h3 class="divider">练习记录</h3>
            <LogList
              v-if="notes.length"
              :key="active.id"
              :data="data"
              :entries="notes"
              :actions="actions"
              :scope="active.id"
            />
            <div v-else class="empty"><Leaf />为「{{ active.name }}」记下第一次练习吧。</div>
          </aside>
        </div>
        <div v-else class="card">
          <div class="empty">
            <Leaf />
            <h2>从一个想学的技能开始</h2>
            <p>可以直接添加技能，也可以从「今天」的记录里建立新分支。</p>
            <button class="btn solid" @click="show({ kind: 'skill' })"><Plus />添加技能</button>
          </div>
        </div>
      </template>
      <Today
        v-else-if="page === 'day'"
        :data="data"
        :busy="busy"
        :actions="actions"
        :draft-store="draftStore"
        :practice="practice"
        :save-entry="saveEntry"
        :saved-day="savedDay"
      >
        <button class="goal" @click="show({ kind: 'goal' })">
          <Flag :size="16" />{{ data.goal || '设置一个想完成的目标' }}<Pencil :size="14" />
        </button>
      </Today>
      <Review
        v-else
        :data="data"
        :busy="busy"
        :on-open="open"
        :on-edit="actions.edit"
        :on-practice="practice"
        :on-update="updateSkill"
      />
    </template>
    <footer>
      <Database :size="13" />{{ demo ? '示例数据仅供体验' : '学习数据保存在当前账号'
      }}<button v-if="ready && !demo" class="link" @click="show({ kind: 'settings' })">备份与恢复</button>
    </footer>
  </main>
  <DialogBox v-if="overlay" :key="overlay.kind" :title="title" :close="close" :busy="busy">
    <EntryForm
      v-if="overlay.kind === 'entry'"
      compact
      :data="data"
      :busy="busy"
      :on-save="saveEntry"
      :initial="overlay.initial"
      :default-skill="overlay.id"
      :on-cancel="close"
    />
    <SkillEditor
      v-else-if="overlay.kind === 'skill'"
      :data="data"
      :item="overlay.item"
      :origin="overlay.origin"
      :busy="busy"
      :submit="saveSkill"
    />
    <GoalForm v-else-if="overlay.kind === 'goal'" :value="data.goal" :busy="busy" :save="updateGoal" />
    <div v-else-if="overlay.kind === 'archive'" class="stack">
      <p class="muted">归档后，技能会从树上收起。已有记录和回顾仍会保留。</p>
      <div v-for="s in archived" :key="s.id" class="row between">
        <span>{{ s.group }} · {{ s.name }}</span
        ><button class="btn" :disabled="busy" @click="restoreSkill(s)"><ArchiveRestore />恢复</button>
      </div>
      <div v-if="!archived.length" class="empty"><Leaf />暂无归档技能</div>
    </div>
    <div v-else-if="overlay.kind === 'settings'" class="stack">
      <div class="inset">
        <strong class="row"><Database :size="17" />{{ store.auth?.username }}</strong>
        <p>本机数据库已保存 {{ data.skills.length }} 项技能，{{ data.entries.length }} 条学习记录。</p>
      </div>
      <button v-if="ready" class="btn solid" @click="download"><Download />导出 JSON 备份</button>
      <button class="btn" @click="upload"><Upload />导入备份</button>
      <button v-if="store.hasPrevious" class="link" :disabled="busy" @click="previous">
        <Undo2 :size="16" />恢复到上次导入前
      </button>
      <p class="hint">支持导入枝记离线版的 JSON 文件。备份包含学习正文和作品链接，请妥善保管。</p>
      <button class="link signout" :disabled="busy" @click="leave(false)">
        <LogOut :size="16" />退出登录
      </button>
    </div>
    <div v-else-if="overlay.kind === 'recover'" class="stack">
      <div class="inset">
        备份中有 {{ overlay.snapshot.skills.length }} 项技能和
        {{ overlay.snapshot.entries.length }} 条学习记录。
      </div>
      <p v-if="ready">
        将替换当前的 {{ data.skills.length }} 项技能和
        {{ data.entries.length }} 条记录。替换前会保存原数据，可在「账号与备份」中恢复。
      </p>
      <p v-else>将从这份备份创建你的个人空间。</p>
      <div class="row right">
        <button class="btn" @click="close">取消</button
        ><button class="btn solid" :disabled="busy" @click="recover(overlay.snapshot)">
          {{ ready ? '备份并替换' : '恢复备份' }}
        </button>
      </div>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </DialogBox>
  <div v-if="!overlay && error" class="toast warning" role="alert">
    {{ error }}<button aria-label="关闭提示" @click="error = ''"><X :size="16" /></button>
  </div>
  <div v-else-if="!overlay && notice" class="toast" role="status">
    <Check :size="17" /><span>{{ notice.message }}</span>
    <button v-if="notice.undo" :disabled="busy" @click="undo">撤销</button>
    <button v-if="notice.link" @click="open(notice.link)">查看技能</button>
    <button aria-label="关闭提示" @click="notice = null"><X :size="15" /></button>
  </div>
</template>
