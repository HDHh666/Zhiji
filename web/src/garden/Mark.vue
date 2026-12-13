<script setup lang="ts">
import { Check } from 'lucide-vue-next'
import type { labels } from '../garden'

defineProps<{ kind: keyof typeof labels }>()
</script>

<template>
  <span class="mark" :class="kind" aria-hidden="true">
    <Check v-if="kind === 'mastered'" :size="12" :stroke-width="3" />
  </span>
</template>
