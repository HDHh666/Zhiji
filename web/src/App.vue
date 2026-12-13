<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { Leaf, Database, ArrowUpRight, LogOut, Sprout } from 'lucide-vue-next'
import Account from './Account.vue'
import Tree from './Tree.vue'
import Workspace from './Workspace.vue'
import DialogBox from './DialogBox.vue'
import { example } from './garden'
import { useJournal } from './store'
const store = useJournal()
const sample = example()
const create = ref(false)
const router = useRouter()
onMounted(() => store.init())
async function demo() {
  await router.replace({ name: 'tree' })
  store.trial()
}
function leave(toSignup: boolean) {
  create.value = toSignup
  store.signout()
  router.replace({ name: 'day' })
}
</script>
<template>
  <div v-if="store.loading" class="loading"><Sprout />正在打开枝记…</div>
  <template v-else-if="!store.signedIn">
    <header class="top">
      <div class="shell bar">
        <div class="brand">
          <span><Leaf :size="23" /></span>枝记
        </div>
        <button class="btn" type="button" @click="demo" :disabled="store.busy">
          体验示例 <ArrowUpRight />
        </button>
      </div>
    </header>
    <main class="shell welcome">
      <div class="start-card">
        <Tree :data="sample" preview caption="技能树示例" />
        <Account :first="create" />
      </div>
      <footer><Database :size="14" />本机服务 · 各账号独立保存</footer>
    </main>
  </template>
  <RouterView v-else v-slot="{ Component }"><component :is="Component" :leave="leave" /></RouterView>
  <DialogBox v-if="store.expired" title="登录状态已过期" :busy="store.busy">
    <Account /><button class="link full" :disabled="store.busy" @click="leave(false)">
      <LogOut :size="15" />放弃未保存的内容并退出
    </button>
  </DialogBox>
</template>
