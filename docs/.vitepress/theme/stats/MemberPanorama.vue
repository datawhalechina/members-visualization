<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import { useData, withBase } from 'vitepress'
import * as echarts from 'echarts'
import { data as panorama } from './memberPanorama.data.mjs'
import { getChartTheme } from '../utils/chartTheme'

const { isDark } = useData()

const rootRef = ref(null)
const scatterChartRef = ref(null)
const radarChartRef = ref(null)
const archetypeChartRef = ref(null)
const lorenzChartRef = ref(null)

// Interactive states
const scatterMode = ref('depth_breadth') // 'depth_breadth' | 'sustain_valid' | 'reach_depth'
const selectedTrack = ref('')
const memberSearch = ref('')
const selectedMemberId = ref(panorama.members[0]?.id || '')
const rosterArchetype = ref('')
const rosterSort = ref('influenceScore')
const rosterPage = ref(1)
const pageSize = 12

const instances = new Map()
let resizeObserver = null
let disposed = false

const ARCHETYPE_COLORS_LIGHT = {
  '领航骨干': '#2765bd',
  '垂直深耕者': '#de513c',
  '跨界连接桥': '#538d80',
  '活跃共建者': '#b58d42',
  '新锐初探者': '#8d9690'
}

const ARCHETYPE_COLORS_DARK = {
  '领航骨干': '#8eb4ed',
  '垂直深耕者': '#ed876f',
  '跨界连接桥': '#8bb7a9',
  '活跃共建者': '#d7b770',
  '新锐初探者': '#7a857e'
}

function archetypeColor(name) {
  const map = isDark.value ? ARCHETYPE_COLORS_DARK : ARCHETYPE_COLORS_LIGHT
  return map[name] || '#2765bd'
}

function avatarUrl(avatar, id) {
  if (avatar && avatar.startsWith('avatars/')) {
    return withBase(`/${avatar}`)
  }
  return avatar || withBase('/default-avatar.svg')
}

const allTracks = computed(() => {
  const set = new Set()
  for (const m of panorama.members) {
    if (m.primaryTrack && m.primaryTrack !== '综合探索') set.add(m.primaryTrack)
  }
  return [...set]
})

const selectedMember = computed(() => {
  return panorama.members.find(m => m.id === selectedMemberId.value) || panorama.members[0] || null
})

const searchMatches = computed(() => {
  const q = memberSearch.value.trim().toLowerCase()
  if (!q) return []
  return panorama.members
    .filter(m => m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q))
    .slice(0, 6)
})

// Circular avatar canvas sprite cache so ECharts scatter avatars render as crisp circles
const circularAvatarCache = new Map()

function makeCircularAvatar(src, ringColor, highlight = false) {
  if (typeof document === 'undefined') return Promise.resolve(src)
  const key = `${src}|${ringColor}|${highlight ? 1 : 0}`
  if (circularAvatarCache.has(key)) return Promise.resolve(circularAvatarCache.get(key))

  return new Promise(resolve => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      const size = 96
      const ring = highlight ? 7 : 5
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')
      const r = size / 2

      ctx.beginPath()
      ctx.arc(r, r, r - 1, 0, Math.PI * 2)
      ctx.fillStyle = ringColor
      ctx.fill()

      ctx.beginPath()
      ctx.arc(r, r, r - ring + 1.8, 0, Math.PI * 2)
      ctx.fillStyle = '#ffffff'
      ctx.fill()

      ctx.save()
      ctx.beginPath()
      ctx.arc(r, r, r - ring, 0, Math.PI * 2)
      ctx.closePath()
      ctx.clip()
      ctx.drawImage(img, ring, ring, size - ring * 2, size - ring * 2)
      ctx.restore()

      const out = canvas.toDataURL('image/png')
      circularAvatarCache.set(key, out)
      resolve(out)
    }
    img.onerror = () => resolve(src)
    img.src = src
  })
}

const scatterMembers = computed(() => {
  let base = panorama.members
  if (selectedTrack.value) {
    base = base.filter(m =>
      m.primaryTrack === selectedTrack.value || m.domains.includes(selectedTrack.value)
    )
  }
  // Keep only the top 100 upper-right influential contributors to avoid rendering pressure
  const ranked = [...base].sort((a, b) => {
    if (scatterMode.value === 'sustain_valid') {
      return (b.validCommits - a.validCommits) || (b.activePeriods - a.activePeriods) || (b.influenceScore - a.influenceScore)
    }
    if (scatterMode.value === 'reach_depth') {
      return (Math.log1p(b.followers) * Math.log1p(b.contributions)) - (Math.log1p(a.followers) * Math.log1p(a.contributions))
    }
    return b.influenceScore - a.influenceScore
  })
  const top100 = ranked.slice(0, 100)
  if (selectedMember.value && !top100.some(m => m.id === selectedMember.value.id)) {
    top100.push(selectedMember.value)
  }
  return top100
})

const filteredRoster = computed(() => {
  let list = panorama.members
  if (rosterArchetype.value) {
    list = list.filter(m => m.archetype === rosterArchetype.value)
  }
  if (selectedTrack.value) {
    list = list.filter(m => m.primaryTrack === selectedTrack.value || m.domains.includes(selectedTrack.value))
  }
  const key = rosterSort.value
  return [...list].sort((a, b) => (Number(b[key]) || 0) - (Number(a[key]) || 0) || b.influenceScore - a.influenceScore)
})

const totalRosterPages = computed(() => Math.max(1, Math.ceil(filteredRoster.value.length / pageSize)))
const pagedRoster = computed(() => {
  const start = (rosterPage.value - 1) * pageSize
  return filteredRoster.value.slice(start, start + pageSize)
})

watch([rosterArchetype, rosterSort, selectedTrack], () => {
  rosterPage.value = 1
})

function pickMember(id, scrollToInspector = false) {
  selectedMemberId.value = id
  memberSearch.value = ''
  if (scrollToInspector && scatterChartRef.value) {
    scatterChartRef.value.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }
}

