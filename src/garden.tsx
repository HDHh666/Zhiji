import { useLayoutEffect, useRef, useState } from 'react'
import {
  Camera,
  Check,
  ChevronDown,
  Clapperboard,
  CodeXml,
  FolderOpen,
  GraduationCap,
  Languages,
  Music,
  Palette,
  Sprout,
  Dumbbell,
  Box,
  PenTool,
  Leaf,
} from 'lucide-react'
import { blank, level, shiftDay, today, uid, type Journal, type Skill } from './model'

export const labels = { want: '想学', learning: '学习中', mastered: '能独立做' }
export function Mark({ kind }: { kind: keyof typeof labels }) {
  return (
    <span className={'mark ' + kind} aria-hidden>
      {kind === 'mastered' && <Check size={12} strokeWidth={3} />}
    </span>
  )
}
export function Status({ data, id }: { data: Journal; id: string }) {
  const k = level(data, id)
  return (
    <span className="status">
      <Mark kind={k} />
      {labels[k]}
    </span>
  )
}
export function newSkill(name: string, group: string, mastered = false): Skill {
  return {
    id: uid(),
    name,
    group: group.trim() || '其他',
    masteredAt: mastered ? Date.now() : null,
    featuredId: null,
    next: '',
    archivedAt: null,
  }
}
const matches = [
  ['摄影', /构图|调色|照片|摄影|拍照|单反|相机/],
  ['视频剪辑', /剪辑|剪映|视频|分镜|字幕|声音衔接|影视|粗剪|达芬奇/],
  ['语言', /英语|法语|日语|韩语|语法|口语|单词|外语|雅思|德语|西班牙语/],
  [
    '软件开发',
    /编程|代码|开发|数据库|前端|后端|python|java|sql|react|html|软件|人工智能|机器学习|^ai$|^c\+\+$/i,
  ],
  ['工程设计', /建模|solidworks|cad|机械|打印|电路|单片机/i],
  ['艺术设计', /画|素描|插图|绘|设计|平面|ps$|figma|sketch/i],
  ['音乐', /琴|吉他|歌|唱|声乐|作曲|乐理|编曲/],
  ['运动', /健身|球|跑步|力量|游泳|瑜伽|骑行/],
  ['写作', /作文|写作|文案|小说|故事/],
] as const
export function guess(name: string) {
  if (name === '摄影' || name === '视频剪辑') return '影像创作'
  if (name === '写作') return '文字表达'
  if (name === '音乐') return '艺术'
  if (name === '软件开发') return '计算机'
  return matches.find(([, r]) => r.test(name))?.[0] || '其他'
}
export function GroupIcon({ name }: { name: string }) {
  const icons: Record<string, typeof Camera> = {
    摄影: Camera,
    影像创作: Camera,
    视频剪辑: Clapperboard,
    语言: Languages,
    软件开发: CodeXml,
    工程设计: Box,
    艺术设计: Palette,
    音乐: Music,
    运动: Dumbbell,
    写作: PenTool,
    文字表达: PenTool,
    其他: FolderOpen,
  }
  const Icon = Object.hasOwn(icons, name) ? icons[name] : GraduationCap
  return <Icon size={18} />
}
export function example() {
  const j = blank()
  j.goal = '用自己拍的素材，剪一支 60 秒旅行短片'
  j.skills = ['构图', '照片调色', '素材粗剪', '声音衔接', '字幕排版', '英语口语', '旅行词汇'].map((n, i) =>
    newSkill(n, i < 2 ? '摄影' : i < 5 ? '视频剪辑' : '语言', i < 2),
  )
  j.skills[3].next = '试着用脚步声连接两个镜头'
  j.lastSkillId = j.skills[3].id
  function add(i: number, ago: number, mins: number, body: string) {
    const stamp = Date.now() - ago * 86400000 - 60000 * j.entries.length
    j.entries.push({
      id: uid(),
      body,
      day: shiftDay(today(), -ago),
      minutes: mins,
      skillId: j.skills[i].id,
      related: [],
      url: '',
      createdAt: stamp,
      updatedAt: stamp,
    })
  }
  add(3, 0, 20, '让海浪声提前 1 秒响起，转场更自然。')
  add(5, 0, 15, '跟读了在酒店办理入住的对话，练习连读。')
  add(2, 1, 35, '跟着教程，把两分钟的海边素材粗剪到 60 秒。')
  add(3, 2, 25, '试着把现场声音和画面分开剪，发现直接切换有点生硬。')
  add(1, 3, 30, '压低天空高光，找回了云层的细节。')
  add(5, 4, 15, '录了一段英文自我介绍，听回放时发现语速太快。')
  add(0, 6, 20, '用前景的树叶给远处的帆船做了自然的边框。')
  add(2, 8, 40, '学会了把不同机位的素材分轨整理。')
  j.skills[0].featuredId = j.entries[6].id
  return j
}

