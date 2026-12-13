<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from 'vue'
import { X } from 'lucide-vue-next'
defineProps<{ title: string; busy: boolean; close?: () => void }>()
const el = ref<HTMLDialogElement>()
onMounted(() => el.value?.showModal())
onBeforeUnmount(() => el.value?.close())
</script>
<template>
  <dialog class="dialog" ref="el" :aria-label="title" @cancel.prevent="!busy && close?.()">
    <div class="row between dialog-h">
      <h2>{{ title }}</h2>
      <button v-if="close" class="ib" aria-label="关闭" :disabled="busy" @click="close"><X /></button>
    </div>
    <slot />
  </dialog>
</template>
