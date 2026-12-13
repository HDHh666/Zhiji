export type Skill = {
  id: string
  name: string
  group: string
  masteredAt: number | null
  featuredId: string | null
  next: string
  archivedAt: number | null
}

export type Entry = {
  id: string
  body: string
  day: string
  createdAt: number
  updatedAt: number
  skillId: string | null
  related: string[]
  minutes: number | null
  url: string
}

export type Journal = {
  goal: string
  skills: Skill[]
  entries: Entry[]
  lastSkillId: string | null
}

export function blank(): Journal {
  return { goal: '', skills: [], entries: [], lastSkillId: null }
}

export function uid(): string {
  // randomUUID is unavailable on some browsers when opened over a local network.
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
}

export function today(): string {
  const date = new Date()
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((n, i) => n.toString().padStart(i ? 2 : 4, '0'))
    .join('-')
}

// A study date is a civil day. After choosing it in local time, perform calendar
// arithmetic at UTC midnight so daylight-saving transitions cannot skip a day.
function calendar(day: string): Date {
  const date = new Date(day + 'T00:00:00Z')
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    day.startsWith('0000') ||
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== day
  ) {
    throw new Error('学习日期无效，请检查年月日。')
  }
  return date
}

export function shiftDay(day: string, offset: number): string {
  const date = calendar(day)
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

export function monday(day: string): string {
  return shiftDay(day, -((calendar(day).getUTCDay() + 6) % 7))
}

export function level(j: Journal, id: string): 'want' | 'learning' | 'mastered' {
  if (j.skills.find((s) => s.id === id)?.masteredAt != null) return 'mastered'
  return j.entries.some((e) => e.skillId === id) ? 'learning' : 'want'
}

export function latest(entries: Entry[]): Entry[] {
  return [...entries].sort((a, b) => b.day.localeCompare(a.day) || b.createdAt - a.createdAt)
}

export function summary(entries: Entry[]) {
  const seen = new Set<string>()
  let minutes = 0,
    unknown = 0
  for (const e of entries) {
    if (seen.has(e.id)) continue
    seen.add(e.id)
    if (e.minutes === null) unknown++
    else minutes += e.minutes
  }
  return { count: seen.size, minutes, unknown }
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('数据结构无效。')
  return value as Record<string, unknown>
}

function text(value: unknown, field: string): string {
  if (typeof value !== 'string') throw new Error(field + '格式无效。')
  return value.trim()
}

function id(value: unknown): string {
  if (typeof value !== 'string' || !value || value.trim() !== value) throw new Error('数据编号无效。')
  return value
}

function timestamp(value: unknown): number {
  if (
    typeof value !== 'number' ||
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > 8_640_000_000_000_000
  )
    throw new Error('时间戳无效。')
  return value
}

function link(value: unknown): string {
  const url = text(value, '作品链接')
  if (!url) return ''
  try {
    if (/^https?:\/\//i.test(url) && !/[\s\\]/.test(url) && new URL(url).hostname) return url
  } catch {
    /* Show the same validation message for malformed URLs. */
  }
  throw new Error('请填写完整的 http:// 或 https:// 作品链接。')
}

// Normal edits can invalidate a featured entry or a recent selection. In an
// imported backup, such inconsistencies should stop the replacement entirely.
function readJournal(input: unknown, strict: boolean): Journal {
  const raw = record(input)
  const goal = text(raw.goal, '目标')
  if (!Array.isArray(raw.skills) || !Array.isArray(raw.entries)) throw new Error('缺少技能或学习记录列表。')
  const bySkill = new Map<string, Skill>()
  const names = new Map<string, Skill>()
  for (const value of raw.skills) {
    const s = record(value)
    const skill: Skill = {
      id: id(s.id),
      name: text(s.name, '技能名'),
      group: text(s.group, '方向') || '其他',
      masteredAt: s.masteredAt === null ? null : timestamp(s.masteredAt),
      archivedAt: s.archivedAt === null ? null : timestamp(s.archivedAt),
      featuredId: s.featuredId === null ? null : id(s.featuredId),
      next: text(s.next, '下次练习'),
    }
    if (!skill.name) throw new Error('请填写技能名称。')
    if (bySkill.has(skill.id)) throw new Error('技能编号重复。')
    const key = JSON.stringify([skill.group, skill.name]).normalize('NFKC').toLowerCase()
    const same = names.get(key)
    if (same) {
      if (same.archivedAt !== null || skill.archivedAt !== null) {
        throw new Error('这个方向里有同名的已归档技能，可以先恢复它。')
      }
      throw new Error('这个方向已有同名技能，请选择已有技能或换个名称。')
    }
    bySkill.set(skill.id, skill)
    names.set(key, skill)
  }

  const now = today()
  const byEntry = new Map<string, Entry>()
  for (const value of raw.entries) {
    const e = record(value)
    const body = text(e.body, '学习内容')
    if (!body) throw new Error('请先写下这次学了什么。')
    const day = text(e.day, '学习日期')
    calendar(day)
    if (day > now) throw new Error('学习日期不能晚于今天。')
    const minutes = e.minutes
    if (
      minutes !== null &&
      (typeof minutes !== 'number' || !Number.isInteger(minutes) || minutes < 1 || minutes > 1440)
    )
      throw new Error('学习时长请填写 1 至 1440 的整数分钟，或留空。')
    const skillId = e.skillId === null ? null : id(e.skillId)
    if (skillId !== null && !bySkill.has(skillId)) throw new Error('学习记录的主练技能不存在。')
    if (!Array.isArray(e.related)) throw new Error('关联技能列表无效。')
    const related = new Set<string>()
    for (const item of e.related) {
      const ref = id(item)
      if (ref === skillId || related.has(ref) || !bySkill.has(ref)) {
        if (strict) throw new Error('备份中的关联技能不存在或重复。')
      } else related.add(ref)
    }
    const entry: Entry = {
      id: id(e.id),
      body,
      day,
      minutes,
      skillId,
      related: [...related],
      url: link(e.url),
      createdAt: timestamp(e.createdAt),
      updatedAt: timestamp(e.updatedAt),
    }
    if (byEntry.has(entry.id)) throw new Error('学习记录编号重复。')
    byEntry.set(entry.id, entry)
  }

  for (const s of bySkill.values()) {
    if (s.featuredId !== null && byEntry.get(s.featuredId)?.skillId !== s.id) {
      if (strict) throw new Error('备份中的代表作不存在或与技能不匹配。')
      s.featuredId = null
    }
  }
  let lastSkillId = raw.lastSkillId === null ? null : id(raw.lastSkillId)
  if (lastSkillId !== null && bySkill.get(lastSkillId)?.archivedAt !== null) {
    if (strict) throw new Error('备份中的上次选择指向不存在或已归档的技能。')
    lastSkillId = null
  }
  return { goal, skills: [...bySkill.values()], entries: [...byEntry.values()], lastSkillId }
}

export function normalize(j: Journal): Journal {
  return readJournal(j, false)
}

export function backup(j: Journal): string {
  return JSON.stringify(
    { app: 'zhiji', version: 1, exportedAt: new Date().toISOString(), data: normalize(j) },
    null,
    2,
  )
}

export function parseBackup(text: string): Journal {
  let value: unknown
  try {
    value = JSON.parse(text.trim())
  } catch {
    throw new Error('无法读取备份，请选择枝记导出的 JSON 文件。')
  }
  const file = record(value)
  if (file.app !== 'zhiji' || file.version !== 1) throw new Error('备份格式或版本不受支持。')
  if (typeof file.exportedAt !== 'string' || !Number.isFinite(Date.parse(file.exportedAt))) {
    throw new Error('备份缺少有效的导出时间。')
  }
  return readJournal(file.data, true)
}
