// 凭据补全（2026-11-28）：buvid3 空了就自动从 B站 拿一个并写回
//
// 背景：comment / dm / danmaku 这些写操作要求 cookie 里有 buvid3；
//   而 credentials.json 里的 buvid3 可能是空的（换号/手动填的时候容易漏）→
//   报 "credentials file is missing values for: buvid3" 就发不出去。
//   buvid3 只是设备标识，不是身份凭据，自动补没有副作用。
import fs from 'node:fs'
import path from 'node:path'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
export const credPath = () => path.join(process.env.USERPROFILE || process.env.HOME || '.', '.bili-ai', 'credentials.json')

export function readCred() {
  try { return JSON.parse(fs.readFileSync(credPath(), 'utf8')) } catch { return {} }
}

/** 拿一个 buvid3（b_3）；已存在就直接返回 */
export async function ensureBuvid3(cred = readCred()) {
  const cur = String(cred.buvid3 ?? '').trim()
  if (cur) return cur
  const r = await fetch('https://api.bilibili.com/x/frontend/finger/spi', {
    headers: { 'user-agent': UA, referer: 'https://www.bilibili.com/' },
  })
  const j = await r.json()
  const v = String(j?.data?.b_3 ?? '').trim()
  if (!v) throw new Error('拿不到 buvid3（spi 返回空）')
  // 写回，下次不再麻烦
  try {
    const next = { ...cred, buvid3: v }
    fs.mkdirSync(path.dirname(credPath()), { recursive: true })
    fs.writeFileSync(credPath(), JSON.stringify(next, null, 2) + '\n', 'utf8')
  } catch { /* 写不进去也照样能用 */ }
  return v
}
