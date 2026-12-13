import { useMemo, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDashed,
  ExternalLink,
  Inbox,
  Pencil,
  Sprout,
  Star,
} from 'lucide-react'
import { latest, monday, shiftDay, summary, today } from './model'
import type { Entry, Journal, Skill } from './model'
import './review.css'

type ReviewProps = {
  data: Journal
  busy: boolean
  onOpen: (skillId: string) => void
  onEdit: (entry: Entry) => void
  onPractice: (id?: string) => void
  onUpdate: (skill: Skill, message: string) => Promise<boolean>
}

const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const monthDay = (day: string) => day.slice(5).replace('-', '/')
const longDate = (day: string) => day.replaceAll('-', '/')
const duration = (minutes: number) => {
  if (minutes < 60) return minutes + ' 分钟'
  const rest = minutes % 60
  return Math.floor(minutes / 60) + ' 小时' + (rest ? ' ' + rest + ' 分钟' : '')
}

function WeekChart({ start, entries }: { start: string; entries: Entry[] }) {
  const current = today()
  const totals = summary(entries)
  const days = weekdays.map((name, index) => {
    const day = shiftDay(start, index)
    return { day, name, ...summary(entries.filter((entry) => entry.day === day)) }
  })
  const max = Math.max(...days.map((day) => day.minutes), 1)
  const activeDays = days.filter((day) => day.count > 0).length
  return (
    <section className="rv-panel rv-overview" aria-label="所选周学习概览">
      <div className="rv-total">
        <p className="rv-muted">已记录时长</p>
        <p className="rv-time">
          {totals.minutes > 0 || !totals.unknown ? (
            <>
              <strong>{totals.minutes.toLocaleString('zh-CN')}</strong> 分钟
            </>
          ) : (
            <strong className="rv-unmeasured">未计时</strong>
          )}
        </p>
        <p className="rv-counts">
          <span>
            学习 <b>{activeDays}</b> 天
          </span>
          <span>
            <b>{totals.count}</b> 条记录
          </span>
          {totals.unknown > 0 && <span>{totals.unknown} 条未计时</span>}
        </p>
      </div>
      <figure className="rv-chart" aria-label="每日已记录的学习分钟数">
        {days.map(({ day, name, minutes, unknown, count }) => {
          const unmeasured = !!count && !minutes
          const text =
            longDate(day) +
            ' ' +
            name +
            '，' +
            count +
            ' 条记录' +
            (minutes ? '，' + minutes + ' 分钟' : '') +
            (unknown ? '，' + unknown + ' 条未计时' : '')
          return (
            <div
              className="rv-column"
              data-current={day === current}
              key={day}
              aria-label={text}
              title={text}
              role="img"
            >
              <div className="rv-track">
                <div
                  className="rv-bar"
                  data-active={minutes > 0}
                  style={{ height: minutes ? (minutes / max) * 100 + '%' : '3px' }}
                >
                  <span>{minutes || (unmeasured ? '未计时' : '')}</span>
                </div>
              </div>
              <span>{name}</span>
            </div>
          )
        })}
      </figure>
    </section>
  )
}

