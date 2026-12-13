<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { Check } from 'lucide-vue-next'
import { latest, type Journal, type Skill, type Entry } from './model'
import { newSkill } from './garden'

const props = defineProps<{
  data: Journal
  item?: Skill
  origin?: Entry
  busy: boolean
  submit: (skill: Skill, move: Set<string>) => void
}>()

const base =
  props.item ?? newSkill('', props.data.skills.find((s) => s.id === props.origin?.skillId)?.group ?? '')
const name = ref(base.name)
const group = ref(base.group === '其他' ? '' : base.group)
const next = ref(base.next)
const independent = ref(base.masteredAt !== null)
const groupList = 'skill-group-' + useId()
const move = ref(new Set<string>(props.origin ? [props.origin.id] : []))
const existing = computed(() => [...new Set(props.data.skills.map((s) => s.group))])
const candidates = computed(() =>
  latest(props.data.entries.filter((e) => e.skillId === props.origin?.skillId)),
)

function apply() {
  if (props.busy || !name.value.trim()) return
  props.submit(
    {
      ...base,
      name: name.value.trim(),
      group: group.value.trim() || '其他',
      next: next.value.trim(),
      masteredAt: independent.value ? (base.masteredAt ?? Date.now()) : null,
    },
    new Set(move.value),
  )
}
</script>

<template>
  <form class="stack" @submit.prevent="apply">
    <div class="two">
      <label class="field">
        技能名称
        <input v-model="name" autofocus required maxlength="80" placeholder="例如，英语口语" />
      </label>
      <label class="field">
        所属方向
        <input v-model="group" :list="groupList" maxlength="45" placeholder="默认归入其他" />
      </label>
    </div>
    <datalist :id="groupList">
      <option v-for="g in existing" :key="g" :value="g" />
    </datalist>
    <div v-if="existing.length" class="row wrap">
      <button
        v-for="g in existing"
        :key="g"
        type="button"
        class="tag"
        :aria-pressed="group === g"
        @click="group = g"
      >
        {{ g }}
      </button>
    </div>
    <label class="check">
      <input type="checkbox" v-model="independent" />
      我已经能独立完成这项技能
    </label>
    <label class="field">
      下次练习
      <input v-model="next" placeholder="准备试试什么？（选填）" maxlength="280" />
    </label>
    <div v-if="origin">
      <h3>移入新技能的记录 · {{ move.size }} 条</h3>
      <div class="pick-list">
        <label class="check" v-for="entry in candidates" :key="entry.id">
          <input type="checkbox" :value="entry.id" v-model="move" :disabled="origin.id === entry.id" />
          <span
            ><small>{{ entry.day }}</small> {{ entry.body }}</span
          >
        </label>
      </div>
    </div>
    <button type="submit" class="btn solid" :disabled="busy || !name.trim()">
      <Check />
      {{ origin ? '创建并移动 ' + move.size + ' 条记录' : item ? '保存修改' : '添加技能' }}
    </button>
  </form>
</template>