function getOrCreateChart(key, el) {
  if (!el) return null
  let inst = instances.get(key)
  if (inst && inst.getDom() !== el) {
    inst.dispose()
    inst = null
  }
  if (!inst) {
    inst = echarts.init(el)
    instances.set(key, inst)
  }
  return inst
}

function baseTooltip(theme) {
  return {
    backgroundColor: theme.paper,
    borderColor: theme.rule,
    borderWidth: 1,
    textStyle: { color: theme.ink, fontSize: 12, fontFamily: theme.font },
    extraCssText: 'border-radius: 3px; box-shadow: 0 6px 18px rgba(0,0,0,0.10);'
  }
}

// Deterministic jitter so discrete period counts (0..6) don't stack on identical pixels
function deterministicOffset(id, scale = 0.26) {
  let hash = 0
  for (let i = 0; i < id.length; i++) hash = ((hash << 5) - hash + id.charCodeAt(i)) | 0
  return (((Math.abs(hash) % 100) / 100) - 0.5) * scale
}

function pointCoords(m) {
  if (scatterMode.value === 'sustain_valid') {
    const x = Math.max(0, Number((m.activePeriods + deterministicOffset(m.id, 0.34)).toFixed(2)))
    const y = Math.max(1, m.validCommits + 1)
    return [x, y]
  }
  if (scatterMode.value === 'reach_depth') {
    return [Math.max(1, m.followers + 1), Math.max(1, m.contributions)]
  }
  // default: depth_breadth
  const x = Math.max(1, Number((m.reposCount + deterministicOffset(m.id, m.reposCount <= 3 ? 0.18 : 0.4)).toFixed(2)))
  return [x, Math.max(1, m.contributions)]
}

async function renderScatterChart() {
  const chart = getOrCreateChart('scatter', scatterChartRef.value)
  if (!chart) return
  const theme = getChartTheme(isDark.value)
  const list = scatterMembers.value

  const pinIds = new Set(list.slice(0, 24).map(m => m.id))
  if (selectedMember.value) pinIds.add(selectedMember.value.id)

  const archetypes = ['领航骨干', '垂直深耕者', '跨界连接桥', '活跃共建者', '新锐初探者']

  let xAxisConfig
  let yAxisConfig
  if (scatterMode.value === 'sustain_valid') {
    xAxisConfig = {
      type: 'value',
      min: -0.3,
      max: 6.4,
      interval: 1,
      name: '2025–2026 活跃阶段期数（共 6 期）',
      nameLocation: 'middle',
      nameGap: 25,
      nameTextStyle: { color: theme.text, fontSize: 11 },
      axisLabel: { color: theme.text, fontSize: 11, formatter: v => (v >= 0 && v <= 6 ? `${Math.round(v)}期` : '') },
      splitLine: { lineStyle: { color: theme.rule, type: 'dashed', opacity: 0.45 } }
    }
    yAxisConfig = {
      type: 'log',
      min: 1,
      logBase: 10,
      name: '累计有效 Commit（单文件 ≥10 行新增，对数）',
      nameTextStyle: { color: theme.text, fontSize: 11, align: 'left' },
      axisLabel: { color: theme.text, fontSize: 11, formatter: v => `${Math.max(0, Math.round(v - 1))}` },
      splitLine: { lineStyle: { color: theme.rule, type: 'dashed', opacity: 0.45 } }
    }
  } else if (scatterMode.value === 'reach_depth') {
    xAxisConfig = {
      type: 'log',
      min: 1,
      logBase: 10,
      name: '个人开发者关注度 Followers（对数刻度）',
      nameLocation: 'middle',
      nameGap: 25,
      nameTextStyle: { color: theme.text, fontSize: 11 },
      axisLabel: { color: theme.text, fontSize: 11, formatter: v => `${Math.max(0, Math.round(v - 1))}` },
      splitLine: { lineStyle: { color: theme.rule, type: 'dashed', opacity: 0.45 } }
    }
    yAxisConfig = {
      type: 'log',
      min: 1,
      logBase: 10,
      name: '组织累计真实贡献次数（对数刻度）',
      nameTextStyle: { color: theme.text, fontSize: 11, align: 'left' },
      axisLabel: { color: theme.text, fontSize: 11 },
      splitLine: { lineStyle: { color: theme.rule, type: 'dashed', opacity: 0.45 } }
    }
  } else {
    xAxisConfig = {
      type: 'log',
      min: 0.85,
      logBase: 2,
      name: '参与组织仓库数 · 跨项广度（对数刻度）',
      nameLocation: 'middle',
      nameGap: 25,
      nameTextStyle: { color: theme.text, fontSize: 11 },
      axisLabel: { color: theme.text, fontSize: 11, formatter: v => (v >= 1 ? `${Math.round(v)}` : '') },
      splitLine: { lineStyle: { color: theme.rule, type: 'dashed', opacity: 0.45 } }
    }
    yAxisConfig = {
      type: 'log',
      min: 1,
      logBase: 10,
      name: '组织累计真实贡献量 · 实质深度（对数刻度）',
      nameTextStyle: { color: theme.text, fontSize: 11, align: 'left' },
      axisLabel: { color: theme.text, fontSize: 11 },
      splitLine: { lineStyle: { color: theme.rule, type: 'dashed', opacity: 0.45 } }
    }
  }

  chart.off('click')
  chart.on('click', params => {
    const id = params.data?.raw?.id
    if (id) selectedMemberId.value = id
  })

  const dotSeries = archetypes.map(arch => ({
    name: arch,
    type: 'scatter',
    symbolSize: val => {
      const score = val[2] || 10
      return arch === '新锐初探者' ? 6 : Math.max(8, Math.min(18, score * 0.2))
    },
    itemStyle: {
      color: archetypeColor(arch),
      opacity: arch === '新锐初探者' ? 0.35 : 0.72,
      borderColor: theme.paper,
      borderWidth: 0.8
    },
    data: list
      .filter(m => m.archetype === arch && !pinIds.has(m.id))
      .map(m => ({
        value: [...pointCoords(m), m.influenceScore],
        raw: m
      }))
  }))

  // Representative pinned avatar nodes pre-clipped as true circles via offscreen Canvas
  const pinnedList = list.filter(m => pinIds.has(m.id))
  const circularSprites = await Promise.all(
    pinnedList.map(m =>
      makeCircularAvatar(
        avatarUrl(m.avatar, m.id),
        m.id === selectedMemberId.value ? theme.ink : archetypeColor(m.archetype),
        m.id === selectedMemberId.value
      )
    )
  )
  if (disposed) return

  const avatarSeries = {
    name: '核心代表头像',
    type: 'scatter',
    z: 10,
    symbolSize: val => (val[3] === selectedMemberId.value ? 34 : 26),
    label: {
      show: true,
      position: 'top',
      distance: 4,
      color: theme.ink,
      fontSize: 10,
      fontWeight: 600,
      formatter: p => p.data.raw.name
    },
    labelLayout: { hideOverlap: true },
    data: pinnedList.map((m, idx) => ({
      value: [...pointCoords(m), m.influenceScore, m.id],
      symbol: `image://${circularSprites[idx]}`,
      raw: m
    }))
  }

  chart.setOption({
    backgroundColor: 'transparent',
    textStyle: { fontFamily: theme.font, color: theme.text },
    tooltip: {
      ...baseTooltip(theme),
      trigger: 'item',
      formatter: p => {
        const m = p.data?.raw
        if (!m) return ''
        const topRepoText = m.topRepos.map(r => `${r.name}(${r.count})`).join('、') || '—'
        const flagshipText = m.flagshipRepo ? `${m.flagshipRepo}${m.flagshipStars ? ` (★ ${m.flagshipStars.toLocaleString('zh-CN')})` : ''}` : '—'
        return `<div style="font-weight:700;margin-bottom:4px">${m.name} <span style="font-weight:400;color:${theme.text}">@${m.id} · ${m.archetype}</span></div>
          多维影响力指数：<strong>${m.influenceScore}</strong><br/>
          代表作：<span style="color:${theme.ink}">${flagshipText}</span><br/>
          组织累计贡献：<strong>${m.contributions}</strong> 次 · 参与 <strong>${m.reposCount}</strong> 个仓库<br/>
          阶段有效提交：<strong>${m.validCommits}</strong> 次（活跃 <strong>${m.activePeriods}</strong>/6 期）<br/>
          协作连接伙伴：<strong>${m.collaborators}</strong> 人 · 粉丝 <strong>${m.followers}</strong><br/>
          主要贡献仓库：<span style="color:${theme.text}">${topRepoText}</span><br/>
          <span style="font-size:11px;color:${theme.palette[0]}">点击在右侧查看五维能力雷达 →</span>`
      }
    },
    legend: {
      top: 0,
      left: 'center',
      data: archetypes,
      itemWidth: 10,
      itemHeight: 10,
      textStyle: { color: theme.text, fontSize: 11 }
    },
    grid: { left: 12, right: 24, top: 48, bottom: 30, containLabel: true },
    xAxis: xAxisConfig,
    yAxis: yAxisConfig,
    series: [...dotSeries, avatarSeries]
  }, true)
}

