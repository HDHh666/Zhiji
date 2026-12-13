import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronsRight,
  CircleCheck,
  Clock3,
  ExternalLink,
  Flag,
  GitBranch,
  Leaf,
  Pencil,
  Plus,
  Sprout,
  Star,
  Trash2,
  X,
} from 'lucide-react'
import { blank, latest, today, type Journal, type Entry, type Skill } from './model'
import { guess, newSkill, Tree } from './garden'

export function Dialog({
  title,
  close,
  children,
  busy,
}: {
  title: string
  close: () => void
  children: ReactNode
  busy: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="dialog"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
      aria-label={title}
    >
      <div className="row between dialog-h">
        <h2>{title}</h2>
        <button className="ib" disabled={busy} onClick={close} aria-label="关闭">
          <X />
        </button>
      </div>
      {children}
    </dialog>
  )
}

export function Start({
  sample,
  start,
  busy,
}: {
  sample: Journal
  start: (j: Journal) => void
  busy: boolean
}) {
  const [skills, setSkills] = useState('')
  const [wish, setWish] = useState('')
  const [goal, setGoal] = useState('')
  const [message, setMessage] = useState('')
  const j = blank()
  j.goal = goal.trim()
  const names = new Set<string>()
  let duplicate = ''
  for (const [index, text] of [skills, wish].entries()) {
    for (const n of text
      .split(/[、，,；;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean)) {
      const key = n.normalize('NFKC').toLowerCase()
      if (names.has(key)) {
        duplicate = n
        continue
      }
      names.add(key)
      const skill = newSkill(n, guess(n), index === 0)
      j.skills.push({ ...skill, id: 'initial-' + index + '-' + n })
    }
  }
  const has = !!j.skills.length
  return (
    <div className="start-wrap">
      <div className="start-card">
        <Tree data={has ? j : sample} preview caption={has ? '实时预览' : '技能树示例'} />
        <form
          className="intro"
          onSubmit={(e) => {
            e.preventDefault()
            if (!has) {
              setMessage('填写一项特长或想学的技能，就能生成你的技能树。')
              return
            }
            if (duplicate) {
              setMessage('「' + duplicate + '」填了两次，保留一处即可。')
              return
            }
            start({ ...j, skills: j.skills.map((s) => newSkill(s.name, s.group, s.masteredAt !== null)) })
          }}
          onChange={() => setMessage('')}
        >
          <div>
            <h1>创建你的技能树</h1>
            <p className="muted">从一项特长或兴趣开始，之后可以随时调整。</p>
          </div>
          <label className="field">
            <span>
              <CircleCheck />
              你擅长什么？
            </span>
            <input
              placeholder="例如，摄影、写作"
              value={skills}
              onChange={(e) => setSkills(e.target.value)}
              maxLength={200}
            />
          </label>
          <label className="field">
            <span>
              <Sprout />
              你想学什么？
            </span>
            <input
              placeholder="例如，视频剪辑、英语口语"
              value={wish}
              onChange={(e) => setWish(e.target.value)}
              maxLength={200}
            />
          </label>
          <label className="field">
            <span>
              <Flag />
              近期想完成的目标 <small>选填</small>
            </span>
            <input
              placeholder="例如，剪一支 60 秒旅行短片"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              maxLength={140}
            />
          </label>
          <p className={message ? 'error' : 'hint'} aria-live="polite">
            {message || '多项技能用逗号或顿号分隔'}
          </p>
          <div className="stack tight">
            <button className="btn solid big" disabled={busy}>
              生成技能树 <ArrowRight />
            </button>
            <button
              type="button"
              className="link muted"
              disabled={busy}
              onClick={() => start({ ...blank(), goal })}
            >
              跳过，先记一笔 <ChevronsRight size={16} />
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export function SkillEditor({
  data,
  item,
  origin,
  submit,
  busy,
}: {
  data: Journal
  item?: Skill
  origin?: Entry
  busy: boolean
  submit: (s: Skill, move: Set<string>) => void
}) {
  const [base] = useState(
    () => item || newSkill('', data.skills.find((s) => s.id === origin?.skillId)?.group || ''),
  )
  const [name, setName] = useState(base.name)
  const [group, setGroup] = useState(base.group === '其他' ? '' : base.group)
  const [next, setNext] = useState(base.next)
  const [independent, setIndependent] = useState(base.masteredAt !== null)
  const [move, setMove] = useState(() => new Set(origin ? [origin.id] : []))
  const existing = [...new Set(data.skills.map((s) => s.group))]
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        submit(
          {
            ...base,
            name: name.trim(),
            group: group.trim() || '其他',
            next,
            masteredAt: independent ? (base.masteredAt ?? Date.now()) : null,
          },
          move,
        )
      }}
    >
      <div className="two">
        <label className="field">
          技能名称
          <input
            autoFocus
            required
            maxLength={80}
            value={name}
            placeholder="例如，英语口语"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="field">
          所属方向
          <input
            list="group-list"
            maxLength={45}
            value={group}
            placeholder="默认归入其他"
            onChange={(e) => setGroup(e.target.value)}
          />
        </label>
      </div>
      <datalist id="group-list">
        {existing.map((g) => (
          <option key={g}>{g}</option>
        ))}
      </datalist>
      {existing.length > 0 && (
        <div className="row wrap">
          {existing.map((g) => (
            <button
              type="button"
              className="tag"
              key={g}
              aria-pressed={group === g}
              onClick={() => setGroup(g)}
            >
              {g}
            </button>
          ))}
        </div>
      )}
      <label className="check">
        <input type="checkbox" checked={independent} onChange={(e) => setIndependent(e.target.checked)} />
        我已经能独立完成这项技能
      </label>
      <label className="field">
        下次练习
        <input
          value={next}
          placeholder="准备试试什么？（选填）"
          onChange={(e) => setNext(e.target.value)}
          maxLength={280}
        />
      </label>
      {origin && (
        <div>
          <h3>移入新技能的记录 · {move.size} 条</h3>
          <div className="pick-list">
            {latest(data.entries.filter((e) => e.skillId === origin.skillId)).map((e) => (
              <label className="check" key={e.id}>
                <input
                  type="checkbox"
                  checked={move.has(e.id)}
                  disabled={origin.id === e.id}
                  onChange={() => {
                    const next = new Set(move)
                    if (next.has(e.id)) next.delete(e.id)
                    else next.add(e.id)
                    setMove(next)
                  }}
                />
                <span>
                  <small>{e.day}</small> {e.body}
                </span>
              </label>
            ))}
          </div>
        </div>
      )}
      <button className="btn solid" disabled={busy || !name.trim()}>
        <Check />
        {origin ? '创建并移动 ' + move.size + ' 条记录' : item ? '保存修改' : '添加技能'}
      </button>
    </form>
  )
}