// Deterministic layered ridgelines and firs. Render once, below the live graph.
function Valley() {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const c = ref.current!.getContext('2d')
    if (!c) return
    const W = 1600,
      H = 410
    let seed = 741
    function rand() {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    c.clearRect(0, 0, W, H)
    const sky = c.createRadialGradient(327, 207, 0, 327, 207, 335)
    sky.addColorStop(0, '#ffd59388')
    sky.addColorStop(1, '#ffecbb00')
    c.fillStyle = sky
    c.fillRect(0, 0, W, H)
    c.fillStyle = '#ffc67c'
    c.beginPath()
    c.arc(327, 207, 55, 0, 7)
    c.fill()
    for (let k = 0; k < 5; k++) {
      const x = 478 + rand() * 195,
        y = 69 + rand() * 64,
        r = 9 + rand() * 7
      c.beginPath()
      c.moveTo(x - r, y - 4)
      c.quadraticCurveTo(x - 4, y - 5, x, y + 1)
      c.quadraticCurveTo(x + 4, y - 5, x + r, y - 5)
      c.lineWidth = 2
      c.strokeStyle = '#678777a8'
      c.stroke()
    }
    const fir = (x: number, y: number, h: number) => {
      c.beginPath()
      c.moveTo(x, y - h)
      for (const d of [-1, 1]) {
        c.moveTo(x, y - h)
        for (let t = 0.12; t <= 1; t += 0.046) {
          const w = (0.07 + rand() * 0.1) * t * h
          c.lineTo(x + d * w, y - h + t * h)
          c.lineTo(x + d * w * 0.45, y - h + (t - 0.035) * h)
        }
        c.lineTo(x, y)
        c.lineTo(x, y - h)
      }
      c.fill()
    }
    const layers = [
      [145, 186, 189, 239, 206, 147, 185, 122, 160, 101, 141, 91, 54],
      [140, 157, 182, 201, 249, 212, 252, 202, 171, 225, 173, 150, 121],
      [181, 192, 227, 230, 263, 303, 261, 295, 259, 240, 210, 200, 145],
      [192, 208, 275, 308, 331, 354, 320, 300, 315, 277, 244, 236, 210],
      [235, 272, 314, 334, 362, 371, 389, 347, 338, 309, 295, 259, 228],
      [285, 357, 369, 410, 435, 465, 430, 411, 405, 391, 355, 305, 282],
    ]
    layers.forEach((points, k) => {
      const heights: number[] = []
      c.fillStyle = ['#d6e7dcb3', '#c4ded0bf', '#aed0bfc2', '#91bdaa', '#669e89', '#3f7f6c'][k]
      let j = 0
      for (let x = 0; x <= W; x++) {
        const t = (x / W) * (points.length - 1),
          i = Math.min(Math.floor(t), points.length - 2)
        j = j * 0.95 + (rand() - 0.5) * 2
        heights.push(
          points[i] +
            (points[i + 1] - points[i]) * (t - i) +
            j +
            4 * Math.sin(x / 21 + k * 1.8) +
            Math.sin(x / 8) * 2,
        )
      }
      c.beginPath()
      c.moveTo(0, H)
      heights.forEach((y, x) => c.lineTo(x, y))
      c.lineTo(W, H)
      c.fill()
      if (k >= 2)
        for (let x = 0; x < W; x += 1 + Math.floor(rand() * (k * 2)))
          fir(x, heights[x] + 6, 7 + rand() * (k - 1) ** 2 * 3.8)
      if (k === 5)
        for (let i = 0; i < 42; i++) {
          const x = i % 2 ? Math.floor(rand() * 190) : W - 1 - Math.floor(rand() * 215)
          c.fillStyle = rand() > 0.4 ? '#397765' : '#285f50'
          fir(x, heights[x] + 42, (65 + rand() * 155) * (1 - Math.min(W - x, x) / 340))
        }
    })
  }, [])
  return <canvas className="valley" width="1600" height="410" ref={ref} aria-hidden />
}

