import { defineStore } from 'pinia'
import { ref, shallowRef, computed } from 'vue'
import { blank, normalize, type Journal } from './model'
import { example } from './garden'

type Session = { username: string; token: string }
type Snapshot = { rev: number; data: Journal | null; hasPrevious: boolean }
const cacheKey = 'zhiji-session-v1'
class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

async function api<T>(url: string, method: string, token?: string, payload?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (token) headers.Authorization = 'Bearer ' + token
  if (payload !== undefined) headers['Content-Type'] = 'application/json'
  let response: Response
  try {
    response = await fetch('/api/' + url, {
      method,
      headers,
      body: payload === undefined ? undefined : JSON.stringify(payload),
      cache: 'no-store',
      signal: AbortSignal.timeout(30000),
    })
  } catch {
    throw Error('无法连接枝记服务。请确认服务已启动，再重试。')
  }
  const result = await response.json().catch(() => null)
  if (!response.ok)
    throw new ApiError(response.status, result?.message || '服务器暂时无法处理，请稍后重试。')
  if (!result) throw Error('服务响应异常，请重试。')
  return result
}
export function reason(cause: unknown) {
  return cause instanceof Error && /[\u4e00-\u9fff]/.test(cause.message)
    ? cause.message
    : '未能完成操作，请稍后重试。'
}
export const useJournal = defineStore('journal', () => {
  const auth = shallowRef<Session | null>(null)
  const data = shallowRef<Journal>(blank())
  const rev = ref(0),
    hasPrevious = ref(false),
    demo = ref(false),
    busy = ref(false),
    loading = ref(true)
  const error = ref(''),
    expired = ref(false)
  const signedIn = computed(() => !!auth.value || demo.value)
  const ready = computed(() => rev.value > 0 || demo.value)
  function apply(snapshot: Snapshot) {
    data.value = snapshot.data || blank()
    rev.value = snapshot.rev
    hasPrevious.value = snapshot.hasPrevious
  }
  function remember(s: Session) {
    auth.value = s
    try {
      sessionStorage.setItem(cacheKey, JSON.stringify(s))
    } catch {}
  }
  function signout() {
    try {
      sessionStorage.removeItem(cacheKey)
    } catch {}
    auth.value = null
    demo.value = false
    error.value = ''
    expired.value = false
    apply({ rev: 0, data: null, hasPrevious: false })
  }
  function trial() {
    if (auth.value || busy.value) return
    demo.value = true
    data.value = example()
    error.value = ''
  }
  async function init() {
    try {
      const raw = sessionStorage.getItem(cacheKey)
      if (!raw) return
      const s = JSON.parse(raw) as Session
      const snapshot = await api<Snapshot>('journal', 'GET', s.token)
      apply(snapshot)
      remember(s)
    } catch (ex) {
      signout()
      error.value = reason(ex)
    } finally {
      loading.value = false
    }
  }
  async function login(username: string, password: string, register = false) {
    if (busy.value) return false
    busy.value = true
    error.value = ''
    try {
      const s = await api<Session>(register ? 'auth/register' : 'auth/login', 'POST', undefined, {
        username: username.trim(),
        password,
      })
      if (expired.value) {
        if (s.username !== auth.value?.username) throw Error('请登录原来的账号。')
      } else apply(await api<Snapshot>('journal', 'GET', s.token))
      remember(s)
      expired.value = false
      return true
    } catch (ex) {
      error.value = reason(ex)
      return false
    } finally {
      busy.value = false
    }
  }
  function failure(ex: unknown) {
    if (ex instanceof ApiError && ex.status === 401) expired.value = true
    error.value = reason(ex)
  }
  async function save(next: Journal, keepPrevious = false) {
    if (busy.value || !signedIn.value) return false
    busy.value = true
    error.value = ''
    try {
      const draft = normalize(next)
      if (demo.value) data.value = draft
      else
        apply(
          await api<Snapshot>('journal', 'PUT', auth.value!.token, {
            rev: rev.value,
            data: draft,
            keepPrevious,
          }),
        )
      return true
    } catch (ex) {
      failure(ex)
      return false
    } finally {
      busy.value = false
    }
  }
  async function previous() {
    if (busy.value || !auth.value) return null
    busy.value = true
    error.value = ''
    try {
      return (await api<{ data: Journal | null }>('journal/previous', 'GET', auth.value.token)).data
    } catch (ex) {
      failure(ex)
      return null
    } finally {
      busy.value = false
    }
  }
  return {
    auth,
    data,
    rev,
    hasPrevious,
    busy,
    loading,
    expired,
    error,
    ready,
    signedIn,
    demo,
    init,
    signout,
    trial,
    login,
    save,
    previous,
  }
})
