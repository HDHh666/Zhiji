import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChartNoAxesColumn,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Database,
  Download,
  Flag,
  GitFork,
  HardDrive,
  Layers3,
  Leaf,
  Pencil,
  Plus,
  Settings2,
  Sprout,
  Undo2,
  Upload,
  X,
} from 'lucide-react'
import './style.css'
import {
  backup,
  blank,
  latest,
  normalize,
  parseBackup,
  shiftDay,
  summary,
  today,
  type Entry,
  type Journal,
  type Skill,
} from './model'
import { loadJournal, loadPrevious, saveJournal } from './storage'
import { Brand, example, GroupIcon, Status, Tree } from './garden'
import { dateLabel, Dialog, Empty, GoalForm, LogList, SkillEditor, Start, type LogActions } from './panels'
import EntryForm, { type EntryDraft } from './EntryForm'
import Review from './Review'

type Page = 'day' | 'tree' | 'review'
type Modal =
  | { kind: 'skill'; item?: Skill; origin?: Entry }
  | { kind: 'entry'; initial?: Entry; id?: string | null }
  | { kind: 'goal' | 'settings' | 'archive' }
  | { kind: 'recover'; snapshot: Journal }
type Notice = { message: string; undo?: Journal; link?: string }
type Snapshot = { data: Journal; rev: number }
const pages = [
  ['day', '今天', CalendarDays],
  ['tree', '技能树', GitFork],
  ['review', '回顾', ChartNoAxesColumn],
] as const

function download(data: Journal) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([backup(data)], { type: 'application/json' }))
  link.download =
    '枝记备份-' + today() + '-' + new Date().toTimeString().slice(0, 8).replaceAll(':', '') + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 15000)
}