export function GoalForm({
  value,
  busy,
  save,
}: {
  value: string
  busy: boolean
  save: (v: string) => void
}) {
  const [goal, setGoal] = useState(value)
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        save(goal.trim())
      }}
    >
      <label className="field">
        想把所学的东西用在哪里？
        <input
          autoFocus
          value={goal}
          maxLength={140}
          onChange={(e) => setGoal(e.target.value)}
          placeholder="例如，做一个独立开发的应用"
        />
      </label>
      <button className="btn solid" disabled={busy}>
        保存目标
      </button>
    </form>
  )
}
export function dateLabel(day: string) {
  const d = new Date(day + 'T12:00:00')
  return (
    (day.slice(0, 4) === today().slice(0, 4) ? '' : d.getFullYear() + ' 年 ') +
    (d.getMonth() + 1) +
    ' 月 ' +
    d.getDate() +
    ' 日'
  )
}

export type LogActions = {
  edit: (e: Entry) => void
  remove: (e: Entry) => void
  split: (e: Entry) => void
  open: (id: string) => void
  feature: (s: Skill, e: Entry) => void
}
export function LogList({
  entries,
  data,
  actions,
  scope,
}: {
  entries: Entry[]
  data: Journal
  actions: LogActions
  scope?: string
}) {
  const [limit, setLimit] = useState(10)
  return (
    <div className="log-list">
      {latest(entries)
        .slice(0, limit)
        .map((e) => {
          const s = data.skills.find((s) => s.id === e.skillId)
          const featured = s?.featuredId === e.id
          const assoc = data.skills.filter((t) => e.related.includes(t.id))
          return (
            <article className="entry" key={e.id}>
              <div className="row between wrap">
                {s ? (
                  <button className="link log-name" onClick={() => actions.open(s.id)}>
                    {s.name}
                    {s.archivedAt !== null ? '（已归档）' : ''}
                    {scope && e.skillId !== scope ? ' · 相关' : ''}
                    <ArrowUpRight size={14} />
                  </button>
                ) : (
                  <button className="link log-name" onClick={() => actions.edit(e)}>
                    待整理 · 选择技能 <Plus size={14} />
                  </button>
                )}
                <small className="row date-min">
                  {e.day === today() ? '今天' : dateLabel(e.day)}
                  <Clock3 size={13} />
                  {e.minutes === null ? '未计时' : e.minutes + ' 分钟'}
                </small>
              </div>
              <p className="body">{e.body}</p>
              {(e.url || assoc.length > 0) && (
                <div className="row wrap associations">
                  {e.url && (
                    <a className="link" href={e.url} target="_blank" rel="noopener noreferrer">
                      查看作品
                      <ExternalLink size={14} />
                    </a>
                  )}
                  {assoc.map((t) => (
                    <button key={t.id} className="tag" onClick={() => actions.open(t.id)}>
                      相关 · {t.name}
                    </button>
                  ))}
                </div>
              )}
              <div className="row wrap log-actions">
                <button className="link" onClick={() => actions.split(e)}>
                  <GitBranch />
                  单独练这个
                </button>
                {s && (!scope || scope === s.id) && (
                  <button
                    className={'link' + (featured ? ' featured' : '')}
                    onClick={() => actions.feature(s, e)}
                    aria-pressed={featured}
                  >
                    <Star fill={featured ? 'currentColor' : 'none'} />
                    {featured ? '代表作' : '设为代表作'}
                  </button>
                )}
                <button
                  className="ib"
                  aria-label="编辑记录"
                  title="编辑记录"
                  onClick={() => actions.edit(e)}
                >
                  <Pencil />
                </button>
                <button
                  className="ib danger"
                  aria-label="删除记录"
                  title="删除记录"
                  onClick={() => actions.remove(e)}
                >
                  <Trash2 />
                </button>
              </div>
            </article>
          )
        })}
      {entries.length > limit && (
        <button className="link" onClick={() => setLimit((n) => n + 20)}>
          显示更多记录
        </button>
      )}
    </div>
  )
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <Leaf size={28} />
      {children}
    </div>
  )
}
