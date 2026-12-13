import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  backup,
  blank,
  latest,
  level,
  monday,
  normalize,
  parseBackup,
  shiftDay,
  summary,
  today,
  uid,
  type Entry,
  type Journal,
  type Skill,
} from '../src/model'

function skill(id: string, name: string): Skill {
  return { id, name, group: '剪辑', masteredAt: null, archivedAt: null, featuredId: null, next: '' }
}

function entry(fields: Partial<Entry> = {}): Entry {
  return {
    id: 'post',
    skillId: 'sound',
    body: '让海浪声提前一秒。',
    day: '2024-03-03',
    createdAt: 100,
    updatedAt: 100,
    related: ['cut'],
    minutes: 20,
    url: '',
    ...fields,
  }
}

function fixture(): Journal {
  return {
    ...blank(),
    lastSkillId: 'sound',
    skills: [skill('sound', '声音衔接'), skill('cut', '粗剪')],
    entries: [entry()],
  }
}

describe('学习日与周回顾', () => {
  afterEach(() => vi.useRealTimers())

  it('按设备本地日期记账，周一补记上周日不会进入本周', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2024, 2, 4, 0, 2))
    expect(today()).toBe('2024-03-04')
    expect(monday(today())).toBe('2024-03-04')
    expect(monday(normalize(fixture()).entries[0].day)).toBe('2024-02-26')
    expect(shiftDay('2024-03-01', -1)).toBe('2024-02-29')
    expect(shiftDay('2023-12-31', 1)).toBe('2024-01-01')
    expect(shiftDay('2024-03-10', 1)).toBe('2024-03-11')
  })

  it('按学习日期、创建时间倒序，保留原数组', () => {
    const entries = [
      entry({ id: 'a', day: '2024-03-02', createdAt: 500 }),
      entry(),
      entry({ id: 'c', createdAt: 200 }),
    ]
    expect(latest(entries).map((e) => e.id)).toEqual(['c', 'post', 'a'])
    expect(entries[0].id).toBe('a')
  })
})

describe('成长与统计', () => {
  it('关联技能不升级，时长只记一次，未知时长单列', () => {
    const j = fixture()
    j.entries.push(entry({ id: 'untimed', minutes: null }))
    expect(summary([...j.entries, ...j.entries])).toEqual({ count: 2, minutes: 20, unknown: 1 })
    expect(level(j, 'cut')).toBe('want')
    expect(level(j, 'sound')).toBe('learning')
    j.entries[0].skillId = 'cut'
    j.entries[1].skillId = null
    const moved = normalize(j)
    expect(moved.entries[0].related).toEqual([])
    expect(summary(moved.entries).minutes).toBe(20)
    expect(level(moved, 'sound')).toBe('want')
    expect(level(moved, 'cut')).toBe('learning')
    expect(j.entries[0].related).toEqual(['cut'])
  })

  it('练习十次也需要自评。删除代表作后保留自评，撤回后按记录重算', () => {
    const j = fixture()
    j.entries = Array.from({ length: 10 }, () => entry({ id: uid() }))
    expect(summary(j.entries).count).toBe(10)
    expect(level(j, 'sound')).toBe('learning')
    j.skills[0].masteredAt = 200
    j.skills[0].featuredId = j.entries[0].id
    expect(normalize(j).skills[0].featuredId).toBe(j.entries[0].id)
    j.entries.shift()
    expect(normalize(j).skills[0].featuredId).toBeNull()
    expect(level(j, 'sound')).toBe('mastered')
    j.skills[0].masteredAt = null
    expect(level(j, 'sound')).toBe('learning')
  })

  it('空白用户只写正文即可，之后归类保留原编号', () => {
    const j = blank()
    j.entries.push(entry({ skillId: null, related: [], minutes: null, body: '  练了十个镜头。  ' }))
    expect(normalize(j).entries[0].body).toBe('练了十个镜头。')
    j.skills.push({ ...skill('cut', '剪辑'), group: ' ' })
    j.entries[0].skillId = 'cut'
    const saved = normalize(j)
    expect(saved.skills[0].group).toBe('其他')
    expect(saved.entries.map((e) => e.id)).toEqual(['post'])
  })

  it('主练改归属清理旧代表作，归档不抹掉历史统计', () => {
    const j = fixture()
    j.skills[0].featuredId = 'post'
    j.skills[0].archivedAt = 500
    j.entries[0].related = ['sound', 'cut', 'cut', 'gone']
    const archived = normalize(j)
    expect(archived.entries[0].related).toEqual(['cut'])
    expect(archived.entries[0].skillId).toBe('sound')
    expect(archived.lastSkillId).toBeNull()
    archived.entries[0].skillId = 'cut'
    expect(normalize(archived).skills[0].featuredId).toBeNull()
  })
})

describe('保存与恢复', () => {
  it.each<Partial<Entry>>([
    { body: '  ' },
    { day: '2024-02-30' },
    { day: shiftDay(today(), 1) },
    { minutes: 0 },
    { minutes: 10.1 },
    { minutes: 1441 },
    { url: 'javascript:alert(1)' },
    { url: 'https://' },
    { skillId: 'unknown' },
  ])('拒绝无效输入 %j', (fields) => {
    expect(() => normalize({ ...fixture(), entries: [entry(fields)] })).toThrow()
  })

  it('允许不同方向同名，拒绝同方向重复技能', () => {
    const j = fixture()
    j.skills.push({ ...skill('another', ' 粗剪 '), group: '电影' })
    expect(normalize(j).skills).toHaveLength(3)
    j.skills[2].group = '剪辑'
    expect(() => normalize(j)).toThrow(/同名/)
  })

  it('合法备份可无损往返，错误版本和缺失字段无法导入', () => {
    const j = fixture()
    j.entries[0].url = 'https://example.org/作品'
    j.skills[0].featuredId = j.entries[0].id
    const text = backup(j)
    expect(parseBackup(text)).toEqual(j)
    expect(() => parseBackup('{"')).toThrow()
    expect(() => parseBackup(JSON.stringify({ ...JSON.parse(text), version: 9 }))).toThrow(/版本/)
    expect(() => parseBackup(JSON.stringify({ ...JSON.parse(text), data: {} }))).toThrow()
  })

  it('备份中的断裂引用和重复编号必须报错，不能静默清理后覆盖原数据', () => {
    const file = JSON.parse(backup(fixture()))
    const invalid = [
      { lastSkillId: 'unknown' },
      { skills: [skill('sound', '声音衔接')] },
      { skills: [skill('sound', '声音衔接'), { ...skill('cut', '粗剪'), featuredId: 'post' }] },
      { skills: [...fixture().skills, skill('sound', '新名字')] },
      { entries: [entry({ related: ['sound'] })] },
      { entries: [entry(), entry()] },
    ]
    for (const change of invalid) {
      expect(() => parseBackup(JSON.stringify({ ...file, data: { ...file.data, ...change } }))).toThrow()
    }
  })
})