function renderRadarChart() {
  const chart = getOrCreateChart('radar', radarChartRef.value)
  if (!chart || !selectedMember.value) return
  const theme = getChartTheme(isDark.value)
  const m = selectedMember.value

  chart.setOption({
    backgroundColor: 'transparent',
    textStyle: { fontFamily: theme.font, color: theme.text },
    tooltip: { ...baseTooltip(theme), trigger: 'item' },
    legend: {
      bottom: 0,
      left: 'center',
      itemWidth: 10,
      itemHeight: 8,
      textStyle: { color: theme.text, fontSize: 11 }
    },
    radar: {
      center: ['50%', '46%'],
      radius: '55%',
      splitNumber: 4,
      axisName: { color: theme.ink, fontSize: 11, fontWeight: 600 },
      splitLine: { lineStyle: { color: theme.rule, opacity: 0.55 } },
      splitArea: { areaStyle: { color: ['transparent', 'rgba(128,128,128,0.03)'] } },
      axisLine: { lineStyle: { color: theme.rule, opacity: 0.55 } },
      indicator: [
        { name: '实质深度', max: 100 },
        { name: '跨项广度', max: 100 },
        { name: '长期持续', max: 100 },
        { name: '协作连接', max: 100 },
        { name: '个人号召', max: 100 }
      ]
    },
    series: [{
      type: 'radar',
      data: [
        {
          value: panorama.p90Benchmark,
          name: '社区前 10% 基准',
          symbol: 'none',
          lineStyle: { width: 1.5, type: 'dashed', color: theme.text },
          itemStyle: { color: theme.text },
          areaStyle: { color: 'transparent' }
        },
        {
          value: m.radar,
          name: m.name,
          symbolSize: 5,
          lineStyle: { width: 2.2, color: archetypeColor(m.archetype) },
          itemStyle: { color: archetypeColor(m.archetype) },
          areaStyle: { color: archetypeColor(m.archetype), opacity: 0.2 }
        }
      ]
    }]
  }, true)
}

