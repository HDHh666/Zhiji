import { useId, useMemo, useRef, useState, useLayoutEffect } from 'react'
import type { FormEvent } from 'react'
import { Check, ChevronDown, Clock3, CornerDownRight, Plus, Sprout } from 'lucide-react'
import { latest, today, uid } from './model'
import type { Entry, Journal, Skill } from './model'
import './entryForm.css'

export type EntryDraft = {
  body: string
  primary: string | null
  day: string
  minutes: string
  related: string[]
  url: string
  next: string
  completed: string | null
  adding: boolean
  name: string
  group: string
  more: boolean
}
type Props = {
  draftStore?: { current: EntryDraft | null }
  data: Journal
  initial?: Entry
  defaultSkill?: string | null
  defaultDay?: string
  busy: boolean
  onSave: (data: Journal, entry: Entry) => Promise<boolean>
  onCancel?: () => void
  compact?: boolean
}

function sameName(a: string, b: string) {
  return a.normalize('NFKC').toLowerCase() === b.normalize('NFKC').toLowerCase()
}

export default function EntryForm({
  data,
  initial,
  defaultSkill,
  defaultDay,
  busy,
  onSave,
  onCancel,
  compact,
  draftStore,
}: Props) {
  const id = useId()
  const cached = draftStore?.current
  const isActive = (key: string | null) => data.skills.some((s) => s.id === key && s.archivedAt === null)
  const [body, setBody] = useState(cached?.body ?? initial?.body ?? '')
  const [primary, setPrimary] = useState(
    initial
      ? initial.skillId
      : cached && isActive(cached.primary)
        ? cached.primary
        : (defaultSkill ?? null),
  )
  const [chosenDay, setDay] = useState(cached?.day ?? initial?.day ?? defaultDay ?? '')
  const day = chosenDay || today()
  const [minutes, setMinutes] = useState(cached?.minutes ?? initial?.minutes?.toString() ?? '')
  const [related, setRelated] = useState(cached?.related.filter(isActive) ?? initial?.related ?? [])
  const [url, setUrl] = useState(cached?.url ?? initial?.url ?? '')
  const [next, setNext] = useState(cached?.next ?? '')
  const [completed, setCompleted] = useState<string | null>(cached?.completed ?? null)
  const [adding, setAdding] = useState(cached?.adding ?? false)
  const [name, setName] = useState(cached?.name ?? '')
  const [group, setGroup] = useState(cached?.group ?? '')
  const [more, setMore] = useState(
    cached?.more ?? (!!initial && (!!initial.url || !!initial.related.length)),
  )
  useLayoutEffect(() => {
    if (draftStore)
      draftStore.current = {
        body,
        primary,
        day: chosenDay,
        minutes,
        related,
        url,
        next,
        completed,
        adding,
        name,
        group,
        more,
      }
  })
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const sending = useRef(false)
  // Reuse the draft's identity when retrying a failed write.
  const draft = useRef<{ id: string; skillId: string } | null>(null)
  const waiting = pending || busy

  const { groups, recent, active } = useMemo(() => {
    const active = data.skills.filter((s) => s.archivedAt === null)
    const groups = new Map<string, Skill[]>()
    for (const s of active) {
      const entries = groups.get(s.group)
      if (entries) entries.push(s)
      else groups.set(s.group, [s])
    }
    const byId = new Map(active.map((s) => [s.id, s]))
    const recent: Skill[] = []
    for (const key of [data.lastSkillId, ...latest(data.entries).map((e) => e.skillId)]) {
      const item = key && byId.get(key)
      if (item && !recent.includes(item)) recent.push(item)
      if (recent.length === 3) break
    }
    return { groups, recent, active }
  }, [data])

  const skillName = name.trim()
  const direction = group.trim() || '其他'
  const selected = adding
    ? data.skills.find((s) => sameName(s.name, skillName) && sameName(s.group, direction))
    : data.skills.find((s) => s.id === primary)
  const archive = data.skills.filter((s) => s.archivedAt !== null)
  const companions = [...active, ...archive.filter((s) => initial?.related.includes(s.id))].filter(
    (s) => s.id !== selected?.id,
  )
  const included = related.filter((key) => key !== selected?.id)
  const skillLabel = (skill: Skill) =>
    data.skills.some((s) => s.id !== skill.id && s.name === skill.name)
      ? skill.group + ' / ' + skill.name
      : skill.name

  function choose(value: string | null) {
    setAdding(false)
    setPrimary(value)
    setRelated((ids) => ids.filter((key) => key !== value))
    setCompleted(null)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (waiting || sending.current) return
    const form = event.currentTarget
    const fail = (field: string, message: string) => {
      setError(message)
      form.querySelector<HTMLElement>('[name="' + field + '"]')?.focus()
    }
    if (!body.trim()) return fail('body', '请先写下这次学了什么。')
    if (adding && !skillName) return fail('name', '请填写新技能的名称。')
    if (adding && selected && selected.archivedAt !== null)
      return fail('name', '同名技能已归档，请先恢复它，或换个名称。')
    if (!day || day > today() || !/^\d{4}-\d{2}-\d{2}$/.test(day))
      return fail('day', '请选今天或过去的日期。')
    if (
      !form.querySelector<HTMLInputElement>('[name="minutes"]')?.validity.valid ||
      (minutes && !/^\d+$/.test(minutes))
    )
      return fail('minutes', '时长可留空，填写时请输入 1 到 1440 的整数分钟。')
    if (url.trim()) {
      try {
        if (!/^https?:\/\//i.test(url.trim()) || /[\s\\]/.test(url.trim()) || !new URL(url.trim()).hostname)
          throw new Error()
      } catch {
        setMore(true)
        return fail('url', '作品链接请以 https:// 或 http:// 开头，并填写完整地址。')
      }
    }
    if (next.trim() && !adding && !primary) return fail('primary', '请为下次练习选择主练技能。')

    sending.current = true
    setPending(true)
    setError('')
    try {
      draft.current ??= { id: initial?.id ?? uid(), skillId: uid() }
      const created = adding && !selected
      const skillId = created ? draft.current.skillId : (selected?.id ?? null)
      const stamp = Date.now()
      const entry: Entry = {
        id: draft.current.id,
        body: body.trim(),
        skillId,
        day,
        minutes: minutes ? Number(minutes) : null,
        related: included,
        url: url.trim(),
        createdAt: initial?.createdAt ?? stamp,
        updatedAt: stamp,
      }
      let skills = data.skills
      if (created) {
        skills = [
          ...skills,
          {
            id: draft.current.skillId,
            name: skillName,
            group: direction,
            next: next.trim(),
            archivedAt: null,
            masteredAt: null,
            featuredId: null,
          },
        ]
      } else if (skillId && (next.trim() || completed === skillId)) {
        skills = skills.map((s) => (s.id === skillId ? { ...s, next: next.trim() } : s))
      }
      const updated: Journal = {
        ...data,
        skills,
        lastSkillId: skillId,
        entries: initial
          ? data.entries.map((e) => (e.id === initial.id ? entry : e))
          : [...data.entries, entry],
      }
      if (!(await onSave(updated, entry))) return
      draft.current = null
      setBody('')
      setDay(defaultDay ?? '')
      setMinutes('')
      setRelated([])
      setUrl('')
      setNext('')
      setName('')
      setGroup('')
      setMore(false)
      choose(defaultSkill ?? null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存失败，请保留内容后重试。')
    } finally {
      sending.current = false
      setPending(false)
    }
  }

  return (
    <form
      className={'ef-root' + (compact ? ' ef-compact' : '')}
      onSubmit={submit}
      noValidate
      onChange={() => setError('')}
      onKeyDown={(event) => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !event.nativeEvent.isComposing) {
          event.preventDefault()
          if (!event.repeat) event.currentTarget.requestSubmit()
        }
      }}
    >
      <fieldset className="ef-fields" disabled={waiting}>
        <textarea
          name="body"
          className="ef-body"
          rows={compact ? 3 : 4}
          required
          aria-label="学习内容"
          placeholder="刚才学了什么？"
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        {selected?.next && (
          <div className="ef-plan">
            <CornerDownRight size={16} aria-hidden="true" />
            <p>
              <b>上次留下的练习</b>
              {selected.next}
            </p>
            {!initial && (
              <label>
                <input
                  type="checkbox"
                  checked={completed === selected.id}
                  onChange={(e) => setCompleted(e.target.checked ? selected.id : null)}
                />
                已完成
              </label>
            )}
          </div>
        )}
        <div className="ef-main">
          <label className="ef-primary">
            主练技能
            <span className="ef-control">
              <Sprout size={16} aria-hidden="true" />
              <select
                name="primary"
                aria-label="主练技能"
                value={adding ? '' : (primary ?? '')}
                onChange={(e) => choose(e.target.value || null)}
              >
                <option value="">{adding ? '新建技能' : '待整理'}</option>
                {[...groups].map(([g, list]) => (
                  <optgroup key={g} label={g}>
                    {list.map((s) => (
                      <option key={s.id} value={s.id}>
                        {skillLabel(s)}
                      </option>
                    ))}
                  </optgroup>
                ))}
                {archive
                  .filter((s) => s.id === initial?.skillId)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}（已归档）
                    </option>
                  ))}
              </select>
              <ChevronDown size={15} aria-hidden="true" />
            </span>
          </label>
          <label>
            学习日期
            <input
              name="day"
              type="date"
              required
              value={day}
              max={today()}
              onChange={(e) => setDay(e.target.value)}
            />
          </label>
          <label>
            用时
            <span className="ef-control">
              <Clock3 size={15} aria-hidden="true" />
              <input
                name="minutes"
                aria-label="用时（分钟）"
                type="number"
                inputMode="numeric"
                min={1}
                max={1440}
                step={1}
                placeholder="选填"
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
              />
              <span aria-hidden="true">分钟</span>
            </span>
          </label>
        </div>
        <div className="ef-quick">
          {recent.map((s) => (
            <button
              type="button"
              key={s.id}
              aria-pressed={s.id === selected?.id}
              onClick={() => choose(s.id === selected?.id ? null : s.id)}
            >
              {skillLabel(s)}
            </button>
          ))}
          <button
            type="button"
            className="ef-create"
            aria-expanded={adding}
            aria-controls={id + '-new'}
            onClick={() => {
              setAdding(!adding)
              setCompleted(null)
              setError('')
            }}
          >
            <Plus size={14} />
            {adding ? '取消新建' : '新建技能'}
          </button>
        </div>
        {adding && (
          <div className="ef-new" id={id + '-new'}>
            <label>
              技能名称
              <input
                name="name"
                value={name}
                required
                autoFocus
                placeholder="例如，声音衔接"
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              方向
              <input
                name="group"
                list={id + '-groups'}
                value={group}
                placeholder="选填，默认归入其他"
                onChange={(e) => setGroup(e.target.value)}
              />
            </label>
            <datalist id={id + '-groups'}>
              {[...groups.keys()].map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
            {selected?.archivedAt === null && <p>同方向已有「{selected.name}」，保存时会直接使用。</p>}
          </div>
        )}
        {more && (
          <div className="ef-more" id={id + '-extra'}>
            <label>
              作品链接
              <input
                name="url"
                type="url"
                inputMode="url"
                placeholder="https://"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
            </label>
            <label>
              下次练习
              <input
                name="next"
                value={next}
                onChange={(e) => setNext(e.target.value)}
                placeholder={
                  selected?.next ? '填写后更新这项技能的练习计划' : '下一次想在这项技能上试试什么？'
                }
              />
            </label>
            {companions.length > 0 && (
              <div className="ef-related" role="group" aria-label="关联技能">
                <p>
                  关联技能<span>时长仅计入主练</span>
                </p>
                <div className="ef-quick">
                  {companions.map((s) => {
                    const checked = included.includes(s.id)
                    return (
                      <button
                        type="button"
                        key={s.id}
                        aria-pressed={checked}
                        onClick={() =>
                          setRelated(checked ? included.filter((key) => key !== s.id) : [...included, s.id])
                        }
                      >
                        {checked && <Check size={13} />}
                        {skillLabel(s)}
                        {s.archivedAt !== null && '（已归档）'}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="ef-error">
            {error}
          </p>
        )}
        <div className="ef-actions">
          <button
            className="ef-expand"
            type="button"
            aria-expanded={more}
            aria-controls={id + '-extra'}
            onClick={() => setMore(!more)}
          >
            {more ? '收起' : '更多'}
            <ChevronDown size={15} />
          </button>
          {onCancel && (
            <button className="ef-cancel" type="button" onClick={onCancel}>
              取消
            </button>
          )}
          <button type="submit" className="ef-save" title="Ctrl / ⌘ + Enter">
            <Check size={16} />
            {pending ? '保存中…' : initial ? '保存修改' : '保存记录'}
          </button>
        </div>
      </fieldset>
    </form>
  )
}
