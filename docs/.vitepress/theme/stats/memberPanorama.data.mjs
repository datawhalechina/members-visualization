import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { defineLoader } from 'vitepress'
import { inferRepoTrack } from './trackRules.mjs'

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

function curvedLogScore(value, maxVal, gamma = 0.68) {
  if (value <= 0 || maxVal <= 0) return 0
  const ratio = Math.min(1, Math.log1p(value) / Math.log1p(maxVal))
  return Math.min(100, Number((Math.pow(ratio, gamma) * 100).toFixed(1)))
}

function percentileVal(sortedAsc, p) {
  if (!sortedAsc.length) return 0
  const idx = Math.min(sortedAsc.length - 1, Math.max(0, Math.floor(sortedAsc.length * p)))
  return sortedAsc[idx]
}

export function buildMemberPanoramaData() {
  const rawMembers = readJsonSafe('members.json', [])
  const commitsWeekly = readJsonSafe('commits_weekly.json', {})
  const monthlyIndex = readJsonSafe('datawhalechina/monthly_contributors_index.json', [])
  const repoList = readJsonSafe('datawhalechina/organization/repo_list.json', [])

  // Repository stars map for Representative Work (代表作) calculation
  const repoStarsMap = new Map()
  for (const item of repoList) {
    const shortName = String(item.name || '').split('/').pop().trim()
    if (shortName) {
      repoStarsMap.set(shortName.toLowerCase(), {
        name: shortName,
        stars: Number(item.star_count) || 0
      })
    }
  }

  // 1. Chronological non-overlapping periods from monthly_contributors
  const sortedIndex = [...monthlyIndex].sort((a, b) =>
    a.year - b.year || a.start_month - b.start_month || (b.end_month - b.start_month) - (a.end_month - a.start_month)
  )
  const cleanPeriods = []
  const seenStartKey = new Set()
  for (const p of sortedIndex) {
    const key = `${p.year}-${p.start_month}`
    if (seenStartKey.has(key)) continue
    seenStartKey.add(key)
    cleanPeriods.push(p)
  }

  const periodLabels = cleanPeriods.map(p =>
    p.period_label.replace('2025年', '25/').replace('2026年', '26/').replace('月', '')
  )

  const stageByUser = new Map()
  cleanPeriods.forEach((p, pIdx) => {
    const detail = readJsonSafe(`datawhalechina/${p.filename}`, {})
    const groups = detail?.contributors || {}
    const entries = [
      ...(groups.outstanding || []).map(x => ({ ...x, tier: 'outstanding' })),
      ...(groups.excellent || []).map(x => ({ ...x, tier: 'excellent' })),
      ...(groups.active || []).map(x => ({ ...x, tier: 'active' }))
    ]
    for (const item of entries) {
      const u = String(item.username || '').trim().toLowerCase()
      if (!u) continue
      if (!stageByUser.has(u)) {
        stageByUser.set(u, {
          validCommits: 0,
          activePeriods: 0,
          highTierPeriods: 0,
          history: Array(cleanPeriods.length).fill(0),
          tiers: Array(cleanPeriods.length).fill('')
        })
      }
      const st = stageByUser.get(u)
      const vc = Number(item.valid_commits) || 0
      st.validCommits += vc
      st.activePeriods++
      if (item.tier === 'outstanding' || item.tier === 'excellent') st.highTierPeriods++
      st.history[pIdx] = vc
      st.tiers[pIdx] = item.tier
    }
  })

  // 2. Build repo -> members co-contribution network
  const repoToUsers = new Map()
  const repoDomainVotes = new Map()

  const parsedMembers = rawMembers.map(raw => {
    const id = String(raw.id || '').trim()
    const lowerId = id.toLowerCase()
    const name = raw.name && !['null', 'None', 'undefined'].includes(String(raw.name).trim())
      ? String(raw.name).trim().replace(/^"|"$/g, '')
      : id
    const domains = parseListField(raw.domain)
    const repos = parseListField(raw.repositories)
    const rcObj = (raw.repo_contributions && typeof raw.repo_contributions === 'object')
      ? raw.repo_contributions
      : {}

    const repoEntries = Object.entries(rcObj)
      .map(([r, c]) => ({ name: String(r).trim(), lower: String(r).trim().toLowerCase(), count: Number(c) || 0 }))
      .filter(x => x.lower && x.count > 0)
      .sort((a, b) => b.count - a.count)

    const effectiveRepos = repoEntries.length > 0
      ? repoEntries.map(x => x.lower)
      : repos.map(r => r.toLowerCase())

    for (const rLower of effectiveRepos) {
      if (!repoToUsers.has(rLower)) repoToUsers.set(rLower, new Set())
      repoToUsers.get(rLower).add(lowerId)
    }

    for (const re of repoEntries) {
      if (!repoDomainVotes.has(re.lower)) repoDomainVotes.set(re.lower, new Map())
      const vm = repoDomainVotes.get(re.lower)
      const w = Math.log2(re.count + 1)
      for (const d of domains) vm.set(d, (vm.get(d) || 0) + w)
    }

    return {
      id,
      lowerId,
      name,
      avatar: String(raw.avatar || '').trim(),
      domains,
      repos,
      repoEntries,
      effectiveRepos,
      orgReposCount: Math.max(Number(raw.org_repos_count) || 0, effectiveRepos.length),
      orgTotalContributions: Number(raw.org_total_contributions) || repoEntries.reduce((s, x) => s + x.count, 0),
      followers: Number(raw.followers) || 0
    }
  })

  const allRepoLowers = new Set([...repoToUsers.keys(), ...repoStarsMap.keys()])
  const repoTrackLookup = new Map()
  for (const rLower of allRepoLowers) {
    repoTrackLookup.set(rLower, inferRepoTrack(rLower, repoDomainVotes.get(rLower)))
  }

  const userCollaborators = new Map()
  for (const userSet of repoToUsers.values()) {
    const arr = [...userSet]
    for (let i = 0; i < arr.length; i++) {
      let setA = userCollaborators.get(arr[i])
      if (!setA) {
        setA = new Set()
        userCollaborators.set(arr[i], setA)
      }
      for (let j = 0; j < arr.length; j++) {
        if (i !== j) setA.add(arr[j])
      }
    }
  }

  const weeklyUserMap = new Map()
  for (const [uid, payload] of Object.entries(commitsWeekly?.user_commits || {})) {
    weeklyUserMap.set(uid.toLowerCase(), Number(payload?.total_commits) || 0)
  }

  const maxContrib = Math.max(1, ...parsedMembers.map(m => m.orgTotalContributions))
  const maxValid = Math.max(1, ...[...stageByUser.values()].map(s => s.validCommits))
  const maxRepos = Math.max(1, ...parsedMembers.map(m => m.orgReposCount))
  const maxCollab = Math.max(1, ...[...userCollaborators.values()].map(s => s.size))
  const maxFollowers = Math.max(1, ...parsedMembers.map(m => m.followers))
  const maxRepoStars = Math.max(1, ...[...repoStarsMap.values()].map(r => r.stars))

  const trackContribBoard = new Map()

  const rawScoredMembers = parsedMembers.map(m => {
    const stage = stageByUser.get(m.lowerId) || {
      validCommits: 0,
      activePeriods: 0,
      highTierPeriods: 0,
      history: Array(cleanPeriods.length).fill(0),
      tiers: Array(cleanPeriods.length).fill('')
    }
    const collaborators = userCollaborators.get(m.lowerId)?.size || 0
    const weeklyCommits = weeklyUserMap.get(m.lowerId) || 0

    // Find member's Representative Work (代表作): highest effective-star repo weighted by contribution depth
    let flagshipRepo = m.repoEntries[0]?.name || m.repos[0] || ''
    let flagshipStars = 0
    let flagshipEffectiveStars = 0

    if (m.repoEntries.length > 0) {
      for (const re of m.repoEntries) {
        const st = repoStarsMap.get(re.lower)?.stars || 0
        const involvement = Math.min(1, Math.max(0.2, re.count / 12))
        const eff = st * involvement
        if (eff > flagshipEffectiveStars || (!flagshipRepo && st >= 0)) {
          flagshipEffectiveStars = eff
          flagshipStars = st
          flagshipRepo = repoStarsMap.get(re.lower)?.name || re.name
        }
      }
    } else {
      for (const rName of m.repos) {
        const st = repoStarsMap.get(rName.toLowerCase())?.stars || 0
        if (st > flagshipStars) {
          flagshipStars = st
          flagshipEffectiveStars = st * 0.25
          flagshipRepo = rName
        }
      }
    }

    const memberTrackSum = new Map()
    for (const re of m.repoEntries) {
      const tr = repoTrackLookup.get(re.lower) || '社区与综合生态'
      memberTrackSum.set(tr, (memberTrackSum.get(tr) || 0) + re.count)

      if (tr !== '社区与综合生态') {
        if (!trackContribBoard.has(tr)) trackContribBoard.set(tr, new Map())
        const board = trackContribBoard.get(tr)
        if (!board.has(m.lowerId)) {
          board.set(m.lowerId, {
            id: m.id,
            name: m.name,
            avatar: m.avatar,
            trackContribs: 0,
            reposInTrack: 0,
            topRepo: re.name,
            topRepoCount: re.count
          })
        }
        const entry = board.get(m.lowerId)
        entry.trackContribs += re.count
        entry.reposInTrack++
        if (re.count > entry.topRepoCount) {
          entry.topRepo = re.name
          entry.topRepoCount = re.count
        }
      }
    }

    const sortedTracks = [...memberTrackSum.entries()].sort((a, b) => b[1] - a[1])
    const primaryTrack = sortedTracks[0]?.[0] || (m.domains[0] ? inferRepoTrack('', new Map([[m.domains[0], 1]])) : '综合探索')

    // 5 Core Radar Dimensions (curved 0-100 scale)
    const cScore = curvedLogScore(m.orgTotalContributions, maxContrib, 0.62)
    const vScore = curvedLogScore(stage.validCommits, maxValid, 0.65)
    const dDepth = Number(Math.min(100, Math.max(cScore, 0.68 * cScore + 0.32 * vScore)).toFixed(1))

    const dBreadth = Number(Math.min(100, 0.72 * curvedLogScore(m.orgReposCount, maxRepos, 0.65) + 0.28 * Math.min(100, m.domains.length * 22)).toFixed(1))

    // Historical deep contributors who predated 2025 stage snapshots receive a baseline sustain floor from cumulative depth
    const stageSustain = (stage.activePeriods / Math.max(1, cleanPeriods.length)) * 84 + (weeklyCommits > 0 ? 14 : 0) + stage.highTierPeriods * 4
    const historicalFloor = curvedLogScore(m.orgTotalContributions, maxContrib, 0.75) * 0.52
    const dSustain = Number(Math.min(100, Math.max(stageSustain, historicalFloor)).toFixed(1))

    const dBridge = curvedLogScore(collaborators, maxCollab, 0.68)
    const dReach = curvedLogScore(m.followers, maxFollowers, 0.66)

    // Representative work score (anti-log / exponential recovery applied on normalized log stars, weighted at 5%)
    const logStarRatio = maxRepoStars > 0 ? Math.log1p(flagshipEffectiveStars) / Math.log1p(maxRepoStars) : 0
    const antiLogWorkScore = ((Math.exp(1.8 * logStarRatio) - 1) / (Math.exp(1.8) - 1)) * 100

    // Weighted log-composite + anti-log calibration (8% representative work weight)
    const linearComposite =
      0.32 * dDepth +
      0.20 * dBreadth +
      0.19 * dSustain +
      0.11 * dBridge +
      0.10 * dReach +
      0.08 * antiLogWorkScore

    let archetype = '新锐初探者'
    if (
      (stage.activePeriods >= 3 && (m.orgTotalContributions >= 60 || stage.validCommits >= 35)) ||
      (m.orgTotalContributions >= 160 && m.orgReposCount >= 3)
    ) {
      archetype = '领航骨干'
    } else if (m.orgReposCount <= 2 && (m.orgTotalContributions >= 55 || stage.validCommits >= 25)) {
      archetype = '垂直深耕者'
    } else if (m.orgReposCount >= 4 && collaborators >= 45) {
      archetype = '跨界连接桥'
    } else if (m.orgTotalContributions >= 12 || stage.validCommits >= 8 || weeklyCommits >= 2) {
      archetype = '活跃共建者'
    }

    return {
      id: m.id,
      name: m.name,
      avatar: m.avatar,
      primaryTrack,
      domains: m.domains.slice(0, 5),
      reposCount: m.orgReposCount,
      contributions: m.orgTotalContributions,
      validCommits: stage.validCommits,
      activePeriods: stage.activePeriods,
      periodHistory: stage.history,
      periodTiers: stage.tiers,
      collaborators,
      followers: m.followers,
      weeklyCommits,
      flagshipRepo,
      flagshipStars,
      topRepos: m.repoEntries.slice(0, 3).map(r => ({ name: r.name, count: r.count })),
      radar: [dDepth, dBreadth, dSustain, dBridge, dReach],
      rawComposite: linearComposite,
      archetype
    }
  })

  // Calibrate top score smoothly to 98.5 via gentle anti-log / power mapping so Top 200 spans ~65–98.5 cleanly
  const maxRaw = Math.max(1, ...rawScoredMembers.map(m => m.rawComposite))
  const enrichedMembers = rawScoredMembers
    .map(m => {
      const norm = Math.min(1, Math.max(0, m.rawComposite / maxRaw))
      const calibrated = 32 + 66.6 * Math.pow(norm, 0.68)
      return {
        ...m,
        influenceScore: Number(calibrated.toFixed(1))
      }
    })
    .sort((a, b) => b.influenceScore - a.influenceScore || b.contributions - a.contributions)

  const p90Benchmark = [0, 1, 2, 3, 4].map(idx => {
    const vals = enrichedMembers.map(m => m.radar[idx]).sort((a, b) => a - b)
    return percentileVal(vals, 0.90)
  })

  const contribAsc = enrichedMembers.map(m => m.contributions).sort((a, b) => a - b)
  const totalContribsAll = Math.max(1, contribAsc.reduce((s, v) => s + v, 0))
  const n = contribAsc.length
  const lorenzCurve = []
  for (let step = 0; step <= 20; step++) {
    const ratio = step / 20
    const cut = Math.round(n * ratio)
    const partSum = contribAsc.slice(0, cut).reduce((s, v) => s + v, 0)
    lorenzCurve.push([
      Number((ratio * 100).toFixed(0)),
      Number(((partSum / totalContribsAll) * 100).toFixed(1))
    ])
  }

  const contribDesc = [...contribAsc].reverse()
  const topShare = pct => {
    const k = Math.max(1, Math.round(n * pct))
    const sum = contribDesc.slice(0, k).reduce((s, v) => s + v, 0)
    return { count: k, share: Number(((sum / totalContribsAll) * 100).toFixed(1)) }
  }

  const ARCHETYPE_DEFS = [
    { key: '领航骨干', desc: '高贡献深度 + 多项目覆盖或连续 3 期以上活跃的核心引擎' },
    { key: '垂直深耕者', desc: '聚焦 1–2 个仓库持续攻坚，单项目代码/教程产出极深' },
    { key: '跨界连接桥', desc: '穿梭参与 4 个以上仓库，在社区网络中连接大量合作者' },
    { key: '活跃共建者', desc: '累计贡献 12+ 次或近期高频提交的社区中坚力量' },
    { key: '新锐初探者', desc: '已完成首次或早期 PR 贡献的广大开源生力军' }
  ]

  const archetypeSummary = ARCHETYPE_DEFS.map(def => {
    const group = enrichedMembers.filter(m => m.archetype === def.key)
    const cSum = group.reduce((s, m) => s + m.contributions, 0)
    return {
      archetype: def.key,
      desc: def.desc,
      count: group.length,
      popShare: Number(((group.length / Math.max(1, n)) * 100).toFixed(1)),
      contribSum: cSum,
      contribShare: Number(((cSum / totalContribsAll) * 100).toFixed(1))
    }
  })

  const trackLeaders = [...trackContribBoard.entries()]
    .map(([track, userMap]) => {
      const allUsers = [...userMap.values()].sort((a, b) => b.trackContribs - a.trackContribs)
      const trackTotal = Math.max(1, allUsers.reduce((s, u) => s + u.trackContribs, 0))
      return {
        track,
        totalContributors: allUsers.length,
        totalTrackContribs: trackTotal,
        leaders: allUsers.slice(0, 5).map(u => ({
          ...u,
          shareInTrack: Number(((u.trackContribs / trackTotal) * 100).toFixed(1))
        }))
      }
    })
    .sort((a, b) => b.totalTrackContribs - a.totalTrackContribs)
    .slice(0, 8)

  return {
    periodLabels,
    p90Benchmark,
    summary: {
      totalMembers: n,
      totalContributions: totalContribsAll,
      coreBackboneCount: enrichedMembers.filter(m => ['领航骨干', '垂直深耕者', '跨界连接桥'].includes(m.archetype)).length,
      multiPeriodActiveCount: enrichedMembers.filter(m => m.activePeriods >= 2).length,
      top1Pct: topShare(0.01),
      top5Pct: topShare(0.05),
      top10Pct: topShare(0.10),
      top20Pct: topShare(0.20)
    },
    archetypeSummary,
    lorenzCurve,
    trackLeaders,
    members: enrichedMembers
  }
}

export default defineLoader({
  watch: ['../../../public/data/**/*.json'],
  load() {
    return buildMemberPanoramaData()
  }
})