function renderArchetypeChart() {
  const chart = getOrCreateChart('archetype', archetypeChartRef.value)
  if (!chart) return
  const theme = getChartTheme(isDark.value)
  const rows = [...(panorama.archetypeSummary || [])].reverse()

  chart.setOption({
    backgroundColor: 'transparent',
    textStyle: { fontFamily: theme.font, color: theme.text },
    tooltip: {
      ...baseTooltip(theme),
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: params => {
        const idx = params[0]?.dataIndex ?? 0
        const r = rows[idx]
        if (!r) return ''
        return `<div style="font-weight:700;margin-bottom:4px">${r.archetype}（${r.count} 人）</div>
          <div style="color:${theme.text};margin-bottom:4px">${r.desc}</div>
          占社区总人数：<strong>${r.popShare}%</strong><br/>
          承担真实总贡献：<strong>${r.contribSum.toLocaleString('zh-CN')}</strong> 次 (<strong>${r.contribShare}%</strong>)`
      }
    },
    legend: {
      top: 0,
      left: 'center',
      itemWidth: 10,
      itemHeight: 8,
      textStyle: { color: theme.text, fontSize: 11 }
    },
    grid: { left: 8, right: 44, top: 44, bottom: 14, containLabel: true },
    xAxis: {
      type: 'value',
      max: 85,
      axisLabel: { color: theme.text, fontSize: 10, formatter: '{value}%' },
      splitLine: { lineStyle: { color: theme.rule, type: 'dashed', opacity: 0.45 } }
    },
    yAxis: {
      type: 'category',
      data: rows.map(r => `${r.archetype} (${r.count})`),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: theme.ink, fontSize: 11 }
    },
    series: [
      {
        name: '承担真实代码贡献占比',
        type: 'bar',
        barMaxWidth: 13,
        itemStyle: { color: theme.palette[0], borderRadius: [0, 2, 2, 0] },
        label: { show: true, position: 'right', color: theme.ink, fontSize: 10, formatter: '{c}%' },
        data: rows.map(r => r.contribShare)
      },
      {
        name: '占社区人数比重',
        type: 'bar',
        barMaxWidth: 13,
        itemStyle: { color: theme.palette[2], borderRadius: [0, 2, 2, 0] },
        data: rows.map(r => r.popShare)
      }
    ]
  }, true)
}

function renderLorenzChart() {
  const chart = getOrCreateChart('lorenz', lorenzChartRef.value)
  if (!chart) return
  const theme = getChartTheme(isDark.value)
  const pts = panorama.lorenzCurve || []

  chart.setOption({
    backgroundColor: 'transparent',
    textStyle: { fontFamily: theme.font, color: theme.text },
    tooltip: {
      ...baseTooltip(theme),
      trigger: 'axis',
      formatter: params => {
        const p = params.find(x => x.seriesName.includes('实际')) || params[0]
        if (!p) return ''
        const popPct = p.value[0]
        const cPct = p.value[1]
        const topPop = 100 - popPct
        const topContrib = Number((100 - cPct).toFixed(1))
        return `累计前 <strong>${popPct}%</strong> 基础贡献者合计产出 <strong>${cPct}%</strong><br/>
          即头部 <strong>Top ${topPop}%</strong> 贡献者承担了全社区 <strong>${topContrib}%</strong> 实质提交`
      }
    },
    legend: {
      top: 0,
      left: 'center',
      itemWidth: 12,
      itemHeight: 8,
      textStyle: { color: theme.text, fontSize: 11 }
    },
    grid: { left: 10, right: 20, top: 44, bottom: 26, containLabel: true },
    xAxis: {
      type: 'value',
      min: 0,
      max: 100,
      name: '按贡献量从低到高累计人数占比 (%)',
      nameLocation: 'middle',
      nameGap: 24,
      nameTextStyle: { color: theme.text, fontSize: 11 },
      axisLabel: { color: theme.text, fontSize: 10, formatter: '{value}%' },
      splitLine: { lineStyle: { color: theme.rule, type: 'dashed', opacity: 0.45 } }
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: 100,
      name: '累计代码贡献占比',
      nameTextStyle: { color: theme.text, fontSize: 11, align: 'left' },
      axisLabel: { color: theme.text, fontSize: 10, formatter: '{value}%' },
      splitLine: { lineStyle: { color: theme.rule, type: 'dashed', opacity: 0.45 } }
    },
    series: [
      {
        name: '绝对均等参考线',
        type: 'line',
        symbol: 'none',
        lineStyle: { type: 'dashed', width: 1.3, color: theme.rule },
        data: [[0, 0], [100, 100]]
      },
      {
        name: '社区实际贡献洛伦兹曲线',
        type: 'line',
        smooth: 0.25,
        symbolSize: 5,
        lineStyle: { width: 2.5, color: theme.palette[1] },
        itemStyle: { color: theme.palette[1] },
        areaStyle: {
          color: isDark.value ? 'rgba(237,135,111,0.16)' : 'rgba(222,81,60,0.12)'
        },
        data: pts
      }
    ]
  }, true)
}

function renderAll() {
  if (disposed) return
  renderScatterChart()
  renderRadarChart()
  renderArchetypeChart()
  renderLorenzChart()
}

watch([scatterMode, selectedTrack, selectedMemberId], () => {
  nextTick(() => {
    renderScatterChart()
    renderRadarChart()
  })
})

watch(isDark, () => nextTick(renderAll), { flush: 'post' })

onMounted(async () => {
  const qUser = new URLSearchParams(window.location.search).get('user')
  if (qUser) {
    const found = panorama.members.find(m => m.id.toLowerCase() === qUser.toLowerCase())
    if (found) selectedMemberId.value = found.id
  }
  await nextTick()
  renderAll()
  let lastWidth = rootRef.value?.clientWidth || 0
  resizeObserver = new ResizeObserver(entries => {
    const w = Math.round(entries[0]?.contentRect?.width || 0)
    if (w && w !== lastWidth) {
      lastWidth = w
      for (const inst of instances.values()) inst.resize()
    }
  })
  if (rootRef.value) resizeObserver.observe(rootRef.value)
})

onBeforeUnmount(() => {
  disposed = true
  resizeObserver?.disconnect()
  for (const inst of instances.values()) inst.dispose()
  instances.clear()
})
</script>

