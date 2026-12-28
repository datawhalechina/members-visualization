import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { defineLoader } from 'vitepress'
import { inferRepoTrack } from '../stats/trackRules.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.resolve(__dirname, '../../../public/data')

function readJsonSafe(relPath, fallback = null) {
  const full = path.join(DATA_DIR, relPath)
  if (!existsSync(full)) return fallback
  try {
    return JSON.parse(readFileSync(full, 'utf-8'))
  } catch {
    return fallback
  }
}

function parseListField(val) {
  if (Array.isArray(val)) return val.map(s => String(s).trim()).filter(Boolean)
  return String(val || '')
    .trim()
    .replace(/^"|"$/g, '')
    .split(';')
    .map(s => s.trim())
    .filter(Boolean)
}

function compareMonth(a, b) {
  const [ay, am] = String(a).split('-').map(Number)
  const [by, bm] = String(b).split('-').map(Number)
  return (ay || 0) - (by || 0) || (am || 0) - (bm || 0)
}

export function buildProjectCatalogData() {
  const rawMembers = readJsonSafe('members.json', [])
  const commitsWeekly = readJsonSafe('commits_weekly.json', {})
  const repoList = readJsonSafe('datawhalechina/organization/repo_list.json', [])

  // 1. Gather per-repo contributor details from members.json
  const repoContribs = new Map() // repoLower -> { contributors: [], domainVotes: Map }
  for (const raw of rawMembers) {
    const id = String(raw.id || '').trim()
    if (!id) continue
    const name = raw.name && !['null', 'None', 'undefined'].includes(String(raw.name).trim())
      ? String(raw.name).trim().replace(/^"|"$/g, '')
      : id
    const avatar = String(raw.avatar || '').trim()
    const domains = parseListField(raw.domain)
    const repos = parseListField(raw.repositories)
    const rc = (raw.repo_contributions && typeof raw.repo_contributions === 'object')
      ? raw.repo_contributions
      : {}

    const entries = Object.entries(rc)
    if (entries.length > 0) {
      for (const [rName, cntRaw] of entries) {
        const lower = String(rName).trim().toLowerCase()
        const count = Number(cntRaw) || 0
        if (!lower || count <= 0) continue
        if (!repoContribs.has(lower)) {
          repoContribs.set(lower, { contributors: [], domainVotes: new Map() })
        }
        const entry = repoContribs.get(lower)
        entry.contributors.push({ id, name, avatar, count })
        const w = Math.log2(count + 1)
        for (const d of domains) entry.domainVotes.set(d, (entry.domainVotes.get(d) || 0) + w)
      }
    } else {
      for (const rName of repos) {
        const lower = String(rName).trim().toLowerCase()
        if (!lower) continue
        if (!repoContribs.has(lower)) {
          repoContribs.set(lower, { contributors: [], domainVotes: new Map() })
        }
        repoContribs.get(lower).contributors.push({ id, name, avatar, count: 1 })
      }
    }
  }

  // 2. Gather weekly active repo pulse
  const weeklyRepoMap = new Map()
  for (const [uid, payload] of Object.entries(commitsWeekly?.user_commits || {})) {
    for (const [rName, cntRaw] of Object.entries(payload?.repo_commits || {})) {
      const c = Number(cntRaw) || 0
      const lower = String(rName).trim().toLowerCase()
      if (!lower || c <= 0) continue
      if (!weeklyRepoMap.has(lower)) weeklyRepoMap.set(lower, { commits: 0, users: new Set() })
      const w = weeklyRepoMap.get(lower)
      w.commits += c
      w.users.add(uid)
    }
  }

  // 3. Read all repo/*.json histories & merge with repo_list.json
  const repoDir = path.join(DATA_DIR, 'datawhalechina/repo')
  const repoFiles = existsSync(repoDir) ? readdirSync(repoDir).filter(f => f.endsWith('.json')) : []
  const historyByLower = new Map()
  let globalMaxMonth = ''

  for (const file of repoFiles) {
    const item = readJsonSafe(`datawhalechina/repo/${file}`)
    if (!item || !item.repo_name) continue
    const lower = String(item.repo_name).toLowerCase()
    historyByLower.set(lower, item)
    const months = Object.keys(item.monthly_stars || {}).sort(compareMonth)
    if (months.length && (!globalMaxMonth || compareMonth(months.at(-1), globalMaxMonth) > 0)) {
      globalMaxMonth = months.at(-1)
    }
  }

  const catalogMap = new Map()
  for (const item of repoList) {
    const shortName = String(item.name || '').split('/').pop()
    if (!shortName) continue
    catalogMap.set(shortName.toLowerCase(), {
      name: shortName,
      stars: Number(item.star_count) || 0
    })
  }
  for (const [lower, hist] of historyByLower.entries()) {
    if (!catalogMap.has(lower)) {
      catalogMap.set(lower, {
        name: hist.repo_name,
        stars: Number(hist.star_count) || 0
      })
    }
  }

  const projects = []
  for (const [lower, base] of catalogMap.entries()) {
    const hist = historyByLower.get(lower)
    const ms = hist?.monthly_stars || {}
    const mts = hist?.monthly_total_stars || {}
    const sortedMonths = Object.keys(ms).sort(compareMonth)

    const last3 = sortedMonths.slice(-3)
    const last12 = sortedMonths.slice(-12)
    const last18 = sortedMonths.slice(-18)

    const recent3mStars = last3.reduce((s, m) => s + (Number(ms[m]) || 0), 0)
    const recent12mStars = last12.reduce((s, m) => s + (Number(ms[m]) || 0), 0)
    const sparkline = last18.map(m => [m, Number(mts[m]) || 0])
    const monthlyGains = last12.map(m => [m, Number(ms[m]) || 0])

    const cInfo = repoContribs.get(lower)
    const track = inferRepoTrack(lower, cInfo?.domainVotes)
    const sortedContribs = cInfo
      ? [...cInfo.contributors].sort((a, b) => b.count - a.count)
      : []
    const totalContribs = sortedContribs.reduce((s, c) => s + c.count, 0)

    let top1Share = 100
    let busFactor = sortedContribs.length > 0 ? 1 : 0
    if (totalContribs > 0 && sortedContribs.length > 0) {
      top1Share = Number(((sortedContribs[0].count / totalContribs) * 100).toFixed(1))
      let acc = 0
      busFactor = 0
      for (const c of sortedContribs) {
        acc += c.count
        busFactor++
        if (acc >= totalContribs * 0.5) break
      }
    }
    const coCreationIndex = Number((100 - top1Share).toFixed(1))

    let governance = '孵化成长'
    if (base.stars >= 300 || sortedContribs.length >= 5) {
      if (top1Share >= 70 || sortedContribs.length <= 2) governance = '急需接力'
      else if (top1Share < 45 && sortedContribs.length >= 6) governance = '众创共建'
      else governance = '核心领航'
    }

    const wk = weeklyRepoMap.get(lower)
    const weeklyCommits = wk?.commits || 0
    const weeklyUsers = wk?.users.size || 0

    const tags = []
    if (weeklyCommits > 0) tags.push('active_now')
    if (governance === '众创共建' || sortedContribs.length >= 12) tags.push('co_created')
    if (base.stars >= 1000 && (busFactor <= 1 || top1Share >= 70)) tags.push('needs_relay')
    if (recent3mStars >= 300) tags.push('rising_star')

    projects.push({
      name: base.name,
      track,
      stars: base.stars,
      recent3mStars,
      recent12mStars,
      weeklyCommits,
      weeklyUsers,
      contributorCount: sortedContribs.length,
      totalContributions: totalContribs,
      busFactor,
      coCreationIndex,
      top1Share,
      governance,
      tags,
      firstMonth: sortedMonths[0] || '',
      sparkline,
      monthlyGains,
      topContributors: sortedContribs.slice(0, 8).map(c => ({
        id: c.id,
        name: c.name,
        avatar: c.avatar,
        count: c.count,
        share: totalContribs > 0 ? Number(((c.count / totalContribs) * 100).toFixed(1)) : 0
      }))
    })
  }

  projects.sort((a, b) => b.stars - a.stars)

  const trackCounts = new Map()
  for (const p of projects) {
    trackCounts.set(p.track, (trackCounts.get(p.track) || 0) + 1)
  }
  const tracks = [...trackCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({ name, count }))

  return {
    latestMonth: globalMaxMonth,
    weeklyUpdatedAt: String(commitsWeekly?.update_time || '').slice(0, 10),
    tracks,
    projects
  }
}

export default defineLoader({
  watch: ['../../../public/data/**/*.json'],
  load() {
    return buildProjectCatalogData()
  }
})
