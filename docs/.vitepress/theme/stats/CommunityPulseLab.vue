<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import { useData, withBase } from 'vitepress'
import * as echarts from 'echarts'
import { data as pulse } from './communityPulse.data.mjs'
import { getChartTheme } from '../utils/chartTheme'

const { isDark } = useData()

// Interactive controls
const starRange = ref('all') // 'all' | '3y' | '12m'
const trackMetric = ref('recent3mStars') // 'recent3mStars' | 'totalStars'
const originTab = ref('orgs') // 'orgs' | 'cities'
const rhythmTab = ref('hourly') // 'hourly' | 'punch'

// DOM refs for ECharts
const rootRef = ref(null)
const starChartRef = ref(null)
const tierChartRef = ref(null)
const trackChartRef = ref(null)
const healthChartRef = ref(null)
const retentionChartRef = ref(null)
const originChartRef = ref(null)
const rhythmChartRef = ref(null)
const weeklyRepoChartRef = ref(null)

const instances = new Map()
let resizeObserver = null
let disposed = false

function formatWan(val) {
  const n = Number(val) || 0
  if (Math.abs(n) >= 10000) return `${(n / 10000).toFixed(2)} 万`
  return n.toLocaleString('zh-CN')
}

function formatAxisCompact(val) {
  const n = Number(val) || 0
  if (Math.abs(n) >= 10000) return `${Number((n / 10000).toFixed(1))}w`
  if (Math.abs(n) >= 1000) return `${Number((n / 1000).toFixed(1))}k`
  return String(n)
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

const filteredTimeline = computed(() => {
  const list = pulse.starTimeline || []
  if (starRange.value === '12m') return list.slice(-12)
  if (starRange.value === '3y') return list.slice(-36)
  return list
})

const sectorBreakdown = computed(() => {
  const s = pulse.origins?.sectorCounts || { academia: 0, industry: 0, community: 0 }
  const total = Math.max(1, s.academia + s.industry + s.community)
  return [
    { label: '高校与科研院所', count: s.academia, pct: ((s.academia / total) * 100).toFixed(1) },
    { label: '科技企业与机构', count: s.industry, pct: ((s.industry / total) * 100).toFixed(1) },
    { label: '开源社区组织', count: s.community, pct: ((s.community / total) * 100).toFixed(1) }
  ]
})

const commitTypeBreakdown = computed(() => {
  const list = pulse.weeklyPulse?.commitTypes || []
  const sum = Math.max(1, list.reduce((s, x) => s + x.value, 0))
  return list.map(item => ({
    ...item,
    pct: Number(((item.value / sum) * 100).toFixed(1))
  }))
})

function baseTooltip(theme) {
  return {
    backgroundColor: theme.paper,
    borderColor: theme.rule,
    borderWidth: 1,
    textStyle: { color: theme.ink, fontSize: 12, fontFamily: theme.font },
    extraCssText: 'border-radius: 3px; box-shadow: 0 6px 18px rgba(0,0,0,0.10);'
  }
}

function renderStarChart() {
  const chart = getOrCreateChart('star', starChartRef.value)
  if (!chart) return
  const theme = getChartTheme(isDark.value)
  const rows = filteredTimeline.value
  const months = rows.map(r => r.month)

  chart.setOption({
    backgroundColor: 'transparent',
    textStyle: { fontFamily: theme.font, color: theme.text },
    tooltip: {
      ...baseTooltip(theme),
      trigger: 'axis',
      axisPointer: { type: 'cross', lineStyle: { color: theme.rule } },
      formatter: params => {
        const title = params[0]?.axisValueLabel || ''
        const lines = params.map(p => {
          const unit = p.seriesName.includes('累计') ? 'Stars' : '新增 Stars'
          return `${p.marker} ${p.seriesName}：<strong>${Number(p.value || 0).toLocaleString('zh-CN')}</strong> ${unit}`
        })
        return `<div style="font-weight:700;margin-bottom:4px">${title}</div>${lines.join('<br/>')}`
      }
    },
    legend: {
      top: 0,
      left: 'center',
      itemWidth: 12,
      itemHeight: 8,
      textStyle: { color: theme.text, fontSize: 12 }
    },
    grid: { left: 10, right: 14, top: 48, bottom: starRange.value === 'all' ? 52 : 24, containLabel: true },
    xAxis: {
      type: 'category',
      data: months,
      axisLine: { lineStyle: { color: theme.rule } },
      axisTick: { show: false },
      axisLabel: {
        color: theme.text,
        fontSize: 11,
        hideOverlap: true,
        showMaxLabel: true,
        formatter: v => {
          const [y, m] = String(v).split('-')
          return `${y.slice(2)}/${String(m).padStart(2, '0')}`
        }
      }
    },
    yAxis: [
      {
        type: 'value',
        name: '累计总 Stars',
        nameTextStyle: { color: theme.text, fontSize: 11, align: 'left' },
        splitNumber: 4,
        axisLabel: { color: theme.text, fontSize: 11, formatter: formatAxisCompact },
        splitLine: { lineStyle: { color: theme.rule, type: 'dashed', opacity: 0.6 } }
      },
      {
        type: 'value',
        name: '单月净增',
        nameTextStyle: { color: theme.text, fontSize: 11, align: 'right' },
        splitNumber: 4,
        axisLabel: { color: theme.text, fontSize: 11, formatter: formatAxisCompact },
        splitLine: { show: false }
      }
    ],
    dataZoom: starRange.value === 'all'
      ? [{
          type: 'slider',
          xAxisIndex: 0,
          bottom: 4,
          height: 18,
          borderColor: 'transparent',
          backgroundColor: theme.soft,
          fillerColor: isDark.value ? 'rgba(142,180,237,0.16)' : 'rgba(39,101,189,0.12)',
          showDetail: false
        }]
      : [],
    series: [
      {
        name: '单月净增 Star',
        type: 'bar',
        yAxisIndex: 1,
        barMaxWidth: 14,
        itemStyle: {
          color: isDark.value ? 'rgba(237, 135, 111, 0.52)' : 'rgba(222, 81, 60, 0.42)',
          borderRadius: [2, 2, 0, 0]
        },
        data: rows.map(r => r.gain)
      },
      {
        name: '组织累计 Stars',
        type: 'line',
        yAxisIndex: 0,
        smooth: 0.25,
        showSymbol: false,
        lineStyle: { width: 2.5, color: theme.palette[0] },
        itemStyle: { color: theme.palette[0] },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: isDark.value ? 'rgba(142,180,237,0.25)' : 'rgba(39,101,189,0.18)' },
            { offset: 1, color: 'rgba(39,101,189,0.00)' }
          ])
        },
        data: rows.map(r => r.total)
      }
    ]
  }, true)
}

