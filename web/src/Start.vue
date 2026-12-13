<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowRight, ChevronsRight, CircleCheck, Flag, Sprout } from 'lucide-vue-next'
import { blank, type Journal } from './model'
import { guess, newSkill } from './garden'
import Tree from './Tree.vue'

const props = defineProps<{
  sample: Journal
  start: (j: Journal) => void
  busy: boolean
  hideSkip?: boolean
}>()

const skills = ref('')
const wish = ref('')
const goal = ref('')
const message = ref('')
const preview = computed(() => {
  const journal = blank()
  const names = new Set<string>()
  let duplicate = ''
  for (const [index, text] of [skills.value, wish.value].entries()) {
    for (const input of text.split(/[、，,；;\n]+/)) {
      const name = input.trim()
      if (!name) continue
      const key = name.normalize('NFKC').toLowerCase()
      if (names.has(key)) {
        duplicate = name
        continue
      }
      names.add(key)
      journal.skills.push({
        id: 'preview-' + index + '-' + key,
        name,
        group: guess(name),
        masteredAt: index === 0 ? 0 : null,
        next: '',
        archivedAt: null,
        featuredId: null,
      })
    }
  }
  return { journal, duplicate }
})

function create() {
  if (props.busy) return
  const { journal, duplicate } = preview.value
  if (!journal.skills.length) {
    message.value = '填写一项特长或想学的技能，就能生成你的技能树。'
    return
  }
  if (duplicate) {
    message.value = '「' + duplicate + '」填了两次，保留一处即可。'
    return
  }
  if (journal.skills.some((s) => s.name.length > 80)) {
    message.value = '每项技能最多 80 个字符，多项可以用逗号分隔。'
    return
  }
  props.start({
    ...journal,
    goal: goal.value.trim(),
    skills: journal.skills.map((s) => newSkill(s.name, s.group, s.masteredAt !== null)),
  })
}
</script>

<template>
  <div class="start-wrap">
    <div class="start-card">
      <Tree
        preview
        :data="preview.journal.skills.length ? preview.journal : sample"
        :caption="preview.journal.skills.length ? '实时预览' : '技能树示例'"
      />
      <form class="intro" @submit.prevent="create" @input="message = ''">
        <div>
          <h1>创建你的技能树</h1>
          <p class="muted">从一项特长或兴趣开始，之后可以随时调整。</p>
        </div>
        <label class="field">
          <span><CircleCheck />你擅长什么？</span>
          <input v-model="skills" placeholder="例如，摄影、写作" maxlength="200" />
        </label>
        <label class="field">
          <span><Sprout />你想学什么？</span>
          <input v-model="wish" placeholder="例如，视频剪辑、英语口语" maxlength="200" />
        </label>
        <label class="field">
          <span><Flag />近期想完成的目标 <small>选填</small></span>
          <input v-model="goal" placeholder="例如，剪一支 60 秒旅行短片" maxlength="140" />
        </label>
        <p :class="message ? 'error' : 'hint'" aria-live="polite">
          {{ message || '多项技能用逗号或顿号分隔' }}
        </p>
        <div class="stack tight">
          <button class="btn solid big" :disabled="busy">生成技能树 <ArrowRight /></button>
          <button
            v-if="!hideSkip"
            type="button"
            class="link muted"
            :disabled="busy"
            @click="start({ ...blank(), goal: goal.trim() })"
          >
            跳过，先记一笔 <ChevronsRight :size="16" />
          </button>
        </div>
      </form>
    </div>
  </div>
</template>