function App({ snapshot }: { snapshot: Snapshot | null }) {
  const [data, setData] = useState(snapshot?.data || blank())
  const revision = useRef(snapshot?.rev || 0)
  const [ready, setReady] = useState(!!snapshot)
  const [demo, setDemo] = useState(false)
  const [sample] = useState(example)
  const [page, setPage] = useState<Page>('day')
  const [selection, select] = useState<string | null>(data.lastSkillId)
  const [mode, setMode] = useState<'date' | 'loose' | 'all'>('date')
  const [date, setDate] = useState(today)
  const draftStore = useRef<EntryDraft | null>(null)
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const writing = useRef(false)
  const [overlay, setOverlay] = useState<Modal | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [error, setError] = useState('')
  const [previous, setPrevious] = useState<Journal | null>(null)
  const [remount, setRemount] = useState(0)
  const file = useRef<HTMLInputElement>(null)
  const aside = useRef<HTMLElement>(null)
  const [now, setNow] = useState(today)
  const current = ready || demo
  const activeSkills = data.skills.filter((s) => s.archivedAt === null)
  const archived = data.skills.filter((s) => s.archivedAt !== null)
  const active = activeSkills.find((s) => s.id === selection) || activeSkills[0]
  const notes = active
    ? data.entries.filter((e) => e.skillId === active.id || e.related.includes(active.id))
    : []
  const picked = notes.find((e) => e.id === active?.featuredId)
  const totals = summary(notes.filter((e) => e.skillId === active.id))
  const pending = activeSkills.filter((s) => s.next)
  const loose = data.entries.filter((e) => !e.skillId)
  const list =
    mode === 'date'
      ? data.entries.filter((e) => e.day === date)
      : mode === 'loose'
        ? loose
        : data.entries.filter((e) =>
            (e.body + ' ' + (data.skills.find((s) => s.id === e.skillId)?.name || ''))
              .toLowerCase()
              .includes(search.trim().toLowerCase()),
          )
  const count = summary(list)
  const dayTotals = summary(data.entries.filter((e) => e.day === now))

  useEffect(() => {
    const update = () => {
      const d = today()
      if (d !== now) {
        setDate((current) => (current === now ? d : current))
        setNow(d)
      }
    }
    const interval = setInterval(update, 30000)
    window.addEventListener('focus', update)
    return () => {
      clearInterval(interval)
      window.removeEventListener('focus', update)
    }
  }, [now])
  useEffect(() => {
    if (!notice) return
    const timeout = setTimeout(() => setNotice(null), notice.undo ? 12000 : 4700)
    return () => clearTimeout(timeout)
  }, [notice])
  useEffect(() => {
    if (overlay?.kind === 'settings')
      loadPrevious()
        .then(setPrevious)
        .catch(() => setPrevious(null))
  }, [overlay])

  function show(m: Modal | null) {
    setError('')
    setOverlay(m)
    setNotice(null)
  }
  function go(p: Page) {
    setPage(p)
    setError('')
    setNotice(null)
    window.scrollTo(0, 0)
  }
  function open(id: string) {
    if (data.skills.find((s) => s.id === id)?.archivedAt != null) {
      show({ kind: 'archive' })
      return
    }
    go('tree')
    select(id)
    if (window.innerWidth < 900)
      requestAnimationFrame(() => aside.current?.scrollIntoView({ block: 'start' }))
  }
  function practice(id?: string) {
    show({ kind: 'entry', id: id ?? null })
  }
  function report(cause: unknown) {
    const msg = cause instanceof Error ? cause.message : ''
    setError(
      /[\u4e00-\u9fff]/.test(msg) ? msg : '操作失败。请保留输入，确认浏览器允许本地存储且空间充足后重试。',
    )
  }
  async function write(
    draft: Journal,
    message: string,
    opts: { undo?: boolean; replace?: boolean; link?: string } = {},
  ) {
    if (writing.current) return false
    writing.current = true
    setBusy(true)
    setError('')
    try {
      const next = normalize(draft)
      if (!demo) revision.current = await saveJournal(next, revision.current, opts.replace)
      setData(next)
      setNotice({ message, undo: opts.undo ? data : undefined, link: opts.link })
      return true
    } catch (ex) {
      report(ex)
      return false
    } finally {
      setBusy(false)
      writing.current = false
    }
  }
  function updateSkill(s: Skill, message: string, undo = false) {
    return write({ ...data, skills: data.skills.map((q) => (q.id === s.id ? s : q)) }, message, { undo })
  }
  async function saveSkill(s: Skill, ids: Set<string>) {
    const editing = data.skills.some((q) => q.id === s.id)
    const skills = editing ? data.skills.map((q) => (q.id === s.id ? s : q)) : [...data.skills, s]
    const entries = data.entries.map((e) =>
      ids.has(e.id) ? { ...e, skillId: s.id, updatedAt: Date.now() } : e,
    )
    if (
      await write(
        { ...data, skills, entries },
        ids.size ? '已移动 ' + ids.size + ' 条记录' : editing ? '技能已更新' : '已添加「' + s.name + '」',
        { undo: ids.size > 0 },
      )
    ) {
      setOverlay(null)
      select(s.id)
      setPage('tree')
      window.scrollTo(0, 0)
    }
  }
  async function saveEntry(next: Journal, e: Entry) {
    const s = next.skills.find((q) => q.id === e.skillId)
    const edited = data.entries.some((item) => item.id === e.id)
    const n = next.entries.filter((note) => note.skillId === s?.id).length
    const message = edited ? '记录已更新' : s ? s.name + ' · 第 ' + n + ' 条记录' : '已保存到待整理'
    if (!(await write(next, message, { link: s && s.archivedAt === null ? s.id : undefined }))) return false
    setOverlay(null)
    if (page === 'day' && (!edited || mode === 'date')) {
      setDate(e.day)
      setMode('date')
    }
    if (s && s.archivedAt === null) select(s.id)
    return true
  }
  const actions: LogActions = {
    open,
    edit: (e) => show({ kind: 'entry', initial: e }),
    split: (e) => show({ kind: 'skill', origin: e }),
    remove: (e) =>
      void write({ ...data, entries: data.entries.filter((q) => q.id !== e.id) }, '记录已删除', {
        undo: true,
      }),
    feature: (s, e) =>
      void updateSkill(
        { ...s, featuredId: s.featuredId === e.id ? null : e.id },
        s.featuredId === e.id ? '已取消代表作' : '已设为代表作',
      ),
  }
  async function start(j: Journal) {
    if (await write(j, '已创建个人空间')) {
      setReady(true)
      select(j.skills[0]?.id ?? null)
      go(j.skills.length ? 'tree' : 'day')
    }
  }
  function trial(enable: boolean) {
    draftStore.current = null
    setDemo(enable)
    setData(enable ? sample : blank())
    setMode('date')
    setDate(today())
    setSearch('')
    select(enable ? sample.lastSkillId : null)
    go('tree')
    setOverlay(null)
  }
  async function readFile(f: File | undefined) {
    if (!f) return
    try {
      show({ kind: 'recover', snapshot: parseBackup(await f.text()) })
    } catch (ex) {
      report(ex)
    }
  }
  function upload() {
    file.current?.click()
  }
  const skillBtn = (
    <button className="btn solid" onClick={() => show({ kind: 'skill' })}>
      <Plus />
      添加技能
    </button>
  )
  function modal() {
    if (!overlay) return null
    let title: string, body: ReactNode
    switch (overlay.kind) {
      case 'entry':
        title = overlay.initial ? '编辑记录' : '记一笔'
        body = (
          <EntryForm
            compact
            data={data}
            busy={busy}
            onSave={saveEntry}
            initial={overlay.initial}
            defaultSkill={overlay.id}
            onCancel={() => show(null)}
          />
        )
        break
      case 'skill':
        title = overlay.origin ? '单独练这个' : overlay.item ? '编辑技能' : '添加技能'
        body = (
          <SkillEditor
            data={data}
            item={overlay.item}
            origin={overlay.origin}
            busy={busy}
            submit={saveSkill}
          />
        )
        break
      case 'goal':
        title = '当前目标'
        body = (
          <GoalForm
            value={data.goal}
            busy={busy}
            save={async (goal) => {
              if (await write({ ...data, goal }, '目标已更新')) setOverlay(null)
            }}
          />
        )
        break
      case 'archive':
        title = '技能归档'
        body = (
          <div className="stack">
            <p className="muted">归档后，技能会从树上收起。已有记录和回顾仍会保留。</p>
            {archived.length ? (
              archived.map((s) => (
                <div className="row between" key={s.id}>
                  <span>
                    {s.group} · {s.name}
                  </span>
                  <button
                    className="btn"
                    disabled={busy}
                    onClick={async () => {
                      if (await updateSkill({ ...s, archivedAt: null }, '技能已恢复')) {
                        setOverlay(null)
                        select(s.id)
                        setPage('tree')
                      }
                    }}
                  >
                    <ArchiveRestore />
                    恢复
                  </button>
                </div>
              ))
            ) : (
              <Empty>暂无归档技能</Empty>
            )}
          </div>
        )
        break
      case 'settings':
        title = '数据与备份'
        body = (
          <div className="stack">
            <div className="inset">
              <strong className="row">
                <HardDrive size={17} />
                仅保存在本机浏览器
              </strong>
              <p>
                已保存 {data.skills.length} 项技能，{data.entries.length}{' '}
                条学习记录。清理浏览器数据、换设备或更换浏览器前，请先导出备份。
              </p>
            </div>
            <button className="btn solid" onClick={() => download(data)}>
              <Download />
              导出 JSON 备份
            </button>
            <button className="btn" onClick={upload}>
              <Upload />
              导入备份
            </button>
            {previous && (
              <button className="link" onClick={() => show({ kind: 'recover', snapshot: previous })}>
                <Undo2 size={16} />
                恢复到上次导入前
              </button>
            )}
            <p className="hint">备份包含技能、练习正文和作品网址，不包含外部作品文件。请妥善保管。</p>
          </div>
        )
        break
      case 'recover': {
        const snap = overlay.snapshot
        title = '确认恢复备份'
        body = (
          <div className="stack">
            <div className="inset">
              备份中有 {snap.skills.length} 项技能和 {snap.entries.length} 条学习记录。
            </div>
            <p>
              {ready
                ? '将替换当前的 ' +
                  data.skills.length +
                  ' 项技能和 ' +
                  data.entries.length +
                  ' 条记录。替换前会在本地保留当前数据的快照，可在备份设置中恢复。'
                : '将从这份备份创建你的个人空间。'}
            </p>
            <div className="row right">
              <button className="btn" onClick={() => show(null)}>
                取消
              </button>
              <button
                className="btn solid"
                disabled={busy}
                onClick={async () => {
                  if (await write(snap, '已恢复备份', { replace: true })) {
                    draftStore.current = null
                    setReady(true)
                    setOverlay(null)
                    setPage('tree')
                    select(snap.lastSkillId)
                    setMode('date')
                    setDate(today())
                    setRemount((x) => x + 1)
                  }
                }}
              >
                {ready ? '备份并替换' : '恢复备份'}
              </button>
            </div>
          </div>
        )
        break
      }
    }
    return (
      <Dialog key={overlay.kind} title={title} close={() => show(null)} busy={busy}>
        {body}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </Dialog>
    )
  }
  const goal = (
    <button className="goal" onClick={() => show({ kind: 'goal' })}>
      <Flag size={16} />
      {data.goal || '设置一个想完成的目标'}
      <Pencil size={14} />
    </button>
  )
  return (
    <>
      <input
        type="file"
        accept=".json,application/json"
        ref={file}
        hidden
        onChange={(e) => {
          void readFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <header className="top">
        <div className="shell bar">
          <Brand />
          {current && (
            <nav aria-label="主要功能">
              {pages.map(([p, title, Icon]) => (
                <button key={p} onClick={() => go(p)} aria-current={p === page ? 'page' : undefined}>
                  <Icon size={18} />
                  {title}
                </button>
              ))}
            </nav>
          )}
          <div className="row tools">
            {!current ? (
              <>
                <button className="link" onClick={upload}>
                  <Upload size={16} />
                  导入备份
                </button>
                <button className="btn" onClick={() => trial(true)}>
                  体验示例 <ArrowUpRight />
                </button>
              </>
            ) : (
              <>
                {demo ? (
                  <button className="link" onClick={() => trial(false)}>
                    退出示例
                  </button>
                ) : (
                  <button
                    className="ib"
                    title="数据与备份"
                    aria-label="数据与备份"
                    onClick={() => show({ kind: 'settings' })}
                  >
                    <Settings2 size={20} />
                  </button>
                )}
                <button
                  className="btn solid"
                  onClick={() => practice(page === 'tree' ? active?.id : undefined)}
                >
                  <Plus />
                  记一笔
                </button>
              </>
            )}
          </div>
        </div>
      </header>
      <main className={'shell ' + (current ? 'content' : 'welcome')} key={remount}>
        {!current ? (
          <Start sample={sample} start={start} busy={busy} />
        ) : (
          <>
            {demo && (
              <div className="demo row between">
                <span>示例体验 · 修改仅在本次体验中保留</span>
                <button className="link" onClick={() => trial(false)}>
                  创建我的技能树 <ArrowRight size={15} />
                </button>
              </div>
            )}
            {page === 'tree' && (
              <>
                <header className="page-head">
                  <div>
                    <h1>我的技能树</h1>
                    {goal}
                  </div>
                  <div className="row">
                    <button className="btn" onClick={() => show({ kind: 'archive' })}>
                      <Archive />
                      归档{archived.length ? ' · ' + archived.length : ''}
                    </button>
                    {skillBtn}
                  </div>
                </header>
                {active ? (
                  <div className="columns tree-layout">
                    <Tree data={data} active={active.id} choose={open} />
                    <aside className="card side" ref={aside}>
                      <div className="row between">
                        <span className="row group-name">
                          <GroupIcon name={active.group} />
                          {active.group}
                        </span>
                        <div className="row tight">
                          <button
                            className="ib"
                            title="编辑技能"
                            aria-label="编辑技能"
                            onClick={() => show({ kind: 'skill', item: active })}
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            className="ib"
                            title="归档技能"
                            aria-label="归档技能"
                            onClick={() =>
                              void updateSkill({ ...active, archivedAt: Date.now() }, '已移至归档', true)
                            }
                          >
                            <Archive size={16} />
                          </button>
                        </div>
                      </div>
                      <div className="row between wrap">
                        <h2>{active.name}</h2>
                        <Status data={data} id={active.id} />
                      </div>
                      <div className="metrics">
                        <div>
                          <b>{totals.count}</b> 条<p>主练记录</p>
                        </div>
                        <div>
                          {totals.unknown && totals.unknown === totals.count ? (
                            <b>未计时</b>
                          ) : (
                            <>
                              <b>{totals.minutes}</b> 分钟
                            </>
                          )}
                          <p>累计时长{totals.unknown ? ' · ' + totals.unknown + ' 条未计时' : ''}</p>
                        </div>
                      </div>
                      {active.next && (
                        <div className="inset">
                          <strong>下次练习</strong>
                          <p>{active.next}</p>
                        </div>
                      )}
                      <button className="btn solid full" onClick={() => practice(active.id)}>
                        <Plus />
                        {active.next ? '继续练' : '记录这项技能'}
                      </button>
                      <button
                        className="link full"
                        onClick={() =>
                          void updateSkill(
                            { ...active, masteredAt: active.masteredAt === null ? Date.now() : null },
                            active.masteredAt === null ? '已确认能独立做' : '已撤回自评',
                          )
                        }
                      >
                        {active.masteredAt === null ? (
                          <>
                            <CircleCheck size={17} />
                            标为能独立做
                          </>
                        ) : (
                          <>
                            <Undo2 size={15} />
                            撤回独立自评
                          </>
                        )}
                      </button>
                      {picked && (
                        <div className="inset gold">
                          <strong>代表作</strong>
                          <p>{picked.body}</p>
                        </div>
                      )}
                      <h3 className="divider">练习记录</h3>
                      {notes.length ? (
                        <LogList
                          key={active.id}
                          data={data}
                          entries={notes}
                          actions={actions}
                          scope={active.id}
                        />
                      ) : (
                        <Empty>为「{active.name}」记下第一次练习吧。</Empty>
                      )}
                    </aside>
                  </div>
                ) : (
                  <div className="card">
                    <Empty>
                      <h2>从一个想学的技能开始</h2>
                      <p>可以直接添加技能，也可以从「今天」的记录里建立新分支。</p>
                      {skillBtn}
                    </Empty>
                  </div>
                )}
              </>
            )}
            {page === 'day' && (
              <>
                <header className="page-head">
                  <div>
                    <h1>今天</h1>
                    <p className="muted">
                      {dateLabel(now)} · 星期{'日一二三四五六'[new Date(now + 'T12:00:00').getDay()]}
                    </p>
                  </div>
                  {goal}
                </header>
                <div className="columns day-layout">
                  <div className="stack">
                    <section className="card">
                      <h2 className="section-title">记一笔</h2>
                      <EntryForm data={data} busy={busy} onSave={saveEntry} draftStore={draftStore} />
                    </section>
                    <section className="card">
                      <div className="row between wrap">
                        <h2 className="section-title">学习记录</h2>
                        <div className="tabs">
                          {(
                            [
                              ['date', '按天'],
                              ['loose', '待整理' + (loose.length ? ' ' + loose.length : '')],
                              ['all', '全部'],
                            ] as const
                          ).map(([k, v]) => (
                            <button key={k} aria-pressed={mode === k} onClick={() => setMode(k)}>
                              {v}
                            </button>
                          ))}
                        </div>
                      </div>
                      {mode === 'date' && (
                        <div className="row date-row wrap">
                          <button
                            className="ib"
                            aria-label="前一天"
                            onClick={() => setDate(shiftDay(date, -1))}
                          >
                            <ChevronLeft size={16} />
                          </button>
                          <input
                            aria-label="查看记录日期"
                            type="date"
                            max={now}
                            value={date}
                            onChange={(e) => {
                              const d = e.target.value
                              if (d && d <= now && d > '0000-12-31') setDate(d)
                            }}
                          />
                          <button
                            className="ib"
                            aria-label="后一天"
                            disabled={date >= now}
                            onClick={() => setDate(shiftDay(date, 1))}
                          >
                            <ChevronRight size={16} />
                          </button>
                          {date !== now && (
                            <button className="link" onClick={() => setDate(now)}>
                              回今天
                            </button>
                          )}
                        </div>
                      )}
                      {mode === 'all' && (
                        <label className="field search">
                          <input
                            type="search"
                            aria-label="搜索记录"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="搜索学习内容或技能"
                          />
                        </label>
                      )}
                      {list.length ? (
                        <>
                          <p className="hint">
                            {count.count} 条记录{count.minutes ? ' · ' + count.minutes + ' 分钟' : ''}
                            {count.unknown ? ' · ' + count.unknown + ' 条未计时' : ''}
                          </p>
                          <LogList data={data} actions={actions} entries={list} />
                        </>
                      ) : (
                        <Empty>
                          {mode === 'date'
                            ? '这天还没有记录'
                            : mode === 'loose'
                              ? '所有记录都已整理'
                              : '没有匹配的记录'}
                        </Empty>
                      )}
                    </section>
                  </div>
                  <aside className="stack">
                    <section className="card daily">
                      <div className="row">
                        <Leaf size={18} />
                        今日学习
                      </div>
                      <h2>
                        {dayTotals.count} 条记录
                        {dayTotals.minutes ? ' · ' + dayTotals.minutes + ' 分钟' : ''}
                      </h2>
                      {!!dayTotals.unknown && <small>其中 {dayTotals.unknown} 条未计时</small>}
                      <button className="link" onClick={() => go('review')}>
                        查看每周回顾 <ArrowRight size={16} />
                      </button>
                    </section>
                    <section className="card stack">
                      <h2 className="section-title">继续练习</h2>
                      {pending.length ? (
                        pending.map((s) => (
                          <button key={s.id} className="plan" onClick={() => practice(s.id)}>
                            <span>
                              <strong>{s.name}</strong>
                              {s.next}
                            </span>
                            <ChevronRight size={18} />
                          </button>
                        ))
                      ) : (
                        <p className="muted">
                          记录时展开「更多」，写下下次准备练什么，再回来就能从这里接着练。
                        </p>
                      )}
                      <button className="link" onClick={() => go('tree')}>
                        <Sprout size={17} />
                        我的技能树 <ArrowRight size={15} />
                      </button>
                    </section>
                  </aside>
                </div>
              </>
            )}
            {page === 'review' && (
              <Review
                data={data}
                busy={busy}
                onOpen={open}
                onEdit={actions.edit}
                onPractice={practice}
                onUpdate={updateSkill}
              />
            )}
          </>
        )}
        <footer>
          <Database size={13} />
          {demo ? '示例数据仅供体验' : '数据仅保存在当前浏览器'}
          {current && !demo && (
            <button className="link" onClick={() => show({ kind: 'settings' })}>
              备份与恢复
            </button>
          )}
        </footer>
      </main>
      {modal()}
      {!overlay && error && (
        <div className="toast warning" role="alert">
          {error}
          <button aria-label="关闭提示" onClick={() => setError('')}>
            <X size={16} />
          </button>
        </div>
      )}
      {!overlay && notice && (
        <div className="toast" role="status">
          <Check size={17} />
          <span>{notice.message}</span>
          {notice.undo && (
            <button disabled={busy} onClick={() => void write(notice.undo!, '已撤销')}>
              撤销
            </button>
          )}
          {notice.link && <button onClick={() => open(notice.link!)}>查看技能</button>}
          <button aria-label="关闭提示" onClick={() => setNotice(null)}>
            <X size={15} />
          </button>
        </div>
      )}
    </>
  )
}
const root = createRoot(document.getElementById('root')!)
loadJournal()
  .then((snapshot) => root.render(<App snapshot={snapshot} />))
  .catch(() =>
    root.render(
      <div className="shell card stack">
        <Brand />
        <h1>无法打开本地存储</h1>
        <p>请允许浏览器使用站点数据，再重新加载。建议使用普通模式的 Chrome 或 Edge。</p>
        <button className="btn" onClick={() => location.reload()}>
          重新加载
        </button>
      </div>,
    ),
  )
