<script setup lang="ts">
import {
  Camera,
  Clapperboard,
  CodeXml,
  FolderOpen,
  GraduationCap,
  Languages,
  Music,
  Palette,
  Dumbbell,
  Box,
  PenTool,
} from 'lucide-vue-next'

defineProps<{ name: string }>()

const icons: Record<string, typeof Camera> = {
  摄影: Camera,
  影像创作: Camera,
  视频剪辑: Clapperboard,
  语言: Languages,
  软件开发: CodeXml,
  计算机: CodeXml,
  工程设计: Box,
  艺术设计: Palette,
  音乐: Music,
  运动: Dumbbell,
  写作: PenTool,
  文字表达: PenTool,
  其他: FolderOpen,
}
</script>

<template>
  <component :is="Object.hasOwn(icons, name) ? icons[name] : GraduationCap" :size="18" />
</template>
