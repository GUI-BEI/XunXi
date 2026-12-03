// 查一条评论还在不在（2026-12-03）
//
// 为什么要有它：她在 check 自己刚发的评论时，试了 reply/reply + 主列表前三页都没找到，
//   于是得出"多半被删了"的结论 —— 但实测**评论还在**（state=0 正常可见）。
//   原因是查找方法不对：
//     · `reply/reply` 只查"某条根评论下面的回复"，对根评论自己无效
//     · `main` 的 `next=` 是游标（不是页码），用 next=1/2/3 会反复拿到同一段
//   正确做法是 `seek_rpid=<rpid>`：直接让服务端把列表定位到那条评论附近。
//
// 用法：
//   node bili.mjs check-comment --rpid 322040808177 --bvid BV1iM4y1x7fA
//   node bili.mjs check-comment --rpid <rpid> --aid 913432186
import fs from 'node:fs'
import path from 'node:path'

const HOME = process.env.USERPROFILE || process.env.HOME || '.'
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const argv = process.argv.slice(2)
const opt = {}
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i].startsWith('--')) { opt[argv[i].slice(2)] = argv[i + 1]; i += 1 }
}
const rpid = String(opt.rpid ?? '').trim()
const bvid = String(opt.bvid ?? '').trim()
let aid = Number(opt.aid ?? 0)
if (!rpid) { console.error('用法：check-comment --rpid <rpid> (--bvid BV… | --aid 数字)'); process.exit(2) }

let cred = {}
try { cred = JSON.parse(fs.readFileSync(path.join(HOME, '.bili-ai', 'credentials.json'), 'utf8')) } catch {}
const cookie = `SESSDATA=${cred.sessdata ?? ''}; bili_jct=${cred.bili_jct ?? ''}; buvid3=${cred.buvid3 ?? ''}`
const headers = { 'user-agent': UA, referer: bvid ? `https://www.bilibili.com/video/${bvid}/` : 'https://www.bilibili.com/', cookie }
const get = async (u) => (await fetch(u, { headers })).json()

if (!aid) {
  if (!bvid) { console.error('要么给 --bvid，要么给 --aid'); process.exit(2) }
  const v = await get(`https://api.bilibili.com/x/web-interface/view?bvid=${bvid}`)
  if (v.code !== 0) { console.error('取视频信息失败 code=' + v.code); process.exit(3) }
  aid = v.data.aid
  console.log(`视频：《${v.data.title}》 aid=${aid} · 总评论 ${v.data.stat.reply}`)
}

const STATE = {
  0: '正常（可见）',
  1: '被折叠',
  2: '已删除',
  5: '被系统处理',
  6: '审核中（只有自己能看到）',
  7: '已隐藏',
}

// ① 定位：seek_rpid（正确姿势）
const r1 = await get(`https://api.bilibili.com/x/v2/reply/main?type=1&oid=${aid}&mode=3&seek_rpid=${rpid}&ps=30`)
const list = r1.data?.replies ?? []
const hit = list.find((x) => String(x.rpid) === rpid)
console.log(`\n[seek_rpid] code=${r1.code} · 拿到 ${list.length} 条 · 命中：${hit ? '是' : '否'}`)
if (hit) {
  console.log(`  rpid=${hit.rpid} · state=${hit.state}（${STATE[hit.state] ?? '未知状态'}）`)
  console.log(`  内容：${JSON.stringify(String(hit.content?.message ?? '')).slice(0, 160)}`)
  console.log(`  发出时间：${new Date(Number(hit.ctime) * 1000).toLocaleString()}`)
  console.log(`  点赞 ${hit.like ?? 0} · 回复 ${hit.rcount ?? 0}`)
}

// ② 兜底：它是不是"某条根评论下的回复"？拿 --root 才能查
if (!hit && opt.root) {
  const r2 = await get(`https://api.bilibili.com/x/v2/reply/reply?type=1&oid=${aid}&root=${opt.root}&ps=30&pn=1`)
  const sub = (r2.data?.replies ?? []).find((x) => String(x.rpid) === rpid)
  console.log(`\n[reply/reply root=${opt.root}] code=${r2.code} · 命中：${sub ? '是' : '否'}`)
  if (sub) console.log(`  state=${sub.state}（${STATE[sub.state] ?? '未知'}）· ${JSON.stringify(String(sub.content?.message ?? '')).slice(0, 120)}`)
}

if (!hit) {
  console.log('\n结论：用 seek_rpid 也没定位到 —— 再考虑"被删/审核中"。')
  console.log('（提示：`main` 的 next= 是游标不是页码；reply/reply 只查某条根评论下的回复）')
}
