<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElInput } from 'element-plus'
import { UserRound, LockKeyhole, ArrowRight, ShieldCheck } from 'lucide-vue-next'
import { useRouter } from 'vue-router'
import { useJournal } from './store'
const props = defineProps<{ first?: boolean }>()
const store = useJournal()
const router = useRouter()
const register = ref(!!props.first)
const username = ref(store.auth?.username || '')
const password = ref('')
const repeat = ref('')
const title = computed(() => (store.expired ? '重新登录' : register.value ? '创建账号' : '登录枝记'))
watch(register, () => {
  store.error = ''
  password.value = ''
  repeat.value = ''
})
async function submit() {
  if (register.value && password.value !== repeat.value) {
    store.error = '两次输入的密码不一致。'
    return
  }
  const resuming = store.expired
  if (await store.login(username.value, password.value, register.value)) {
    if (!resuming) await router.replace({ name: 'day' })
  }
}
</script>
<template>
  <form
    :class="store.expired ? 'stack auth' : 'intro auth'"
    @submit.prevent="submit"
    @input="store.error = ''"
  >
    <div v-if="!store.expired">
      <h1>{{ register ? '创建你的账号' : '欢迎来到枝记' }}</h1>
      <p class="muted">
        {{ register ? '有了自己的空间，就能从第一项技能开始。' : '记下每天的练习，看见自己学会了什么。' }}
      </p>
    </div>
    <p v-else>请重新登录当前账号，未提交的输入会保留。</p>
    <div class="stack">
      <label class="account-field"
        >用户名
        <ElInput
          v-model="username"
          :disabled="store.expired"
          autocomplete="username"
          name="username"
          required
          maxlength="32"
          :placeholder="register ? '2 到 32 位中文、字母、数字、_ 或 -' : '请输入用户名'"
        >
          <template #prefix><UserRound :size="17" /></template>
        </ElInput>
      </label>
      <label class="account-field"
        >密码
        <ElInput
          v-model="password"
          type="password"
          show-password
          name="password"
          :autocomplete="register ? 'new-password' : 'current-password'"
          required
          maxlength="64"
          :placeholder="register ? '至少 8 个字符' : '请输入密码'"
        >
          <template #prefix><LockKeyhole :size="17" /></template>
        </ElInput>
      </label>
      <label v-if="register" class="account-field"
        >确认密码
        <ElInput
          v-model="repeat"
          type="password"
          show-password
          name="repeat"
          autocomplete="new-password"
          required
          maxlength="64"
          placeholder="再次输入密码"
        >
          <template #prefix><ShieldCheck :size="17" /></template>
        </ElInput>
      </label>
    </div>
    <p v-if="store.error" class="error" role="alert">{{ store.error }}</p>
    <div class="stack tight">
      <button type="submit" class="btn solid big" :disabled="store.busy">
        {{ store.busy ? '请稍候…' : title }}<ArrowRight />
      </button>
      <p v-if="!store.expired" class="switch">
        {{ register ? '已有账号？' : '还没有账号？'
        }}<button class="link" :disabled="store.busy" type="button" @click="register = !register">
          {{ register ? '返回登录' : '注册账号' }}
        </button>
      </p>
    </div>
  </form>
</template>