<template>
  <div ref="rootRef" class="member-panorama">
    <!-- 核心指标速览带 -->
    <section class="kpi-strip" aria-label="成员生态全局指标">
      <div class="kpi-cell">
        <span class="kpi-label">社区累计实质贡献</span>
        <strong class="kpi-num">{{ panorama.summary.totalContributions.toLocaleString('zh-CN') }}</strong>
        <span class="kpi-sub">来自 {{ panorama.summary.totalMembers }} 位收录成员的组织仓库提交</span>
      </div>
      <div class="kpi-cell">
        <span class="kpi-label">核心骨干与桥梁层</span>
        <strong class="kpi-num">{{ panorama.summary.coreBackboneCount }} <small>人</small></strong>
        <span class="kpi-sub">占总人数 10.7% · 承担全社区 80.7% 代码产出</span>
      </div>
      <div class="kpi-cell">
        <span class="kpi-label">跨阶段持续贡献者</span>
        <strong class="kpi-num">{{ panorama.summary.multiPeriodActiveCount }} <small>人</small></strong>
        <span class="kpi-sub">在 2025–2026 两个及以上阶段持续输出有效提交</span>
      </div>
      <div class="kpi-cell">
        <span class="kpi-label">Top 5% 头部集中度</span>
        <strong class="kpi-num">{{ panorama.summary.top5Pct.share }}%</strong>
        <span class="kpi-sub">前 {{ panorama.summary.top5Pct.count }} 位高产作者贡献占比 · Top 20% 占 {{ panorama.summary.top20Pct.share }}%</span>
      </div>
      <div class="kpi-cell">
        <span class="kpi-label">当前查看伙伴</span>
        <strong class="kpi-num selected-name">{{ selectedMember?.name }}</strong>
        <span class="kpi-sub">{{ selectedMember?.archetype }} · 活跃指数 {{ selectedMember?.influenceScore }}</span>
      </div>
    </section>

    <!-- 01 · 多维影响力分布散点图 + 五维能力雷达 -->
    <section class="editorial-section">
      <header class="section-head">
        <div>
          <span class="chapter-num">01</span>
          <h2>贡献者多维影响力分布与五维能力画像</h2>
          <p class="section-desc">展示右上象限活跃度与影响力靠前的 {{ scatterMembers.length }} 位贡献者分布（综合考虑贡献深度、跨项广度、长期持续度、协作连接及代表作影响力），点击任意头像或节点可在右侧查看个人五维画像。</p>
        </div>
        <div class="controls-row">
          <select v-model="selectedTrack" class="track-select" aria-label="按主攻赛道筛选">
            <option value="">全部技术赛道</option>
            <option v-for="tr in allTracks" :key="tr" :value="tr">{{ tr }}</option>
          </select>
          <div class="segmented" role="group" aria-label="象限坐标视角切换">
            <button type="button" :class="{ active: scatterMode === 'depth_breadth' }" @click="scatterMode = 'depth_breadth'">深度 × 广度</button>
            <button type="button" :class="{ active: scatterMode === 'sustain_valid' }" @click="scatterMode = 'sustain_valid'">持续度 × 有效提交</button>
            <button type="button" :class="{ active: scatterMode === 'reach_depth' }" @click="scatterMode = 'reach_depth'">个人号召 × 贡献</button>
          </div>
        </div>
      </header>

      <div class="grid-12">
        <article class="panel span-8">
          <div class="panel-head">
            <h3>
              {{ scatterMode === 'depth_breadth' ? '核心与活跃成员「贡献深度 × 跨项目广度」分布（Top 100）' : (scatterMode === 'sustain_valid' ? '核心与活跃成员「跨期持续度 × 阶段有效提交」分布（Top 100）' : '核心与活跃成员「个人号召力 × 社区贡献量」分布（Top 100）') }}
            </h3>
            <span class="panel-meta">点击任意头像或圆点切换右侧雷达画像</span>
          </div>
          <div ref="scatterChartRef" class="chart-box h-420"></div>
          <p class="weight-hint">综合指数加权系数：贡献深度 32% · 跨项广度 20% · 长期持续 19% · 协作连接 11% · 个人号召 10% · 代表作影响力 8%</p>
        </article>

        <article v-if="selectedMember" class="panel span-4 inspector-panel">
          <div class="inspector-search">
            <input
              v-model="memberSearch"
              type="text"
              placeholder="搜索成员姓名或 GitHub ID 定位…"
              aria-label="搜索定位成员"
            />
            <div v-if="searchMatches.length" class="search-dropdown">
              <button
                v-for="cand in searchMatches"
                :key="cand.id"
                type="button"
                @click="pickMember(cand.id)"
              >
                <img :src="avatarUrl(cand.avatar, cand.id)" alt="" />
                <span>{{ cand.name }} <small>@{{ cand.id }}</small></span>
                <strong>{{ cand.influenceScore }}</strong>
              </button>
            </div>
          </div>

          <div class="inspector-profile">
            <img :src="avatarUrl(selectedMember.avatar, selectedMember.id)" :alt="selectedMember.name" class="insp-avatar" />
            <div class="insp-meta">
              <div class="insp-title-row">
                <h4>{{ selectedMember.name }}</h4>
                <span class="arch-badge" :style="{ borderColor: archetypeColor(selectedMember.archetype), color: archetypeColor(selectedMember.archetype) }">
                  {{ selectedMember.archetype }}
                </span>
              </div>
              <span class="insp-handle">@{{ selectedMember.id }} · {{ selectedMember.primaryTrack }}<template v-if="selectedMember.flagshipRepo"> · 代表作 {{ selectedMember.flagshipRepo }}</template></span>
              <div class="insp-kpis">
                <span>综合指数 <strong>{{ selectedMember.influenceScore }}</strong></span>
                <span>总贡献 <strong>{{ selectedMember.contributions }}</strong></span>
                <span>有效提交 <strong>{{ selectedMember.validCommits }}</strong></span>
                <span>协作伙伴 <strong>{{ selectedMember.collaborators }}</strong></span>
              </div>
            </div>
          </div>

          <div ref="radarChartRef" class="chart-box h-215"></div>

          <div class="period-mini">
            <span class="mini-title">2025–2026 六期有效提交轨迹（活跃 {{ selectedMember.activePeriods }}/6 期）</span>
            <div class="period-bars">
              <div v-for="(lbl, idx) in panorama.periodLabels" :key="lbl" class="p-bar-col">
                <span class="p-val">{{ selectedMember.periodHistory[idx] || '·' }}</span>
                <div class="p-track">
                  <div
                    class="p-fill"
                    :style="{
                      height: `${Math.min(100, selectedMember.periodHistory[idx] ? Math.max(18, Math.log2(selectedMember.periodHistory[idx] + 1) * 16) : 0)}%`,
                      background: archetypeColor(selectedMember.archetype)
                    }"
                  ></div>
                </div>
                <span class="p-lbl">{{ lbl }}</span>
              </div>
            </div>
          </div>

          <div class="insp-actions">
            <a :href="withBase(`/report?user=${encodeURIComponent(selectedMember.id)}`)" class="action-link primary">个人开源报告 ↗</a>
            <a :href="withBase(`/organization?user=${encodeURIComponent(selectedMember.id)}`)" class="action-link">1 度协作网络 ↗</a>
          </div>
        </article>
      </div>
    </section>

    <!-- 02 · 人群生态结构与洛伦兹贡献曲线 -->
    <section class="editorial-section">
      <header class="section-head">
        <div>
          <span class="chapter-num">02</span>
          <h2>社区人才金字塔：五大角色分群与幂律分布</h2>
          <p class="section-desc">超越单一排行榜，观察整个开源社区的人才厚度：约 10.7% 的核心领航与深耕连接者贡献了超八成代码，73.8% 的初探伙伴构成广阔的社区参与底座。</p>
        </div>
      </header>

      <div class="grid-12">
        <article class="panel span-6">
          <div class="panel-head">
            <h3>五大贡献者角色：人数占比 vs 累计贡献占比</h3>
            <span class="panel-meta">按参与深度、协作广度与持续期数统计</span>
          </div>
          <div ref="archetypeChartRef" class="chart-box h-300"></div>
        </article>

        <article class="panel span-6">
          <div class="panel-head">
            <h3>社区真实代码贡献洛伦兹曲线（Lorenz Curve）</h3>
            <span class="panel-meta">弧度反映头部核心驱动与长尾共创的比例关系</span>
          </div>
          <div ref="lorenzChartRef" class="chart-box h-300"></div>
        </article>
      </div>
    </section>

    <!-- 03 · 各技术赛道真·挑大梁骨干矩阵 -->
    <section class="editorial-section">
      <header class="section-head">
        <div>
          <span class="chapter-num">03</span>
          <h2>各技术方向核心建设伙伴</h2>
          <p class="section-desc">按成员在该方向所属仓库内的实际累计贡献整理，认识每个技术领域背后持续投入的建设者。</p>
        </div>
      </header>

      <div class="tracks-grid">
        <article v-for="tr in panorama.trackLeaders" :key="tr.track" class="panel track-card">
          <div class="track-card-head">
            <h3>{{ tr.track }}</h3>
            <span>{{ tr.totalContributors }} 人参与 · {{ tr.totalTrackContribs.toLocaleString('zh-CN') }} 次贡献</span>
          </div>
          <ul class="leader-list">
            <li
              v-for="(ld, idx) in tr.leaders.slice(0, 4)"
              :key="ld.id"
              class="leader-row"
              @click="pickMember(ld.id, true)"
            >
              <span class="ld-rank">{{ idx + 1 }}</span>
              <img :src="avatarUrl(ld.avatar, ld.id)" :alt="ld.name" loading="lazy" />
              <div class="ld-info">
                <div class="ld-top">
                  <strong>{{ ld.name }}</strong>
                  <span>{{ ld.trackContribs }} 次 ({{ ld.shareInTrack }}%)</span>
                </div>
                <div class="ld-sub">代表作：{{ ld.topRepo }}</div>
              </div>
            </li>
          </ul>
        </article>
      </div>
    </section>

    <!-- 04 · 社区贡献者角色与活跃检索 -->
    <section class="editorial-section">
      <header class="section-head">
        <div>
          <span class="chapter-num">04</span>
          <h2>社区贡献者角色与活跃检索</h2>
          <p class="section-desc">按社区角色或参与维度浏览伙伴，点击卡片即可在上方雷达图中查看其五维特点。</p>
        </div>
        <div class="controls-row">
          <select v-model="rosterArchetype" class="track-select" aria-label="按生态角色筛选">
            <option value="">全部角色 ({{ panorama.members.length }})</option>
            <option v-for="a in panorama.archetypeSummary" :key="a.archetype" :value="a.archetype">
              {{ a.archetype }} ({{ a.count }})
            </option>
          </select>
          <select v-model="rosterSort" class="track-select" aria-label="排序维度">
            <option value="influenceScore">按综合活跃指数</option>
            <option value="validCommits">按阶段有效提交</option>
            <option value="contributions">按累计贡献次数</option>
            <option value="reposCount">按参与仓库数量</option>
            <option value="collaborators">按共同协作伙伴数</option>
            <option value="activePeriods">按持续活跃期数</option>
          </select>
        </div>
      </header>

      <div class="roster-grid">
        <div
          v-for="m in pagedRoster"
          :key="m.id"
          class="roster-card"
          :class="{ selected: m.id === selectedMemberId }"
          @click="pickMember(m.id, true)"
        >
          <div class="rc-head">
            <img :src="avatarUrl(m.avatar, m.id)" :alt="m.name" loading="lazy" />
            <div class="rc-title">
              <strong>{{ m.name }}</strong>
              <span>@{{ m.id }} · {{ m.primaryTrack }}</span>
            </div>
            <div class="rc-score" title="多维综合影响力指数">{{ m.influenceScore }}</div>
          </div>
          <div class="rc-metrics">
            <span>贡献 <b>{{ m.contributions }}</b></span>
            <span>有效 <b>{{ m.validCommits }}</b></span>
            <span>仓库 <b>{{ m.reposCount }}</b></span>
            <span>常青 <b>{{ m.activePeriods }}/6期</b></span>
          </div>
          <div class="rc-foot">
            <span class="rc-arch" :style="{ color: archetypeColor(m.archetype) }">● {{ m.archetype }}</span>
            <span class="rc-repos">{{ m.topRepos.slice(0, 2).map(r => r.name).join(' · ') || '社区贡献' }}</span>
          </div>
        </div>
      </div>

      <div v-if="totalRosterPages > 1" class="pager">
        <button type="button" :disabled="rosterPage <= 1" @click="rosterPage--">上一页</button>
        <span>第 {{ rosterPage }} / {{ totalRosterPages }} 页（共 {{ filteredRoster.length }} 位成员）</span>
        <button type="button" :disabled="rosterPage >= totalRosterPages" @click="rosterPage++">下一页</button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.member-panorama {
  margin-top: 8px;
}

