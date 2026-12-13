<script setup lang="ts">
import { computed } from 'vue'
import { level, type Journal } from './model'
import { labels } from './garden'
import Mark from './garden/Mark.vue'

const props = defineProps<{ data: Journal; id: string }>()
const kind = computed(() => level(props.data, props.id))
</script>

<template>
  <span class="status"><Mark :kind="kind" /> {{ labels[kind] }}</span>
</template>
