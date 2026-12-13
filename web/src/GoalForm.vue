<script setup lang="ts">
import { ref } from 'vue'

const props = defineProps<{ value: string; busy: boolean; save: (goal: string) => void }>()
const goal = ref(props.value)
</script>

<template>
  <form class="stack" @submit.prevent="!busy && save(goal.trim())">
    <label class="field">
      想把所学的东西用在哪里？
      <input autofocus v-model="goal" maxlength="140" placeholder="例如，做一个独立开发的应用" />
    </label>
    <button class="btn solid" :disabled="busy">保存目标</button>
  </form>
</template>
