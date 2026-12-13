<script setup lang="ts">
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import { ChevronDown, Sprout } from 'lucide-vue-next'
import type { Journal } from './model'
import { labels } from './garden'
import GroupIcon from './GroupIcon.vue'
import Mark from './garden/Mark.vue'
import Valley from './garden/Valley.vue'

const props = defineProps<{
  data: Journal
  active?: string | null
  choose?: (id: string) => void
  preview?: boolean
  caption?: string
}>()

const kinds = ['want', 'learning', 'mastered'] as const
type Node = { id: string; name: string; count: number; kind: keyof typeof labels }
const closed = reactive(new Set<string>())
const groups = computed(() => {
  const counts = new Map<string, number>()
  for (const entry of props.data.entries) {
    const id = entry.skillId
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  const map = new Map<string, Node[]>()
  for (const skill of props.data.skills) {
    if (skill.archivedAt !== null) continue
    const count = counts.get(skill.id) ?? 0
    const children = map.get(skill.group) ?? []
    children.push({
      id: skill.id,
      name: skill.name,
      count,
      kind: skill.masteredAt !== null ? 'mastered' : count ? 'learning' : 'want',
    })
    map.set(skill.group, children)
  }
  return Array.from(map, ([name, children]) => ({
    name,
    children,
    folded: !props.preview && closed.has(name),
    active: children.some((s) => s.id === props.active),
  }))
})

function toggle(name: string) {
  if (props.preview) return
  if (!closed.delete(name)) closed.add(name)
}

// Reveal the target branch when the selection comes from a different page.
watch(
  () => props.active,
  (id) => {
    const skill = props.data.skills.find((s) => s.id === id)
    if (skill) closed.delete(skill.group)
  },
)

type Segment = { path: string; lit: boolean }
const root = ref<HTMLDivElement | null>(null)
const segments = shallowRef<Segment[]>([])

function redraw() {
  const el = root.value
  const me = el?.querySelector('.me')
  if (!el || !me) return
  const bounds = el.getBoundingClientRect()
  const center = me.getBoundingClientRect()
  if (!bounds.width || !center.width) {
    segments.value = []
    return
  }
  const result: Segment[] = []
  function connect(from: DOMRect, to: DOMRect, lit: boolean) {
    const x = from.right - bounds.left - 1
    const y = from.top + from.height / 2 - bounds.top
    const u = to.left - bounds.left + 1
    const v = to.top + to.height / 2 - bounds.top
    const bend = (x + u) / 2
    result.push({ path: `M ${x} ${y} C ${bend} ${y}, ${bend} ${v}, ${u} ${v}`, lit })
  }
  el.querySelectorAll('.twig').forEach((row) => {
    const mid = row.querySelector('.direction')!.getBoundingClientRect()
    connect(center, mid, row.hasAttribute('data-current'))
    row.querySelectorAll('.skill-node').forEach((leaf) => {
      connect(mid, leaf.getBoundingClientRect(), leaf.classList.contains('chosen'))
    })
  })
  segments.value = result
}

// Measure real rendered labels so the paths follow wrapping and font changes.
watch(
  [root, groups],
  ([el], _, cleanup) => {
    if (!el) return
    const resize = new ResizeObserver(redraw)
    resize.observe(el)
    el.querySelectorAll('.me,.direction,.skill-node,.twig').forEach((node) => resize.observe(node))
    cleanup(() => resize.disconnect())
    redraw()
  },
  { flush: 'post' },
)
</script>

<template>
  <section class="garden" :class="{ preview }" aria-label="技能树">
    <Valley />
    <div class="garden-key">
      <strong v-if="caption">{{ caption }}</strong>
      <span v-for="kind in kinds" :key="kind"><Mark :kind="kind" />{{ labels[kind] }}</span>
    </div>
    <div class="branches" ref="root">
      <svg class="lines" aria-hidden="true">
        <path
          v-for="(segment, i) in segments"
          :key="i"
          :d="segment.path"
          :class="{ traced: segment.lit }"
        />
      </svg>
      <div class="me"><Sprout :size="24" />我</div>
      <div class="twigs">
        <div class="twig" v-for="g in groups" :key="g.name" :data-current="g.active ? '' : undefined">
          <component
            :is="preview ? 'div' : 'button'"
            class="direction"
            :type="preview ? undefined : 'button'"
            :aria-expanded="preview ? undefined : !g.folded"
            @click="toggle(g.name)"
          >
            <GroupIcon :name="g.name" />
            <span>{{ g.name }}</span>
            <ChevronDown v-if="!preview" :size="14" :class="{ turn: g.folded }" />
            <template v-if="g.folded">{{ g.children.length }}</template>
          </component>
          <div class="leaves" v-if="!g.folded">
            <component
              :is="preview ? 'div' : 'button'"
              v-for="skill in g.children"
              :key="skill.id"
              :type="preview ? undefined : 'button'"
              class="skill-node"
              :class="{ chosen: active === skill.id }"
              :aria-label="skill.name + '，' + labels[skill.kind]"
              :aria-pressed="preview ? undefined : active === skill.id"
              @click="!preview && choose?.(skill.id)"
            >
              <Mark :kind="skill.kind" />
              <span>{{ skill.name }}</span>
              <small v-if="skill.count">{{ skill.count }} 条</small>
            </component>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