.panorama-tabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 18px;
}

.p-tab {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 16px;
  border: 1px solid var(--vp-c-divider);
  border-top: 2px solid var(--vp-c-divider);
  border-radius: 3px;
  background: var(--vp-c-bg-soft);
  text-decoration: none !important;
  transition: border-color 0.15s, background 0.15s;
}

.p-tab:hover {
  border-color: var(--vp-c-brand-1);
}

.p-tab.active {
  background: var(--vp-c-bg);
  border-color: var(--vp-c-text-1);
  border-top: 3px solid var(--editorial-red);
}

.p-tab-num {
  font: italic 700 24px/1 Georgia, serif;
  color: var(--editorial-red);
}

.p-tab strong {
  display: block;
  font-family: var(--editorial-serif);
  font-size: 15px;
  color: var(--vp-c-text-1);
}

.p-tab small {
  display: block;
  margin-top: 2px;
  font-size: 11px;
  color: var(--vp-c-text-2);
}

.editorial-note {
  padding: 14px 18px;
  margin-bottom: 24px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  border-left: 3px solid var(--editorial-red);
  border-radius: 3px;
}

.editorial-note p {
  margin: 6px 0 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--vp-c-text-2);
}

.note-tag {
  display: inline-block;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--editorial-red);
}

.kpi-strip {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  border-top: 2px solid var(--vp-c-text-1);
  border-bottom: 1px solid var(--vp-c-text-1);
  padding: 18px 0;
  margin-bottom: 36px;
}

