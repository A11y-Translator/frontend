// 배포 버전의 검사 캡처를 이 브라우저(IndexedDB)에 보관해요.
// 배포 서버(api/scan.ts)는 캡처를 파일로 둘 곳이 없어서 결과 안에 이미지(data:image/jpeg)로 보내 줘요.
// 그대로 검사 기록(localStorage, 5MB 남짓)에 넣으면 금방 꽉 차서 기록이 저장되지 않으므로,
// 이미지는 여기에 두고 기록에는 짧은 주소(shot:<id>)만 남겨요. 화면은 useShotSrc 로 이미지를 꺼내 보여 줘요.
import { useEffect, useState } from 'react'

const DB = 'a11y-translator-shots'
const STORE = 'shots'
const PREFIX = 'shot:'
/** 오래된 캡처부터 지워서 이만큼만 남겨요 (한 번 검사에 최대 10페이지) */
const KEEP = 80

let dbPromise: Promise<IDBDatabase> | null = null
function db() {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  }).catch((e) => {
    dbPromise = null
    throw e
  })
  return dbPromise
}

const done = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = tx.onabort = () => reject(tx.error)
  })

/** data:image/jpeg 캡처를 저장하고 짧은 주소(shot:<id>)를 돌려줘요 */
export async function saveShot(dataUrl: string): Promise<string> {
  const blob = await (await fetch(dataUrl)).blob()
  // 시간 순으로 정렬되는 id — 오래된 것부터 지우기 쉽게
  const id = `${Date.now().toString(36).padStart(10, '0')}-${Math.random().toString(36).slice(2, 8)}`
  const d = await db()
  const tx = d.transaction(STORE, 'readwrite')
  const store = tx.objectStore(STORE)
  store.put(blob, id)
  const keys = store.getAllKeys()
  keys.onsuccess = () => {
    const all = keys.result as string[]
    for (const old of all.slice(0, Math.max(0, all.length - KEEP))) store.delete(old)
  }
  await done(tx)
  return PREFIX + id
}

async function loadShot(id: string): Promise<Blob | undefined> {
  const d = await db()
  return new Promise((resolve, reject) => {
    const req = d.transaction(STORE).objectStore(STORE).get(id)
    req.onsuccess = () => resolve(req.result as Blob | undefined)
    req.onerror = () => reject(req.error)
  })
}

/**
 * 캡처 주소 → <img src> 에 쓸 주소. shot:<id> 면 저장한 이미지를 꺼내요.
 * 꺼내는 중이면 loading, 이미지가 없으면(지워졌으면) src 가 undefined
 */
export function useShotSrc(url: string | undefined): { src?: string; loading: boolean } {
  const stored = url?.startsWith(PREFIX) ? url.slice(PREFIX.length) : undefined
  const [resolved, setResolved] = useState<{ id: string; src?: string }>()

  useEffect(() => {
    if (!stored) return
    let alive = true
    let objectUrl: string | undefined
    loadShot(stored)
      .then((blob) => {
        if (!alive) return
        objectUrl = blob ? URL.createObjectURL(blob) : undefined
        setResolved({ id: stored, src: objectUrl })
      })
      .catch(() => alive && setResolved({ id: stored }))
    return () => {
      alive = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [stored])

  if (!stored) return { src: url, loading: false }
  return resolved?.id === stored ? { src: resolved.src, loading: false } : { loading: true }
}