function renderTierChart() {
  const chart = getOrCreateChart('tier', tierChartRef.value)
  if (!chart) return
  const theme = getChartTheme(isDark.value)
  const tiers = [...(pulse.starTiers || [])].reverse()

  chart.setOption({
    backgroundColor: 'transparent',
    textStyle: { fontFamily: theme.font, color: theme.text },
    tooltip: {
      ...baseTooltip(theme),
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: params => {
        const idx = params[0]?.dataIndex ?? 0
        const t = tiers[idx]
        if (!t) return ''
        return `<div style="font-weight:700;margin-bottom:4px">${t.label}</div>
          仓库数量：<strong>${t.repoCount}</strong> 个<br/>
          合计 Stars：<strong>${t.stars.toLocaleString('zh-CN')}</strong> (${t.starShare}%)`
      }
    },
    legend: {
      top: 0,
      left: 'center',
      itemWidth: 10,
      itemHeight: 8,
      textStyle: { color: theme.text, fontSize: 11 }
    },
    grid: { left: 6, right: 44, top: 38, bottom: 16, containLabel: true },
    xAxis: {
      type: 'value',
      max: 100,
      axisLabel: { color: theme.text, fontSize: 10, formatter: '{value}%' },
      splitLine: { lineStyle: { color: theme.rule, type: 'dashed', opacity: 0.5 } }
    },
    yAxis: {
      type: 'category',
      data: tiers.map(t => t.label),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: theme.ink, fontSize: 11 }
    },
    series: [
      {
        name: '占总 Star 比重',
        type: 'bar',
        barMaxWidth: 13,
        itemStyle: { color: theme.palette[0], borderRadius: [0, 2, 2, 0] },
        label: { show: true, position: 'right', color: theme.text, fontSize: 10, formatter: '{c}%' },
        data: tiers.map(t => t.starShare)
      },
      {
        name: '占仓库总数比重',
        type: 'bar',
        barMaxWidth: 13,
        itemStyle: { color: theme.palette[2], borderRadius: [0, 2, 2, 0] },
        data: tiers.map(t => Number(((t.repoCount / Math.max(1, pulse.summary.totalRepositories)) * 100).toFixed(1)))
      }
    ]
  }, true)
}