.kpi-cell {
  display: flex;
  flex-direction: column;
  padding: 2px 16px;
  border-right: 1px solid var(--vp-c-divider);
  min-width: 0;
}

.kpi-cell:first-child { padding-left: 4px; }
.kpi-cell:last-child { border-right: 0; padding-right: 4px; }
.kpi-label { font-size: 12px; font-weight: 600; color: var(--vp-c-text-2); }

.kpi-num {
  margin: 6px 0 4px;
  font-family: Georgia, var(--editorial-serif);
  font-size: clamp(22px, 2.1vw, 30px);
  font-weight: 700;
  line-height: 1.25;
  color: var(--vp-c-text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.kpi-num.selected-name {
  font-family: var(--editorial-serif);
  font-size: 22px;
}

.kpi-num small { font-size: 13px; font-weight: 500; color: var(--vp-c-text-2); }
.kpi-sub { font-size: 11px; line-height: 1.5; color: var(--vp-c-text-3); }

.editorial-section { margin-bottom: 44px; }

.section-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--vp-c-divider);
}

.chapter-num {
  display: inline-block;
  font: italic 700 28px/1 Georgia, serif;
  color: var(--editorial-red);
  margin-bottom: 4px;
}

.section-head h2 {
  margin: 0 !important;
  padding: 0 !important;
  border: 0 !important;
  font-family: var(--editorial-serif);
  font-size: 24px;
  font-weight: 800;
  letter-spacing: -0.03em;
  color: var(--vp-c-text-1);
}

.section-desc {
  margin: 6px 0 0 !important;
  font-size: 13px;
  line-height: 1.65 !important;
  color: var(--vp-c-text-2);
  max-width: 720px;
}

.controls-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.track-select {
  padding: 6px 10px;
  font-size: 12px;
  font-weight: 600;
  color: var(--vp-c-text-1);
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  border-radius: 3px;
  cursor: pointer;
}

.segmented {
  display: inline-flex;
  border: 1px solid var(--vp-c-divider);
  border-radius: 3px;
  overflow: hidden;
  background: var(--vp-c-bg-soft);
}

.segmented button {
  padding: 6px 11px;
  font-size: 12px;
  font-weight: 600;
  color: var(--vp-c-text-2);
  background: transparent;
  border: 0;
  border-right: 1px solid var(--vp-c-divider);
  cursor: pointer;
}

