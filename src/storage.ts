import Dexie from 'dexie'
import { normalize, type Journal } from './model'

type Snapshot = { data: Journal; rev: number }
const db = new Dexie('zhiji-journal')
db.version(1).stores({ snapshots: '' })
const snapshots = db.table<Snapshot, 'current' | 'previous'>('snapshots')

export async function loadJournal(): Promise<Snapshot | null> {
  return (await snapshots.get('current')) ?? null
}

export async function loadPrevious(): Promise<Journal | null> {
  return (await snapshots.get('previous'))?.data ?? null
}

export async function saveJournal(
  data: Journal,
  expectedRev: number,
  keepPrevious = false,
): Promise<number> {
  const next = normalize(data)
  // Checking the revision inside this read/write transaction prevents two tabs
  // that loaded the same snapshot from silently overwriting each other.
  return db.transaction('rw', snapshots, async () => {
    const current = await snapshots.get('current')
    if ((current?.rev ?? 0) !== expectedRev) {
      throw new Error('其他页面已更新数据。请先复制未保存的内容，刷新后再试。')
    }
    if (keepPrevious && current) await snapshots.put(current, 'previous')
    const rev = expectedRev + 1
    await snapshots.put({ data: next, rev }, 'current')
    return rev
  })
}