function renderTrackChart() {
  const chart = getOrCreateChart('track', trackChartRef.value)
  if (!chart) return
  const theme = getChartTheme(isDark.value)
  const tracks = pulse.domainMatrix || []
  const yField = trackMetric.value
  const yName = yField === 'recent3mStars' ? '近 3 个月新增 Stars' : '赛道累计总 Stars'

  const avgX = tracks.reduce((s, t) => s + t.contributors, 0) / Math.max(1, tracks.length)
  const avgY = tracks.reduce((s, t) => s + (t[yField] || 0), 0) / Math.max(1, tracks.length)

  chart.setOption({
    backgroundColor: 'transparent',
    textStyle: { fontFamily: theme.font, color: theme.text },
    tooltip: {
      ...baseTooltip(theme),
      trigger: 'item',
      formatter: p => {
        const d = p.data?.raw
        if (!d) return ''
        return `<div style="font-weight:700;margin-bottom:4px">${d.track}</div>
          活跃贡献者：<strong>${d.contributors}</strong> 人<br/>
          赛道仓库数：<strong>${d.repoCount}</strong> 个<br/>
          累计总 Stars：<strong>${d.totalStars.toLocaleString('zh-CN')}</strong><br/>
          近 3 月净增：<strong>+${d.recent3mStars.toLocaleString('zh-CN')}</strong><br/>
          代表项目：<span style="color:${theme.text}">${d.topRepos.join('、')}</span>`
      }
    },
    grid: { left: 10, right: 30, top: 36, bottom: 28, containLabel: true },
    xAxis: {
      type: 'value',
      max: v => Math.ceil(v.max * 1.12),
      name: '参与贡献者人数',
      nameLocation: 'middle',
      nameGap: 24,
      nameTextStyle: { color: theme.text, fontSize: 11 },
      axisLabel: { color: theme.text, fontSize: 11 },
      splitLine: { lineStyle: { color: theme.rule, type: 'dashed', opacity: 0.45 } }
    },
    yAxis: {
      type: 'value',
      max: v => Math.ceil(v.max * 1.15),
      name: yName,
      nameTextStyle: { color: theme.text, fontSize: 11, align: 'left' },
      axisLabel: { color: theme.text, fontSize: 11, formatter: formatAxisCompact },
      splitLine: { lineStyle: { color: theme.rule, type: 'dashed', opacity: 0.45 } }
    },
    series: [{
      type: 'scatter',
      symbolSize: val => Math.max(15, Math.min(50, Math.sqrt(val[2]) * 9)),
      label: {
        show: true,
        position: 'top',
        distance: 4,
        color: theme.ink,
        fontSize: 11,
        formatter: p => p.data.raw.track
      },
      labelLayout: { hideOverlap: true, moveOverlap: 'shiftY' },
      markLine: {
        silent: true,
        symbol: 'none',
        lineStyle: { color: theme.rule, type: 'dotted', width: 1.2 },
        label: { show: false },
        data: [{ xAxis: avgX }, { yAxis: avgY }]
      },
      data: tracks.map((t, idx) => ({
        value: [t.contributors, t[yField] || 0, t.repoCount],
        raw: t,
        itemStyle: {
          color: theme.palette[idx % theme.palette.length],
          opacity: 0.86,
          borderColor: theme.paper,
          borderWidth: 1.5
        }
      }))
    }]
  }, true)
}

function renderHealthChart() {
  const chart = getOrCreateChart('health', healthChartRef.value)
  if (!chart) return
  const theme = getChartTheme(isDark.value)
  const items = pulse.repoHealth || []

  const groups = [
    { name: '众创共建', color: theme.palette[2] },
    { name: '核心领航', color: theme.palette[0] },
    { name: '核心单点 (需接力)', color: theme.palette[1] }
  ]

  chart.off('click')
  chart.on('click', params => {
    const repoName = params.data?.raw?.name
    if (repoName) window.open(`https://github.com/datawhalechina/${repoName}`, '_blank', 'noopener')
  })

  chart.setOption({
    backgroundColor: 'transparent',
    textStyle: { fontFamily: theme.font, color: theme.text },
    tooltip: {
      ...baseTooltip(theme),
      trigger: 'item',
      formatter: p => {
        const d = p.data?.raw
        if (!d) return ''
        return `<div style="font-weight:700;margin-bottom:4px">${d.name} <span style="font-weight:400;color:${theme.text}">(${d.track})</span></div>
          项目 Stars：<strong>${d.stars.toLocaleString('zh-CN')}</strong><br/>
          贡献者人数：<strong>${d.contributors}</strong> 人（巴士系数 <strong>${d.busFactor}</strong>）<br/>
          共创均衡度：<strong>${d.coCreationIndex}%</strong>（榜首 ${d.top1User} 占 ${d.top1Share}%）<br/>
          <span style="font-size:11px;color:${theme.palette[0]}">点击打开 GitHub 仓库 ↗</span>`
      }
    },
    legend: {
      top: 0,
      left: 'center',
      itemWidth: 10,
      itemHeight: 10,
      textStyle: { color: theme.text, fontSize: 11 }
    },
    grid: { left: 10, right: 24, top: 48, bottom: 28, containLabel: true },
    xAxis: {
      type: 'log',
      min: 1,
      logBase: 2,
      name: '参与贡献者人数（对数刻度）',
      nameLocation: 'middle',
      nameGap: 24,
      nameTextStyle: { color: theme.text, fontSize: 11 },
      axisLabel: { color: theme.text, fontSize: 11, formatter: v => `${v}` },
      splitLine: { lineStyle: { color: theme.rule, type: 'dashed', opacity: 0.45 } }
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: 100,
      name: '共创均衡指数',
      nameTextStyle: { color: theme.text, fontSize: 11, align: 'left' },
      axisLabel: { color: theme.text, fontSize: 11, formatter: '{value}%' },
      splitLine: { lineStyle: { color: theme.rule, type: 'dashed', opacity: 0.45 } }
    },
    series: groups.map(g => ({
      name: g.name,
      type: 'scatter',
      symbolSize: val => Math.max(11, Math.min(44, Math.sqrt(val[2] / 260) * 4.2)),
      itemStyle: { color: g.color, opacity: 0.84, borderColor: theme.paper, borderWidth: 1 },
      label: {
        show: true,
        position: 'top',
        color: theme.ink,
        fontSize: 10,
        formatter: p => p.data.raw.stars >= 12000 ? p.data.raw.name : ''
      },
      labelLayout: { hideOverlap: true },
      data: items
        .filter(it => it.healthType === g.name)
        .map(it => ({
          value: [Math.max(1, it.contributors), it.coCreationIndex, it.stars],
          raw: it
        }))
    }))
  }, true)
}

