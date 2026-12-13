import { blank, shiftDay, today, uid, type Skill, type Entry } from './model'

export const labels = { want: '想学', learning: '学习中', mastered: '能独立做' }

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
    /编程|代码|开发|数据库|前端|后端|python|java|sql|react|vue|spring|html|软件|人工智能|机器学习|^ai$|^c\+\+$/i,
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
