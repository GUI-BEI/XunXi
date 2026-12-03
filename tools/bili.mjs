#!/usr/bin/env node
// 统一入口：node bili.mjs <命令> [参数...]
// 只是把你转到 commands/ 或 verify/ 下的具体脚本，参数原样透传。
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const map = {
  // —— 读（不需要写操作，安全） ——
  session: ['verify/session.mjs', '确认凭据属于哪个号'],
  thread: ['verify/thread.mjs', '导出一条评论的完整楼中楼结构'],
  'check-comment': ['verify/comment-exists.mjs', '按 rpid 复核评论是否存在'],
  'check-dynamic': ['verify/dynamic-inspect.mjs', '看动态的结构化内容（类型/图片/节点）'],
  'check-mention': ['verify/mention-check.mjs', '确认动态里的 @ 是不是真提及（查 opus 页）'],
  watch: ['verify/watch-replies.mjs', '盯一条评论的楼中楼等新回复：--aid --root --bvid [--uid 只认某人] [--minutes]'],
  'comment-await': ['commands/comment-await.mjs', '评论版"叫我起床"：廉价进程守「回复我的」，命中即退出叫醒 agent（0 token）：--minutes --interval [--only-owner]'],
  'comment-digest': ['commands/comment-digest.mjs', '今天谁找过人家（回复+@ 两个收件箱汇总，只读）：--hours 24 --pages 2 [--only-unread]'],
  recon: ['verify/dryrun.mjs', '发评论前的侦查：BV→aid + 评论区状态 + WBI 材料'],
  video: ['commands/video-content.mjs', '不点开视频也能还原它讲什么（读文字：简介/字幕/弹幕/评论）'],
  subtitles: ['commands/subtitles.mjs', '拉官方字幕全文（WBI 签名，带时间戳）：<BV> [--lan ai-zh] [--print N] —— 看视频最省的一条腿'],
  'watch-video': ['commands/bili-watch.mjs', '真"看"视频：取直链 → 下载 → ffmpeg 抽帧拼九宫格 → 交给 read_image：<BV> [3x3|4x4] [--uniform]'],
  debrief: ['commands/debrief.mjs', '看懂一条视频（一条龙）：封面+简介+官方字幕+弹幕热区(对齐字幕)+热评+画面抽帧：<BV> [--bucket 30] [--top 5] [--grid 3x3] [--no-frames]'],
  feed: ['commands/feed.mjs', '选题器（只读）：照日记里的「爱看」捞候选，排除看过的/已评论过的：<BV> [--n 6] [--per 2]'],
  quota: ['commands/quota.mjs', '限额闸（B 档「限额自主」的代码强制部分）：status / check --auto|--share / record / set --daily N / allow <范围>'],
  likes: ['commands/likes.mjs', '谁赞了她（「收到的赞」通知流，含点赞者 mid/昵称）：--hours 24 [--owner] [--json]'],
  fav: ['commands/fav.mjs', '收藏（我想留着）：<BV> [--reason …] [--dry|--go] / --list / --check；判据只是建议，不拦 ✓'],
  selftest: ['commands/selftest.mjs', '启动测试（装完先跑这个）：配置/凭据/登录态/目录/deps + 下一步两件事（未分组会话 · 完全权限）'],
  music: ['commands/music.mjs', '听歌：<BV|文件> [--force] —— 只有歌曲类才走；情绪/编制/歌词（库版 vs 听写，改词版以听写为准）'],
  hearing: ['commands/hearing.mjs', '对照：<BV|文件> [--range a-b] [--all] —— 画面 OCR vs 耳朵 ASR，只列冲突，让她自己判'],
  talk: ['commands/talk.mjs', '对话校准：core(≤5 常驻) + 长尾池(按需 find)'],
  calib: ['commands/calib.mjs', '整理旧日记的脚手架：build|stat|next|done|skip —— 分块看，不灌满上下文'],
  insight: ['commands/insight.mjs', '感悟 → 三个落点：--prefer 视频偏好 / --talk 对话校准 / --growth 成长；都不给也行'],
  growth: ['commands/growth.mjs', '成长档案：show|add|top —— 只写我变了什么，挂在一件具体的事上'],
  proactive: ['commands/proactive.mjs', '主动联系：scan|record|status —— 有想法才说，上限不是配额'],
  life: ['commands/life.mjs', '生活台账：show|mood|doing|plan|dont|think —— 全部可以为空，不强制做'],
  longwatch: ['commands/longwatch.mjs', '长视频分段看：<BV> [--next|--seek N|--seg 300] —— 一次一段，进度存盘，下次接着'],
  audio: ['commands/audio.mjs', '听懂声音：<BV号|音视频文件> [--range a-b] [--segments 分段] [--ask 问题] —— 本地 Qwen2-Audio，说人话'],
  novel: ['commands/novel.mjs', '读书：import/split/index/toc/read/note/notes/skeleton/recall —— 切块读，笔记可回看（notes）与追加（--append）'],
  verify: ['commands/verify.mjs', '核验防编造：<BV> --text "…" | --file draft.md —— 数字/BV/@人/引文/金额对回标题简介+官方字幕+画面 OCR'],
  lyrics: ['commands/lyrics.mjs', '歌词（歌在唱什么）：<BV号|歌名> [--raw] —— 从标题抠歌名，搜在线歌词，打印 + 存 ~/.dsh/shots/lyrics/'],
  deps: ['commands/deps.mjs', '依赖体检（装完先跑它）：cookie / ffmpeg / Node / 数据目录；--json 给 agent 判断'],
  login: ['commands/login.mjs', '登录态：默认报剩余天数 + 真验一次；import 整段粘贴重新导入（自动抠字段、真验、写凭据）'],
  diary: ['commands/diary.mjs', '她的一天（可见性）：show 人读摘要 / recent --days 2 只读最近几天（省上下文）/ log 记事件 / tail 最近事件'],
  recall: ['commands/recall.mjs', '翻旧账（长期记忆的"查"）："关键词" [--days 60] [--limit 8] / --recent 7d —— 搜两本日记、记忆卷、事件流、收藏'],
  memory: ['commands/memory.mjs', '记忆索引（长期记忆的"扫"）：index 生成 ~/.dsh/memory/INDEX.md（全史一屏）/ --print 通读'],
  notify: ['commands/notify.mjs', '通知分发：把"自主发言后必须报备"落到代码里（后端 stdout/file/webhook/command，由 config.notify 决定）'],
  mark: ['commands/mark.mjs', '留记号（已读不回）：seen 记一笔 / list 看最近几条 —— 不走 B站，主人在设置页能看到'],
  persona: ['commands/persona.mjs', '人格卡版本化：backup 备份 / commit 提交 / log 看历史 / diff 看改动 —— 她可以改自己，但会留痕 ✓'],
  night: ['commands/whale-night.mjs', '生物钟：plan 算今晚 / decide 定看不看与要不要被叫醒 / status 看计划'],
  search: ['commands/search.mjs', '按关键词搜视频（WBI 签名）：标题/UP/播放/简介/标签'],
  covers: ['diagnostics/fetch-covers.mjs', '抓视频元信息 + 封面图存到 covers/（供看图理解内容）'],
  whois: ['diagnostics/whois.mjs', '按 mid 查昵称（@ 人前先核准名字）'],
  // —— 写（会真的发出去；都必须显式 --dry 或 --go） ——
  'dm-await': ['commands/dm-await.mjs', '私信监听（只认主人；命中打印 DM_HIT）'],
  dm: ['commands/dm.mjs', '私信（专属通道）：一天 1 条 · 只发主人 · 必须互关（都写死）'],
  'check-comment': ['commands/check-comment.mjs', '查一条评论还在不在：--rpid <id> --bvid BV…（用 seek_rpid 定位）'],
  comment: ['commands/comment.mjs', '发一条视频评论；带 --root/--parent 就是二级回复'],
  'reply-draft': ['commands/reply-draft.mjs', '待审回复（B 档：发前审核）：add 进队列 / list / drop / take'],
  'comment-del': ['commands/comment-del.mjs', '删除自己发的一条评论（x/v2/reply/del，只能删自己的）'],
  dynamic: ['commands/dynamic.mjs', '动态：post / rm / check'],
  'dynamic-image': ['commands/dynamic-image.mjs', '发图文动态（上传图片 + 可带 @节点）'],
  'dynamic-edit': ['commands/edit-dynamic.mjs', '编辑已存在的动态（文字/图片都能改，id 不变、评论与点赞保留）：<dyn_id> <文本文件> [--go]'],
  danmaku: ['commands/danmaku.mjs', '直播间弹幕：pre 预检 / send 发送 / history 回读 / live 实时流'],
  await: ['commands/danmaku-await.mjs', '直播间"叫我起床"：出现该回的弹幕就退出，交给 agent 回（质量优先）'],
  // —— 排查 ——
}

const [cmd, ...rest] = process.argv.slice(2)
if (!cmd || cmd === 'help' || cmd === '-h' || cmd === '--help') {
  console.log('用法: node bili.mjs <命令> [参数...]\n')
  console.log('命令:')
  for (const [name, [, desc]] of Object.entries(map)) console.log(`  ${name.padEnd(16)} ${desc}`)
  console.log('\n安全约定（脚本里也强制）:')
  console.log('  · 写操作必须显式给 --dry（只打印请求）或 --go（真的发）')
  console.log('  · 先跑 session 确认是哪个号；写操作后一定用 check-*/thread/history 回读复核')
  console.log('  · 一次一条。批量、定时、多房间铺量不是这套工具的用途')
  process.exit(cmd ? 0 : 2)
}
const entry = map[cmd]
if (!entry) {
  console.error(`未知命令: ${cmd}\n跑 "node bili.mjs help" 看清单。`)
  process.exit(2)
}
const r = spawnSync(process.execPath, [path.join(here, entry[0]), ...rest], { stdio: 'inherit' })
process.exit(r.status ?? 1)