function renderRetentionChart() {
  const chart = getOrCreateChart('retention', retentionChartRef.value)
  if (!chart) return
  const theme = getChartTheme(isDark.value)
  const rows = pulse.periodEvolution || []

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
        return `<div style="font-weight:700;margin-bottom:4px">${r.fullLabel}</div>
          活跃总人数：<strong>${r.total}</strong> 人（卓越 ${r.outstanding} / 优秀 ${r.excellent} / 活跃 ${r.active}）<br/>
          当期新面孔：<strong>${r.newContributors}</strong> 人<br/>
          跨期留存伙伴：<strong>${r.retainedContributors}</strong> 人${r.retentionRate != null ? `（老成员占比 ${r.retentionRate}%）` : '（统计基期）'}<br/>
          有效代码提交：<strong>${r.validCommits.toLocaleString('zh-CN')}</strong> 次`
      }
    },
    legend: {
      top: 0,
      left: 'center',
      itemWidth: 11,
      itemHeight: 8,
      textStyle: { color: theme.text, fontSize: 11 }
    },
    grid: { left: 8, right: 14, top: 48, bottom: 18, containLabel: true },
    xAxis: {
      type: 'category',
      data: rows.map(r => r.label),
      axisLine: { lineStyle: { color: theme.rule } },
      axisTick: { show: false },
      axisLabel: { color: theme.text, fontSize: 11 }
    },
    yAxis: [
      {
        type: 'value',
        name: '贡献者人数',
        nameTextStyle: { color: theme.text, fontSize: 11, align: 'left' },
        axisLabel: { color: theme.text, fontSize: 11 },
        splitLine: { lineStyle: { color: theme.rule, type: 'dashed', opacity: 0.5 } }
      },
      {
        type: 'value',
        name: '有效提交',
        nameTextStyle: { color: theme.text, fontSize: 11, align: 'right' },
        axisLabel: { color: theme.text, fontSize: 11, formatter: formatAxisCompact },
        splitLine: { show: false }
      }
    ],
    series: [
      {
        name: '跨期留存伙伴',
        type: 'bar',
        stack: 'people',
        barMaxWidth: 28,
        itemStyle: { color: theme.palette[0] },
        data: rows.map(r => r.retainedContributors)
      },
      {
        name: '当期新晋面孔',
        type: 'bar',
        stack: 'people',
        barMaxWidth: 28,
        itemStyle: { color: theme.palette[2], borderRadius: [2, 2, 0, 0] },
        data: rows.map(r => r.newContributors)
      },
      {
        name: '当期有效提交数',
        type: 'line',
        yAxisIndex: 1,
        smooth: 0.2,
        symbolSize: 6,
        lineStyle: { width: 2.2, color: theme.palette[1] },
        itemStyle: { color: theme.palette[1] },
        data: rows.map(r => r.validCommits)
      }
    ]
  }, true)
}

function renderOriginChart() {
  const chart = getOrCreateChart('origin', originChartRef.value)
  if (!chart) return
  const theme = getChartTheme(isDark.value)
  const raw = originTab.value === 'orgs'
    ? (pulse.origins?.topOrganizations || [])
    : (pulse.origins?.topCities || [])
  const rows = [...raw].slice(0, 10).reverse()
  const barColor = originTab.value === 'orgs' ? theme.palette[0] : theme.palette[2]

  chart.setOption({
    backgroundColor: 'transparent',
    textStyle: { fontFamily: theme.font, color: theme.text },
    tooltip: {
      ...baseTooltip(theme),
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: p => `${p[0]?.name}：<strong>${p[0]?.value}</strong> 位公开标注成员`
    },
    grid: { left: 8, right: 42, top: 10, bottom: 10, containLabel: true },
    xAxis: {
      type: 'value',
      minInterval: 1,
      axisLabel: { color: theme.text, fontSize: 10 },
      splitLine: { lineStyle: { color: theme.rule, type: 'dashed', opacity: 0.45 } }
    },
    yAxis: {
      type: 'category',
      data: rows.map(r => r.name),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: theme.ink, fontSize: 11, width: 125, overflow: 'truncate' }
    },
    series: [{
      type: 'bar',
      barMaxWidth: 15,
      itemStyle: { color: barColor, borderRadius: [0, 2, 2, 0] },
      label: { show: true, position: 'right', color: theme.text, fontSize: 11 },
      data: rows.map(r => r.count)
    }]
  }, true)
}