function PracticeList({
  entries,
  skill,
  onEdit,
}: {
  entries: Entry[]
  skill?: Skill
  onEdit: ReviewProps['onEdit']
}) {
  const [expanded, setExpanded] = useState(false)
  const last = entries.length - 1
  const compact = skill && last > 1 && !expanded
  const visible = compact ? [entries[0], entries[last]] : entries
  return (
    <div className="rv-attempts">
      {visible.map((entry, index) => (
        <article className="rv-attempt" key={entry.id}>
          <div className="rv-meta">
            <b>
              {last === 0
                ? '本次练习'
                : index === 0
                  ? '首次'
                  : entry.id === entries[last].id
                    ? '最近'
                    : '第 ' + (index + 1) + ' 次'}
            </b>
            <time dateTime={entry.day}>{monthDay(entry.day)}</time>
            <span>{entry.minutes ? duration(entry.minutes) : '未计时'}</span>
            {skill?.featuredId === entry.id && (
              <span className="rv-featured">
                <Star size={14} />
                代表作
              </span>
            )}
            <button
              className="rv-link rv-edit"
              type="button"
              onClick={() => onEdit(entry)}
              aria-label={'编辑 ' + monthDay(entry.day) + ' 的记录'}
            >
              <Pencil size={14} />
              {skill ? '编辑' : '整理'}
            </button>
          </div>
          <p className="rv-body">{entry.body}</p>
          {entry.url && (
            <a className="rv-link rv-work" href={entry.url} target="_blank" rel="noopener noreferrer">
              查看作品 <ExternalLink size={14} />
            </a>
          )}
        </article>
      ))}
      {skill && last > 1 && (
        <button
          className="rv-link"
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? '只看首次和最近' : '展开全部 ' + entries.length + ' 条记录'}
        </button>
      )}
    </div>
  )
}

