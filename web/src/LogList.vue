<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowUpRight, Clock3, ExternalLink, GitBranch, Pencil, Plus, Star, Trash2 } from 'lucide-vue-next'
import { latest, today, type Journal, type Entry } from './model'
import { dateLabel, type LogActions } from './garden'

const props = defineProps<{
  entries: Entry[]
  data: Journal
  actions: LogActions
  scope?: string
}>()
const limit = ref(10)
const rows = computed(() => {
  const skills = new Map(props.data.skills.map((s) => [s.id, s]))
  return latest(props.entries)
    .slice(0, limit.value)
    .map((entry) => {
      const skill = entry.skillId ? skills.get(entry.skillId) : undefined
      const related = entry.related.map((id) => skills.get(id)).filter((s) => s !== undefined)
      const featured = skill?.featuredId === entry.id
      return { entry, skill, related, featured }
    })
})
</script>

<template>
  <div class="log-list">
    <article v-for="{ entry, skill, featured, related } in rows" class="entry" :key="entry.id">
      <div class="row between wrap">
        <button v-if="skill" class="link log-name" @click="actions.open(skill.id)">
          {{ skill.name }}{{ skill.archivedAt !== null ? '（已归档）' : ''
          }}{{ scope && entry.skillId !== scope ? ' · 相关' : '' }}
          <ArrowUpRight :size="14" />
        </button>
        <button v-else class="link log-name" @click="actions.edit(entry)">
          待整理 · 选择技能 <Plus :size="14" />
        </button>
        <small class="row date-min">
          {{ entry.day === today() ? '今天' : dateLabel(entry.day) }}
          <Clock3 :size="13" />
          {{ entry.minutes === null ? '未计时' : entry.minutes + ' 分钟' }}
        </small>
      </div>
      <p class="body">{{ entry.body }}</p>
      <div v-if="entry.url || related.length" class="row wrap associations">
        <a v-if="entry.url" class="link" :href="entry.url" target="_blank" rel="noopener noreferrer">
          查看作品 <ExternalLink :size="14" />
        </a>
        <button v-for="item in related" :key="item.id" class="tag" @click="actions.open(item.id)">
          相关 · {{ item.name }}
        </button>
      </div>
      <div class="row wrap log-actions">
        <button class="link" @click="actions.split(entry)"><GitBranch />单独练这个</button>
        <button
          v-if="skill && (!scope || scope === skill.id)"
          class="link"
          :class="{ featured }"
          @click="actions.feature(skill, entry)"
          :aria-pressed="featured"
          :title="featured ? '取消代表作' : '设为代表作'"
        >
          <Star :fill="featured ? 'currentColor' : 'none'" />{{ featured ? '代表作' : '设为代表作' }}
        </button>
        <button class="ib" aria-label="编辑记录" title="编辑记录" @click="actions.edit(entry)">
          <Pencil />
        </button>
        <button class="ib danger" aria-label="删除记录" title="删除记录" @click="actions.remove(entry)">
          <Trash2 />
        </button>
      </div>
    </article>
    <button v-if="entries.length > limit" class="link" @click="limit += 20">显示更多记录</button>
  </div>
</template>