function renderRhythmChart() {
  const chart = getOrCreateChart('rhythm', rhythmChartRef.value)
  if (!chart) return
  const theme = getChartTheme(isDark.value)

  if (rhythmTab.value === 'hourly') {
    const rows = pulse.weeklyPulse?.hourlyCommits || []
    chart.setOption({
      backgroundColor: 'transparent',
      textStyle: { fontFamily: theme.font, color: theme.text },
      tooltip: {
        ...baseTooltip(theme),
        trigger: 'axis',
        formatter: p => {
          const h = Number(p[0]?.dataIndex ?? 0)
          const next = (h + 1) % 24
          const tag = (h >= 22 || h < 6) ? ' · 深夜夜猫时段' : (h >= 19 ? ' · 晚间开源黄金档' : '')
          return `<strong>${String(h).padStart(2, '0')}:00 – ${String(next).padStart(2, '0')}:00</strong> (UTC+8)${tag}<br/>提交次数：<strong>${p[0]?.value || 0}</strong> 次`
        }
      },
      grid: { left: 8, right: 14, top: 26, bottom: 20, containLabel: true },
      xAxis: {
        type: 'category',
        data: rows.map(r => `${String(r.hour).padStart(2, '0')}:00`),
        axisLine: { lineStyle: { color: theme.rule } },
        axisTick: { show: false },
        axisLabel: { color: theme.text, fontSize: 10, interval: 2 }
      },
      yAxis: {
        type: 'value',
        name: '提交次数 (东八区)',
        nameTextStyle: { color: theme.text, fontSize: 11, align: 'left' },
        axisLabel: { color: theme.text, fontSize: 11 },
        splitLine: { lineStyle: { color: theme.rule, type: 'dashed', opacity: 0.5 } }
      },
      series: [{
        type: 'bar',
        barMaxWidth: 16,
        data: rows.map(r => ({
          value: r.commits,
          itemStyle: {
            color: (r.hour >= 22 || r.hour < 6)
              ? theme.palette[1]
              : (r.hour >= 19 ? theme.palette[0] : theme.palette[2]),
            borderRadius: [2, 2, 0, 0]
          }
        }))
      }]
    }, true)
  } else {
    const dates = (pulse.weeklyPulse?.dates || []).map(d => d.slice(5))
    const hours = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}h`)
    const punch = pulse.weeklyPulse?.punchCard || []
    const maxVal = Math.max(1, ...punch.map(x => x[2]))

    chart.setOption({
      backgroundColor: 'transparent',
      textStyle: { fontFamily: theme.font, color: theme.text },
      tooltip: {
        ...baseTooltip(theme),
        position: 'top',
        formatter: p => {
          const [h, dIdx, cnt] = p.value
          return `${dates[dIdx]} <strong>${String(h).padStart(2, '0')}:00</strong> (UTC+8)<br/>采样明细提交：<strong>${cnt}</strong> 次`
        }
      },
      grid: { left: 8, right: 14, top: 16, bottom: 24, containLabel: true },
      xAxis: {
        type: 'category',
        data: hours,
        axisLine: { lineStyle: { color: theme.rule } },
        axisTick: { show: false },
        axisLabel: { color: theme.text, fontSize: 10, interval: 2 },
        splitArea: { show: true, areaStyle: { color: ['transparent', 'rgba(128,128,128,0.03)'] } }
      },
      yAxis: {
        type: 'category',
        data: dates,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: theme.ink, fontSize: 11 }
      },
      visualMap: {
        min: 0,
        max: maxVal,
        show: false,
        inRange: {
          color: isDark.value
            ? ['rgba(142,180,237,0.06)', '#5d8bc8', '#8eb4ed', '#ed876f']
            : ['rgba(39,101,189,0.06)', '#79a5c8', '#2765bd', '#de513c']
        }
      },
      series: [{
        type: 'heatmap',
        data: punch,
        itemStyle: { borderRadius: 2, borderColor: theme.paper, borderWidth: 1.5 }
      }]
    }, true)
  }
}

function renderWeeklyRepoChart() {
  const chart = getOrCreateChart('weeklyRepo', weeklyRepoChartRef.value)
  if (!chart) return
  const theme = getChartTheme(isDark.value)
  const rows = [...(pulse.weeklyPulse?.activeRepos || [])].slice(0, 8).reverse()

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
        return `<div style="font-weight:700;margin-bottom:4px">${r.name}</div>
          近 7 天提交：<strong>${r.commits}</strong> 次<br/>
          参与开发者：<strong>${r.contributors}</strong> 人`
      }
    },
    grid: { left: 6, right: 72, top: 8, bottom: 10, containLabel: true },
    xAxis: {
      type: 'value',
      axisLabel: { color: theme.text, fontSize: 10 },
      splitLine: { lineStyle: { color: theme.rule, type: 'dashed', opacity: 0.45 } }
    },
    yAxis: {
      type: 'category',
      data: rows.map(r => r.name),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: theme.ink, fontSize: 11, width: 130, overflow: 'truncate' }
    },
    series: [{
      type: 'bar',
      barMaxWidth: 15,
      itemStyle: { color: theme.palette[0], borderRadius: [0, 2, 2, 0] },
      label: {
        show: true,
        position: 'right',
        color: theme.text,
        fontSize: 10,
        formatter: p => `${p.value} (${rows[p.dataIndex]?.contributors || 1}人)`
      },
      data: rows.map(r => r.commits)
    }]
  }, true)
}

function renderAll() {
  if (disposed) return
  renderStarChart()
  renderTierChart()
  renderTrackChart()
  renderHealthChart()
  renderRetentionChart()
  renderOriginChart()
  renderRhythmChart()
  renderWeeklyRepoChart()
}

watch(starRange, () => nextTick(renderStarChart))
watch(trackMetric, () => nextTick(renderTrackChart))
watch(originTab, () => nextTick(renderOriginChart))
watch(rhythmTab, () => nextTick(renderRhythmChart))
watch(isDark, () => nextTick(renderAll), { flush: 'post' })

onMounted(async () => {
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
  if (rootRef.value) {
    resizeObserver.observe(rootRef.value)
  }
})

onBeforeUnmount(() => {
  disposed = true
  resizeObserver?.disconnect()
  for (const inst of instances.values()) inst.dispose()
  instances.clear()
})
</script>

<template>
  <div ref="rootRef" class="pulse-editorial">
    <!-- 核心指标速览带 -->
    <section class="kpi-strip" aria-label="社区全局指标">
      <div class="kpi-cell">
        <span class="kpi-label">组织累计 Stars</span>
        <strong class="kpi-num">{{ formatWan(pulse.summary.totalStars) }}</strong>
        <span class="kpi-sub">覆盖 {{ pulse.summary.totalRepositories }} 个仓库 · 近 12 月 +{{ formatWan(pulse.summary.last12mStarGain) }}</span>
      </div>
      <div class="kpi-cell">
        <span class="kpi-label">已收录贡献者</span>
        <strong class="kpi-num">{{ pulse.summary.totalContributors }}</strong>
        <span class="kpi-sub">{{ pulse.summary.multiRepoContributors }} 人参与 2 个以上仓库跨项共建</span>
      </div>
      <div class="kpi-cell">
        <span class="kpi-label">跨周期常青伙伴</span>
        <strong class="kpi-num">{{ pulse.summary.evergreenContributors }}</strong>
        <span class="kpi-sub">在 3 期及以上阶段榜单中持续活跃</span>
      </div>
      <div class="kpi-cell">
        <span class="kpi-label">近 7 天开发脉冲</span>
        <strong class="kpi-num">{{ pulse.summary.weeklyCommits }} <small>commits</small></strong>
        <span class="kpi-sub">{{ pulse.summary.weeklyActiveUsers }} 位开发者活跃于 {{ pulse.summary.weeklyActiveRepos }} 个仓库</span>
      </div>
      <div class="kpi-cell">
        <span class="kpi-label">社区黄金开发时刻</span>
        <strong class="kpi-num">{{ String(pulse.summary.peakHour).padStart(2, '0') }}:00</strong>
        <span class="kpi-sub">东八区峰值 · 深夜提交占 {{ pulse.summary.nightRatio }}%</span>
      </div>
    </section>

    <!-- 01 · 全组织增长脉络与项目梯队 -->
    <section class="editorial-section">
      <header class="section-head">
        <div>
          <span class="chapter-num">01</span>
          <h2>全组织关注度脉络与项目金字塔</h2>
          <p class="section-desc">汇总全部 {{ pulse.summary.totalRepositories }} 个仓库自 2019 年以来的月度 Star 轨迹，还原社区整体增长波峰与头腰部梯队分布（截至 {{ pulse.summary.latestStarMonth }}）。</p>
        </div>
        <div class="segmented" role="group" aria-label="时间范围切换">
          <button type="button" :class="{ active: starRange === 'all' }" @click="starRange = 'all'">全周期 (2019–至今)</button>
          <button type="button" :class="{ active: starRange === '3y' }" @click="starRange = '3y'">近 3 年</button>
          <button type="button" :class="{ active: starRange === '12m' }" @click="starRange = '12m'">近 12 个月</button>
        </div>
      </header>

      <div class="grid-12">
        <article class="panel span-8">
          <div class="panel-head">
            <h3>Datawhale 全组织累计 Stars 与单月净增动能</h3>
            <span class="panel-meta">当月净增 +{{ pulse.summary.recentMonthStarGain.toLocaleString('zh-CN') }} Stars</span>
          </div>
          <div ref="starChartRef" class="chart-box h-340"></div>
        </article>

        <article class="panel span-4">
          <div class="panel-head">
            <h3>开源项目规模金字塔</h3>
            <span class="panel-meta">数量占比 vs Star 贡献度</span>
          </div>
          <div ref="tierChartRef" class="chart-box h-340"></div>
        </article>
      </div>
    </section>

    <!-- 02 · 技术赛道生态象限与仓库治理健康度 -->
    <section class="editorial-section">
      <header class="section-head">
        <div>
          <span class="chapter-num">02</span>
          <h2>技术赛道生态矩阵与项目治理健康度</h2>
          <p class="section-desc">将成员参与记录与仓库星标交叉关联：左图识别高潜爆发赛道，右图通过“共创均衡度”与“巴士系数”定位需要招募接力维护者的核心单点仓库。</p>
        </div>
        <div class="segmented" role="group" aria-label="赛道纵轴指标切换">
          <button type="button" :class="{ active: trackMetric === 'recent3mStars' }" @click="trackMetric = 'recent3mStars'">看近期热度 (近3月新增)</button>
          <button type="button" :class="{ active: trackMetric === 'totalStars' }" @click="trackMetric = 'totalStars'">看历史体量 (累计 Stars)</button>
        </div>
      </header>

      <div class="grid-12">
        <article class="panel span-6">
          <div class="panel-head">
            <h3>AI 技术赛道投入产出象限</h3>
            <span class="panel-meta">气泡大小 = 赛道仓库数 · 虚线为均值基准</span>
          </div>
          <div ref="trackChartRef" class="chart-box h-360"></div>
        </article>

        <article class="panel span-6">
          <div class="panel-head">
            <h3>重点仓库共创均衡度（Bus Factor 治理图）</h3>
            <span class="panel-meta">点击气泡可直达对应 GitHub 仓库</span>
          </div>
          <div ref="healthChartRef" class="chart-box h-360"></div>
        </article>
      </div>
    </section>

    <!-- 03 · 贡献者跨期演进与生源地画像 -->
    <section class="editorial-section">
      <header class="section-head">
        <div>
          <span class="chapter-num">03</span>
          <h2>贡献者跨期留存与社区生源画像</h2>
          <p class="section-desc">串联 2025–2026 各期有效提交榜单追踪人才留存漏斗，并基于成员公开资料还原高校学术力量与城市节点分布。</p>
        </div>
        <div class="segmented" role="group" aria-label="画像维度切换">
          <button type="button" :class="{ active: originTab === 'orgs' }" @click="originTab = 'orgs'">高校与机构 Top 10</button>
          <button type="button" :class="{ active: originTab === 'cities' }" @click="originTab = 'cities'">活跃城市与地区 Top 10</button>
        </div>
      </header>

      <div class="grid-12">
        <article class="panel span-7">
          <div class="panel-head">
            <h3>阶段活跃贡献者：新晋面孔 vs 跨期留存伙伴</h3>
            <span class="panel-meta">有效 commit ≥ 10 行代码变更</span>
          </div>
          <div ref="retentionChartRef" class="chart-box h-340"></div>
        </article>

        <article class="panel span-5">
          <div class="panel-head">
            <h3>{{ originTab === 'orgs' ? '活跃高校与机构分布' : '贡献者城市与地区节点' }}</h3>
            <span class="panel-meta">
              基于 {{ originTab === 'orgs' ? pulse.origins.orgFilledMembers : pulse.origins.locatedMembers }} 位公开资料成员
            </span>
          </div>
          <div class="sector-bar">
            <div v-for="sec in sectorBreakdown" :key="sec.label" class="sector-chip">
              <span>{{ sec.label }}</span>
              <strong>{{ sec.pct }}%</strong>
            </div>
          </div>
          <div ref="originChartRef" class="chart-box h-285"></div>
        </article>
      </div>
    </section>

    <!-- 04 · 近期开发脉冲与生产力工作流 -->
    <section class="editorial-section">
      <header class="section-head">
        <div>
          <span class="chapter-num">04</span>
          <h2>近期开发节律与工作流拆解</h2>
          <p class="section-desc">基于最近采集周期（截至 {{ pulse.summary.weeklyUpdatedAt }}）的东八区提交记录，呈现社区开发者的昼夜协作节律与活跃项目构成。</p>
        </div>
        <div class="segmented" role="group" aria-label="节律视图切换">
          <button type="button" :class="{ active: rhythmTab === 'hourly' }" @click="rhythmTab = 'hourly'">24 小时昼夜分布</button>
          <button type="button" :class="{ active: rhythmTab === 'punch' }" @click="rhythmTab = 'punch'">7 日 × 24h 热力矩阵</button>
        </div>
      </header>

      <div class="grid-12">
        <article class="panel span-7">
          <div class="panel-head">
            <h3>{{ rhythmTab === 'hourly' ? '东八区 24 小时代码提交节律' : '近 7 日 × 24 小时提交热力矩阵' }}</h3>
            <span class="panel-meta">蓝：晚间黄金档 (19–22h) · 红：深夜夜猫 (22–06h)</span>
          </div>
          <div ref="rhythmChartRef" class="chart-box h-320"></div>
        </article>

        <article class="panel span-5">
          <div class="panel-head">
            <h3>近 7 天最活跃仓库 & 提交语义构成</h3>
            <span class="panel-meta">括号内为本周参与人数</span>
          </div>
          <div ref="weeklyRepoChartRef" class="chart-box h-240"></div>
          <div class="workflow-pills">
            <div v-for="ct in commitTypeBreakdown" :key="ct.key" class="wf-pill">
              <span class="wf-name">{{ ct.name }}</span>
              <strong class="wf-val">{{ ct.pct }}%</strong>
            </div>
          </div>
        </article>
      </div>
    </section>
  </div>
</template>

<style scoped>
.pulse-editorial {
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
  border-top: 3px solid var(--editorial-blue);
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
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding: 14px 18px;
  margin-bottom: 24px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  border-left: 3px solid var(--editorial-blue);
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
  color: var(--vp-c-brand-1);
}

.note-back {
  white-space: nowrap;
  font-size: 13px;
  font-weight: 600;
  color: var(--vp-c-brand-1);
  text-decoration: underline;
  text-underline-offset: 4px;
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

.kpi-cell:first-child {
  padding-left: 4px;
}

.kpi-cell:last-child {
  border-right: 0;
  padding-right: 4px;
}

.kpi-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--vp-c-text-2);
}

.kpi-num {
  margin: 6px 0 4px;
  font-family: Georgia, var(--editorial-serif);
  font-size: clamp(22px, 2.1vw, 30px);
  font-weight: 700;
  line-height: 1.2;
  color: var(--vp-c-text-1);
  white-space: nowrap;
}

.kpi-num small {
  font-size: 13px;
  font-weight: 500;
  color: var(--vp-c-text-2);
}

.kpi-sub {
  font-size: 11px;
  line-height: 1.5;
  color: var(--vp-c-text-3);
}

.editorial-section {
  margin-bottom: 44px;
}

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

.segmented {
  display: inline-flex;
  flex-shrink: 0;
  border: 1px solid var(--vp-c-divider);
  border-radius: 3px;
  overflow: hidden;
  background: var(--vp-c-bg-soft);
}

.segmented button {
  padding: 6px 12px;
  font-size: 12px;
  font-weight: 600;
  color: var(--vp-c-text-2);
  background: transparent;
  border: 0;
  border-right: 1px solid var(--vp-c-divider);
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.segmented button:last-child {
  border-right: 0;
}

.segmented button:hover {
  color: var(--vp-c-brand-1);
}

.segmented button.active {
  background: var(--vp-c-brand-1);
  color: #fff;
}

.dark .segmented button.active {
  color: #172629;
}

.grid-12 {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 16px;
}

.span-8 { grid-column: span 8; }
.span-7 { grid-column: span 7; }
.span-6 { grid-column: span 6; }
.span-5 { grid-column: span 5; }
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
  margin-bottom: 10px;
  flex-wrap: wrap;
}

.panel-head h3 {
  margin: 0 !important;
  font-family: var(--editorial-serif);
  font-size: 16px;
  font-weight: 800;
  color: var(--vp-c-text-1);
}

.panel-meta {
  font-size: 11px;
  color: var(--vp-c-text-3);
}

.chart-box {
  width: 100%;
  min-width: 0;
}

.h-360 { height: 360px; }
.h-340 { height: 340px; }
.h-320 { height: 320px; }
.h-285 { height: 285px; }
.h-240 { height: 240px; }

.sector-bar {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 8px;
  padding: 7px 10px;
  background: var(--vp-c-bg-soft);
  border-radius: 3px;
}

.sector-chip {
  display: flex;
  flex-direction: column;
  font-size: 11px;
  color: var(--vp-c-text-2);
}

.sector-chip strong {
  font-family: Georgia, serif;
  font-size: 15px;
  color: var(--vp-c-text-1);
}

.workflow-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px dashed var(--vp-c-divider);
}

.wf-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  border-radius: 3px;
  font-size: 11px;
}

.wf-name {
  color: var(--vp-c-text-2);
}

.wf-val {
  font-family: Georgia, serif;
  color: var(--vp-c-text-1);
}

@media (max-width: 1024px) {
  .kpi-strip {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 16px 0;
  }
  .kpi-cell:nth-child(3) { border-right: 0; }
  .span-8, .span-7, .span-6, .span-5, .span-4 {
    grid-column: span 12;
  }
  .section-head {
    flex-direction: column;
    align-items: flex-start;
  }
}

@media (max-width: 640px) {
  .kpi-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .kpi-cell:nth-child(2n) { border-right: 0; }
  .editorial-note {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