export function Tree({
  data,
  active,
  choose,
  preview = false,
  caption,
}: {
  data: Journal
  active?: string
  choose?: (id: string) => void
  preview?: boolean
  caption?: string
}) {
  const available = data.skills.filter((s) => s.archivedAt === null)
  const groups = [...new Set(available.map((s) => s.group))]
  const [closed, setClosed] = useState<string[]>([])
  const el = useRef<HTMLDivElement>(null)
  const counts = new Map<string, number>()
  for (const e of data.entries) if (e.skillId) counts.set(e.skillId, (counts.get(e.skillId) || 0) + 1)
  useLayoutEffect(() => {
    const root = el.current
    if (!root) return
    const svg = root.querySelector('svg.lines')!
    function redraw() {
      if (!root) return
      const bounds = root.getBoundingClientRect()
      const fragment = document.createDocumentFragment()
      const left = root.querySelector('.me')!
      function connect(a: Element, b: Element, lit: boolean) {
        const p = a.getBoundingClientRect(),
          q = b.getBoundingClientRect()
        const x = p.right - bounds.left - 1,
          y = p.top + p.height / 2 - bounds.top
        const u = q.left - bounds.left + 1,
          v = q.top + q.height / 2 - bounds.top
        const bend = (u - x) * 0.5
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
        path.setAttribute(
          'd',
          'M' + x + ' ' + y + ' C' + (x + bend) + ' ' + y + ',' + (u - bend) + ' ' + v + ',' + u + ' ' + v,
        )
        if (lit) path.setAttribute('class', 'traced')
        fragment.appendChild(path)
      }
      root.querySelectorAll('.twig').forEach((row) => {
        const mid = row.querySelector('.direction')!
        connect(left, mid, !!row.querySelector('.chosen'))
        row.querySelectorAll('.skill-node').forEach((n) => connect(mid, n, n.classList.contains('chosen')))
      })
      svg.replaceChildren(fragment)
    }
    const watch = new ResizeObserver(redraw)
    watch.observe(root)
    root.querySelectorAll('.direction,.skill-node,.twig').forEach((n) => watch.observe(n))
    redraw()
    return () => watch.disconnect()
  })
  return (
    <section className={'garden' + (preview ? ' preview' : '')} aria-label="技能树">
      <Valley />
      <div className="garden-key">
        {caption && <strong>{caption}</strong>}
        {(['want', 'learning', 'mastered'] as const).map((k) => (
          <span key={k}>
            <Mark kind={k} />
            {labels[k]}
          </span>
        ))}
      </div>
      <div className="branches" ref={el}>
        <svg className="lines" aria-hidden="true" />
        <div className="me">
          <Sprout size={24} />我
        </div>
        <div className="twigs">
          {groups.map((g) => {
            const list = available.filter((s) => s.group === g)
            const hidden = closed.includes(g)
            const label = (
              <>
                <GroupIcon name={g} />
                <span>{g}</span>
              </>
            )
            return (
              <div className="twig" key={g}>
                {preview ? (
                  <div className="direction">{label}</div>
                ) : (
                  <button
                    type="button"
                    className="direction"
                    aria-expanded={!hidden}
                    onClick={() => setClosed(hidden ? closed.filter((n) => n !== g) : [...closed, g])}
                  >
                    {label}
                    <ChevronDown size={14} className={hidden ? 'turn' : ''} />
                    {hidden && list.length}
                  </button>
                )}
                <div className="leaves">
                  {!hidden &&
                    list.map((s) => {
                      const kind =
                        s.masteredAt !== null ? 'mastered' : counts.has(s.id) ? 'learning' : 'want'
                      const name = (
                        <>
                          <Mark kind={kind} />
                          <span>{s.name}</span>
                          {counts.has(s.id) && <small>{counts.get(s.id)} 条</small>}
                        </>
                      )
                      return preview ? (
                        <div key={s.id} className="skill-node">
                          {name}
                        </div>
                      ) : (
                        <button
                          key={s.id}
                          type="button"
                          aria-label={s.name + '，' + labels[kind]}
                          aria-pressed={s.id === active}
                          className={'skill-node' + (s.id === active ? ' chosen' : '')}
                          onClick={() => choose?.(s.id)}
                        >
                          {name}
                        </button>
                      )
                    })}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

export function Brand() {
  return (
    <div className="brand">
      <span>
        <Leaf size={23} strokeWidth={2} />
      </span>
      枝记
    </div>
  )
}