export default function Review({ data, busy, onOpen, onEdit, onPractice, onUpdate }: ReviewProps) {
  const week = monday(today())
  const [chosenWeek, setChosenWeek] = useState<string | null>(null)
  const start = chosenWeek ?? week
  const end = shiftDay(start, 6)
  const [selected, setSelected] = useState<string | null>()
  const [drafts, setDrafts] = useState<Map<string, string>>(() => new Map())
  const { entries, groups } = useMemo(() => {
    const entries = latest(data.entries.filter((entry) => entry.day >= start && entry.day <= end))
    const grouped = new Map<string | null, Entry[]>()
    for (const entry of entries) {
      const group = grouped.get(entry.skillId)
      if (group) group.push(entry)
      else grouped.set(entry.skillId, [entry])
    }
    const skills = new Map(data.skills.map((skill) => [skill.id, skill]))
    const groups = Array.from(grouped, ([id, logs]) => ({
      id,
      skill: id ? skills.get(id) : undefined,
      logs: logs.reverse(),
      ...summary(logs),
    })).sort((a, b) => Number(!a.id) - Number(!b.id))
    return { entries, groups }
  }, [data, start, end])
  const current = groups.find((group) => group.id === selected) ?? groups[0]
  const skill = current?.skill
  const next = skill ? (drafts.get(skill.id) ?? skill.next) : ''
  const changed = skill && next.trim() !== skill.next
  const pending = data.skills.filter((item) => item.archivedAt === null && item.next)

  function selectWeek(date: string) {
    setChosenWeek(date >= week ? null : date)
    setSelected(undefined)
  }

  async function savePlan() {
    if (!skill || !changed) return true
    const value = next.trim()
    const saved = await onUpdate({ ...skill, next: value }, value ? '已保存下次练习' : '已清除下次练习')
    if (saved) {
      setDrafts((previous) => {
        const updated = new Map(previous)
        updated.delete(skill.id)
        return updated
      })
    }
    return saved
  }
  return (
    <div className="rv-page">
      <header className="rv-header">
        <h1 className="rv-title">每周回顾</h1>
        <div className="rv-controls">
          <div className="rv-pager">
            <button type="button" aria-label="上一周" onClick={() => selectWeek(shiftDay(start, -7))}>
              <ChevronLeft size={18} />
            </button>
            <span className="rv-range" aria-live="polite">
              <CalendarDays size={16} />
              {longDate(start)} 至 {start.slice(0, 4) === end.slice(0, 4) ? monthDay(end) : longDate(end)}
            </span>
            <button
              type="button"
              aria-label="下一周"
              disabled={start >= week}
              onClick={() => selectWeek(shiftDay(start, 7))}
            >
              <ChevronRight size={18} />
            </button>
          </div>
          {start !== week && (
            <button type="button" className="rv-button" onClick={() => selectWeek(week)}>
              回本周
            </button>
          )}
        </div>
      </header>

      <WeekChart start={start} entries={entries} />
      {current ? (
        <div className="rv-lower">
          <section className="rv-panel rv-skills">
            <h2 className="rv-heading">练习记录</h2>
            <div className="rv-choices">
              {groups.map((group) => (
                <button
                  className="rv-choice"
                  key={group.id ?? ''}
                  type="button"
                  aria-pressed={current.id === group.id}
                  onClick={() => setSelected(group.id)}
                >
                  {group.skill ? (
                    group.skill.masteredAt !== null ? (
                      <CheckCircle2 size={18} />
                    ) : (
                      <CircleDashed size={18} />
                    )
                  ) : (
                    <Inbox size={18} />
                  )}
                  <span>
                    <b>{group.skill?.name ?? '待整理'}</b>
                    <small>
                      {group.skill && group.skill.group + ' · '}
                      {group.count} 条 · {group.minutes ? duration(group.minutes) : '未计时'}
                    </small>
                  </span>
                  <ChevronRight size={16} />
                </button>
              ))}
            </div>
          </section>
          <section className="rv-panel rv-detail">
            <div className="rv-row">
              <h2 className="rv-heading">{skill?.name ?? '待整理'}</h2>
              {skill &&
                (skill.archivedAt !== null ? (
                  <span className="rv-muted">已归档</span>
                ) : (
                  <button type="button" className="rv-link" onClick={() => onOpen(skill.id)}>
                    查看技能 <ArrowUpRight size={16} />
                  </button>
                ))}
            </div>
            <PracticeList key={start + current.id} entries={current.logs} skill={skill} onEdit={onEdit} />
            {skill && skill.archivedAt === null && (
              <div className="rv-actions">
                <div className="rv-row">
                  <label className="rv-label" htmlFor="rv-next">
                    下次练什么？
                  </label>
                  <button
                    className="rv-link"
                    type="button"
                    disabled={busy}
                    aria-pressed={skill.masteredAt !== null}
                    onClick={() =>
                      onUpdate(
                        { ...skill, masteredAt: skill.masteredAt !== null ? null : Date.now() },
                        skill.masteredAt !== null ? '已撤回独立自评' : '已标为能独立做',
                      )
                    }
                  >
                    <CheckCircle2 size={16} />
                    {skill.masteredAt !== null ? '撤回独立自评' : '标为能独立做'}
                  </button>
                </div>
                <textarea
                  className="rv-input"
                  id="rv-next"
                  rows={2}
                  placeholder="留一个下次可以直接开始的小任务"
                  maxLength={280}
                  value={next}
                  disabled={busy}
                  onChange={(event) => setDrafts(new Map(drafts).set(skill.id, event.target.value))}
                />
                <div className="rv-buttons">
                  <button
                    type="button"
                    className="rv-button"
                    disabled={busy || !changed}
                    onClick={savePlan}
                  >
                    <Check size={16} />
                    保存计划
                  </button>
                  <button
                    type="button"
                    className="rv-button rv-primary"
                    disabled={busy}
                    onClick={async () => {
                      if (await savePlan()) onPractice(skill.id)
                    }}
                  >
                    {changed ? '保存并继续练' : '继续练'} <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      ) : (
        <section className="rv-panel rv-empty">
          <div className="rv-row">
            <h2 className="rv-heading">
              <Sprout size={21} />
              这一周还没有记录
            </h2>
            <button type="button" className="rv-button rv-primary" onClick={() => onPractice()}>
              记一次练习 <ArrowRight size={16} />
            </button>
          </div>
          {pending.length > 0 && <h3 className="rv-label">上次留下的练习</h3>}
          {pending.map((item) => (
            <div className="rv-pending" key={item.id}>
              <div>
                <b>{item.name}</b>
                <p className="rv-muted">{item.next}</p>
              </div>
              <button type="button" className="rv-link" onClick={() => onPractice(item.id)}>
                继续练 <ArrowRight size={16} />
              </button>
            </div>
          ))}
        </section>
      )}
    </div>
  )
}