.segmented button:last-child { border-right: 0; }
.segmented button.active { background: var(--vp-c-brand-1); color: #fff; }
.dark .segmented button.active { color: #172629; }

.grid-12 {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 16px;
}

.span-8 { grid-column: span 8; }
.span-6 { grid-column: span 6; }
.span-4 { grid-column: span 4; }

.panel {
  border: 1px solid var(--vp-c-divider);
  border-top: 2px solid var(--vp-c-text-1);
  border-radius: 3px;
  padding: 14px 16px 12px;
  background: transparent;
  min-width: 0;
}

.panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
  flex-wrap: wrap;
}

.panel-head h3 {
  margin: 0 !important;
  font-family: var(--editorial-serif);
  font-size: 16px;
  font-weight: 800;
  color: var(--vp-c-text-1);
}

.panel-meta { font-size: 11px; color: var(--vp-c-text-3); }
.weight-hint {
  margin: 8px 0 0 !important;
  padding-top: 7px;
  border-top: 1px dashed var(--vp-c-divider);
  font-size: 11px;
  line-height: 1.5 !important;
  color: var(--vp-c-text-3);
}
.chart-box { width: 100%; min-width: 0; }
.h-420 { height: 420px; }
.h-300 { height: 300px; }
.h-215 { height: 215px; }

/* Inspector Panel */
.inspector-panel {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.inspector-search {
  position: relative;
  margin-bottom: 10px;
}

.inspector-search input {
  width: 100%;
  padding: 7px 10px;
  font-size: 12px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 3px;
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
}

.search-dropdown {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  z-index: 25;
  background: var(--vp-c-bg-elv);
  border: 1px solid var(--vp-c-divider);
  border-radius: 3px;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.12);
}

.search-dropdown button {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 7px 10px;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}

.search-dropdown button:hover { background: var(--vp-c-brand-soft); }
.search-dropdown img { width: 22px; height: 22px; border-radius: 50%; object-fit: cover; }
.search-dropdown span { flex: 1; color: var(--vp-c-text-1); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.search-dropdown small { color: var(--vp-c-text-3); }
.search-dropdown strong { font-family: Georgia, serif; color: var(--vp-c-brand-1); }

.inspector-profile {
  display: flex;
  align-items: center;
  gap: 12px;
  padding-bottom: 8px;
  border-bottom: 1px dashed var(--vp-c-divider);
}

.insp-avatar {
  width: 50px;
  height: 50px;
  border-radius: 50%;
  object-fit: cover;
  border: 1.5px solid var(--vp-c-text-1);
  flex-shrink: 0;
}

.insp-meta { min-width: 0; flex: 1; }
.insp-title-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.insp-title-row h4 { margin: 0 !important; font-family: var(--editorial-serif); font-size: 16px; color: var(--vp-c-text-1); }
.arch-badge { padding: 1px 6px; border: 1px solid; border-radius: 2px; font-size: 10px; font-weight: 700; }
.insp-handle { display: block; font-size: 11px; color: var(--vp-c-text-3); margin-top: 2px; }
.insp-kpis { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 5px; font-size: 11px; color: var(--vp-c-text-2); }
.insp-kpis strong { font-family: Georgia, serif; color: var(--vp-c-text-1); }

.period-mini {
  padding: 8px 10px;
  background: var(--vp-c-bg-soft);
  border-radius: 3px;
  margin-top: 4px;
}

.mini-title { display: block; font-size: 10px; color: var(--vp-c-text-3); margin-bottom: 6px; }
.period-bars { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; text-align: center; }
.p-bar-col { display: flex; flex-direction: column; align-items: center; }
.p-val { font-family: Georgia, serif; font-size: 10px; color: var(--vp-c-text-2); line-height: 1.2; }
.p-track { width: 14px; height: 26px; background: var(--vp-c-bg); border: 1px solid var(--vp-c-divider); border-radius: 2px; display: flex; align-items: flex-end; overflow: hidden; margin: 2px 0; }
.p-fill { width: 100%; transition: height 0.25s; }
.p-lbl { font-size: 9px; color: var(--vp-c-text-3); }

.insp-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 10px;
}

.action-link {
  text-align: center;
  padding: 6px 8px;
  font-size: 12px;
  font-weight: 600;
  border: 1px solid var(--vp-c-divider);
  border-radius: 3px;
  color: var(--vp-c-text-1) !important;
  text-decoration: none !important;
}

.action-link:hover { border-color: var(--vp-c-brand-1); color: var(--vp-c-brand-1) !important; }
.action-link.primary { background: var(--editorial-blue); border-color: var(--editorial-blue); color: #fff !important; }

/* Track Pillars 4-col Widescreen Grid */
.tracks-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

.track-card-head {
  margin-bottom: 10px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--vp-c-divider);
}

.track-card-head h3 {
  margin: 0 !important;
  font-family: var(--editorial-serif);
  font-size: 15px;
  font-weight: 800;
  color: var(--vp-c-text-1);
}

.track-card-head span {
  display: block;
  font-size: 11px;
  color: var(--vp-c-text-3);
  margin-top: 2px;
}

.leader-list {
  list-style: none !important;
  padding: 0 !important;
  margin: 0 !important;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.leader-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 6px;
  margin: 0 !important;
  border-radius: 3px;
  cursor: pointer;
  transition: background 0.15s;
}

.leader-row:hover { background: var(--vp-c-bg-soft); }
.ld-rank { font: italic 700 13px Georgia, serif; color: var(--editorial-red); width: 14px; flex-shrink: 0; }
.leader-row img { width: 28px; height: 28px; border-radius: 50%; object-fit: cover; flex-shrink: 0; }
.ld-info { flex: 1; min-width: 0; }
.ld-top { display: flex; justify-content: space-between; gap: 4px; font-size: 12px; }
.ld-top strong { color: var(--vp-c-text-1); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ld-top span { font-family: Georgia, serif; font-size: 11px; color: var(--vp-c-brand-1); white-space: nowrap; }
.ld-sub { font-size: 10px; color: var(--vp-c-text-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* Roster 4-col Widescreen Grid */
.roster-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.roster-card {
  padding: 12px 14px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 3px;
  background: var(--vp-c-bg);
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}

.roster-card:hover,
.roster-card.selected {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-bg-soft);
}

.rc-head { display: flex; align-items: center; gap: 10px; }
.rc-head img { width: 36px; height: 36px; border-radius: 50%; object-fit: cover; flex-shrink: 0; }
.rc-title { flex: 1; min-width: 0; }
.rc-title strong { display: block; font-size: 13px; color: var(--vp-c-text-1); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rc-title span { display: block; font-size: 11px; color: var(--vp-c-text-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rc-score { font: 700 18px Georgia, serif; color: var(--editorial-blue); }
.dark .rc-score { color: var(--vp-c-brand-1); }

.rc-metrics {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 4px 8px;
  margin: 10px 0 8px;
  padding: 7px 8px;
  background: var(--vp-c-bg-soft);
  border-radius: 2px;
  font-size: 11px;
  color: var(--vp-c-text-2);
}

.rc-metrics b { font-family: Georgia, serif; color: var(--vp-c-text-1); }
.rc-foot { display: flex; justify-content: space-between; align-items: center; gap: 6px; font-size: 10px; }
.rc-arch { font-weight: 700; white-space: nowrap; }
.rc-repos { color: var(--vp-c-text-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.pager {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 14px;
  margin-top: 18px;
  font-size: 12px;
  color: var(--vp-c-text-2);
}

.pager button {
  padding: 5px 12px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 3px;
  color: var(--vp-c-brand-1);
  cursor: pointer;
}

.pager button:disabled { opacity: 0.4; cursor: not-allowed; }

@media (max-width: 1100px) {
  .kpi-strip { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px 0; }
  .span-8, .span-6, .span-4 { grid-column: span 12; }
  .tracks-grid, .roster-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .section-head { flex-direction: column; align-items: flex-start; }
}

@media (max-width: 640px) {
  .panorama-tabs, .kpi-strip, .tracks-grid, .roster-grid {
    grid-template-columns: 1fr;
  }
}
</style>
