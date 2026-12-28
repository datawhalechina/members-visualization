<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useData, withBase } from 'vitepress'
import * as echarts from 'echarts'
import { data as catalog } from './projectCatalog.data.mjs'
import { getChartTheme } from '../utils/chartTheme'

const { isDark } = useData()

const searchQuery = ref('')
const selectedTrack = ref('')
const quickTag = ref('') // '' | 'active_now' | 'co_created' | 'needs_relay' | 'rising_star'
const sortBy = ref('stars') // 'stars' | 'recent3mStars' | 'contributorCount' | 'weeklyCommits'
const currentPage = ref(1)
const pageSize = 18

const activeProject = ref(null)
const drawerChartRef = ref(null)
let drawerChart = null

function formatCompact(n) {
  const v = Number(n) || 0
  if (v >= 10000) return `${(v / 10000).toFixed(2)}w`
  if (v >= 1000) return `${(v / 1000).toFixed(1)}k`
  return String(v)
}

function avatarUrl(avatar) {
  if (avatar && avatar.startsWith('avatars/')) return withBase(`/${avatar}`)
  return avatar || withBase('/default-avatar.svg')
}

function govClass(gov) {
  if (gov === '众创共建') return 'gov-good'
  if (gov === '核心领航') return 'gov-lead'
  if (gov === '急需接力') return 'gov-relay'
  return 'gov-seed'
}

const tagCounts = computed(() => {
  const all = catalog.projects || []
  return {
    all: all.length,
    active_now: all.filter(p => p.tags.includes('active_now')).length,
    co_created: all.filter(p => p.tags.includes('co_created')).length,
    needs_relay: all.filter(p => p.tags.includes('needs_relay')).length,
    rising_star: all.filter(p => p.tags.includes('rising_star')).length
  }
})

const filteredProjects = computed(() => {
  let list = catalog.projects || []
  const q = searchQuery.value.trim().toLowerCase()
  if (q) {
    list = list.filter(p =>
      p.name.toLowerCase().includes(q) ||
      p.track.toLowerCase().includes(q) ||
      p.topContributors.some(c => c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q))
    )
  }
  if (selectedTrack.value) {
    list = list.filter(p => p.track === selectedTrack.value)
  }
  if (quickTag.value) {
    list = list.filter(p => p.tags.includes(quickTag.value))
  }
  const key = sortBy.value
  return [...list].sort((a, b) => (Number(b[key]) || 0) - (Number(a[key]) || 0) || b.stars - a.stars)
})

const totalPages = computed(() => Math.max(1, Math.ceil(filteredProjects.value.length / pageSize)))
const pagedProjects = computed(() => {
  const start = (currentPage.value - 1) * pageSize
  return filteredProjects.value.slice(start, start + pageSize)
})

watch([searchQuery, selectedTrack, quickTag, sortBy], () => {
  currentPage.value = 1
  syncUrl()
})

function syncUrl() {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  if (selectedTrack.value) url.searchParams.set('track', selectedTrack.value)
  else url.searchParams.delete('track')
  if (quickTag.value) url.searchParams.set('tag', quickTag.value)
  else url.searchParams.delete('tag')
  if (activeProject.value) url.searchParams.set('repo', activeProject.value.name)
  else url.searchParams.delete('repo')
  window.history.replaceState(window.history.state, '', url)
}

function openDrawer(proj) {
  activeProject.value = proj
  syncUrl()
  nextTick(renderDrawerChart)
}

function closeDrawer() {
  activeProject.value = null
  if (drawerChart) {
    drawerChart.dispose()
    drawerChart = null
  }
  syncUrl()
}

function handleKeydown(e) {
  if (e.key === 'Escape' && activeProject.value) closeDrawer()
}

function renderDrawerChart() {
  const proj = activeProject.value
  if (!proj || !drawerChartRef.value) return
  if (drawerChart) drawerChart.dispose()
  drawerChart = echarts.init(drawerChartRef.value)

  const theme = getChartTheme(isDark.value)
  const spark = proj.sparkline || []
  const gainMap = new Map(proj.monthlyGains || [])
  const months = spark.map(s => s[0])

  drawerChart.setOption({
    backgroundColor: 'transparent',
    textStyle: { fontFamily: theme.font, color: theme.text },
    tooltip: {
      trigger: 'axis',
      backgroundColor: theme.paper,
      borderColor: theme.rule,
      textStyle: { color: theme.ink, fontSize: 12 }
    },
    legend: {
      top: 0,
      left: 'center',
      itemWidth: 11,
      itemHeight: 8,
      textStyle: { color: theme.text, fontSize: 11 }
    },
    grid: { left: 8, right: 12, top: 38, bottom: 18, containLabel: true },
    xAxis: {
      type: 'category',
      data: months,
      axisLine: { lineStyle: { color: theme.rule } },
      axisTick: { show: false },
      axisLabel: {
        color: theme.text,
        fontSize: 10,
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
        splitNumber: 3,
        axisLabel: { color: theme.text, fontSize: 10, formatter: formatCompact },
        splitLine: { lineStyle: { color: theme.rule, type: 'dashed', opacity: 0.45 } }
      },
      {
        type: 'value',
        splitNumber: 3,
        axisLabel: { color: theme.text, fontSize: 10, formatter: formatCompact },
        splitLine: { show: false }
      }
    ],
    series: [
      {
        name: '单月新增',
        type: 'bar',
        yAxisIndex: 1,
        barMaxWidth: 14,
        itemStyle: {
          color: isDark.value ? 'rgba(237,135,111,0.52)' : 'rgba(222,81,60,0.42)',
          borderRadius: [2, 2, 0, 0]
        },
        data: months.map(m => gainMap.get(m) ?? 0)
      },
      {
        name: '累计 Stars',
        type: 'line',
        yAxisIndex: 0,
        smooth: 0.2,
        symbolSize: 5,
        lineStyle: { width: 2.3, color: theme.palette[0] },
        itemStyle: { color: theme.palette[0] },
        data: spark.map(s => s[1])
      }
    ]
  })
}

watch(isDark, () => {
  if (activeProject.value) nextTick(renderDrawerChart)
}, { flush: 'post' })

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
  const params = new URLSearchParams(window.location.search)
  const tr = params.get('track')
  const tg = params.get('tag')
  const rp = params.get('repo')
  if (tr) selectedTrack.value = tr
  if (tg) quickTag.value = tg
  if (rp) {
    const found = catalog.projects.find(p => p.name.toLowerCase() === rp.toLowerCase())
    if (found) openDrawer(found)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
  drawerChart?.dispose()
})
</script>

<template>
  <div class="project-directory">
    <!-- 状态筛选快捷栏 -->
    <div class="quick-tags" role="group" aria-label="治理与活跃度快捷筛选">
      <button type="button" :class="{ active: quickTag === '' }" @click="quickTag = ''">
        全部仓库 <span>{{ tagCounts.all }}</span>
      </button>
      <button type="button" :class="{ active: quickTag === 'active_now' }" @click="quickTag = 'active_now'">
        近 7 天活跃迭代 <span>{{ tagCounts.active_now }}</span>
      </button>
      <button type="button" :class="{ active: quickTag === 'rising_star' }" @click="quickTag = 'rising_star'">
        近 3 月高增长 <span>{{ tagCounts.rising_star }}</span>
      </button>
      <button type="button" :class="{ active: quickTag === 'co_created' }" @click="quickTag = 'co_created'">
        多人众创标杆 <span>{{ tagCounts.co_created }}</span>
      </button>
      <button type="button" :class="{ active: quickTag === 'needs_relay' }" @click="quickTag = 'needs_relay'">
        高星急需接力维护 <span>{{ tagCounts.needs_relay }}</span>
      </button>
    </div>

    <!-- 搜索与赛道过滤栏 -->
    <div class="filter-bar">
      <input
        v-model="searchQuery"
        type="text"
        class="search-input"
        placeholder="搜索项目名、技术赛道或核心贡献者姓名…"
        aria-label="搜索开源项目"
      />
      <select v-model="selectedTrack" class="filter-select" aria-label="技术赛道">
        <option value="">全部技术赛道 ({{ catalog.tracks.length }})</option>
        <option v-for="t in catalog.tracks" :key="t.name" :value="t.name">
          {{ t.name }} ({{ t.count }})
        </option>
      </select>
      <select v-model="sortBy" class="filter-select" aria-label="排序方式">
        <option value="stars">按累计总 Stars 排序</option>
        <option value="recent3mStars">按近 3 个月新增热度排序</option>
        <option value="contributorCount">按贡献者人数排序</option>
        <option value="weeklyCommits">按近 7 天提交活跃度排序</option>
      </select>
    </div>

    <p class="result-meta">
      共匹配 <strong>{{ filteredProjects.length }}</strong> 个开源仓库（星标快照截至 {{ catalog.latestMonth }}）· 点击任意卡片打开项目趋势与核心共创成员抽屉
    </p>

    <!-- 项目卡片网格 -->
    <div class="project-grid">
      <article
        v-for="proj in pagedProjects"
        :key="proj.name"
        class="proj-card"
        tabindex="0"
        role="button"
        @click="openDrawer(proj)"
        @keydown.enter="openDrawer(proj)"
      >
        <div class="pc-top">
          <span class="pc-track">{{ proj.track }}</span>
          <span class="pc-gov" :class="govClass(proj.governance)">{{ proj.governance }}</span>
        </div>

        <h3 class="pc-name">{{ proj.name }}</h3>

        <div class="pc-stats">
          <div class="pc-stat">
            <span class="lbl">总 Stars</span>
            <strong>{{ proj.stars.toLocaleString('zh-CN') }}</strong>
          </div>
          <div class="pc-stat">
            <span class="lbl">近 3 月净增</span>
            <strong class="gain">+{{ proj.recent3mStars.toLocaleString('zh-CN') }}</strong>
          </div>
          <div class="pc-stat">
            <span class="lbl">共创人数</span>
            <strong>{{ proj.contributorCount }} <small>人</small></strong>
          </div>
        </div>

        <div class="pc-foot">
          <div class="avatar-stack">
            <img
              v-for="c in proj.topContributors.slice(0, 5)"
              :key="c.id"
              :src="avatarUrl(c.avatar)"
              :title="`${c.name} (${c.count} 次贡献)`"
              :alt="c.name"
              loading="lazy"
            />
            <span v-if="!proj.topContributors.length" class="no-contrib-tip">待收录贡献明细</span>
          </div>
          <span v-if="proj.weeklyCommits > 0" class="weekly-pill">本周 {{ proj.weeklyCommits }} 提交</span>
          <span v-else class="bus-pill">巴士系数 {{ proj.busFactor }}</span>
        </div>
      </article>
    </div>

    <!-- 分页 -->
    <div v-if="totalPages > 1" class="pager">
      <button type="button" :disabled="currentPage <= 1" @click="currentPage--">上一页</button>
      <span>第 {{ currentPage }} / {{ totalPages }} 页</span>
      <button type="button" :disabled="currentPage >= totalPages" @click="currentPage++">下一页</button>
    </div>

    <!-- 项目详情侧滑抽屉 -->
    <Teleport to="body">
      <div v-if="activeProject" class="drawer-backdrop" @click.self="closeDrawer">
        <aside class="project-drawer" role="dialog" aria-modal="true" :aria-label="`${activeProject.name} 项目详情`">
          <header class="drawer-head">
            <div>
              <div class="dh-tags">
                <span class="pc-track">{{ activeProject.track }}</span>
                <span class="pc-gov" :class="govClass(activeProject.governance)">{{ activeProject.governance }}</span>
                <span v-if="activeProject.firstMonth" class="dh-since">始于 {{ activeProject.firstMonth }}</span>
              </div>
              <h2>{{ activeProject.name }}</h2>
            </div>
            <button type="button" class="close-btn" aria-label="关闭详情抽屉" @click="closeDrawer">✕</button>
          </header>

          <div class="drawer-kpis">
            <div>
              <span>累计 Stars</span>
              <strong>{{ activeProject.stars.toLocaleString('zh-CN') }}</strong>
            </div>
            <div>
              <span>近 12 月净增</span>
              <strong>+{{ activeProject.recent12mStars.toLocaleString('zh-CN') }}</strong>
            </div>
            <div>
              <span>共创均衡度</span>
              <strong>{{ activeProject.coCreationIndex }}%</strong>
            </div>
            <div>
              <span>巴士系数</span>
              <strong>{{ activeProject.busFactor }}</strong>
            </div>
          </div>

          <section class="drawer-block">
            <div class="db-head">
              <h4>月度 Star 增长轨迹（近 18 个月）</h4>
              <span v-if="activeProject.weeklyCommits > 0" class="weekly-pill">
                近 7 天 {{ activeProject.weeklyUsers }} 人提交 {{ activeProject.weeklyCommits }} 次
              </span>
            </div>
            <div v-if="activeProject.sparkline.length" ref="drawerChartRef" class="drawer-chart"></div>
            <p v-else class="empty-tip">该仓库暂无月度历史曲线快照。</p>
          </section>

          <section class="drawer-block">
            <div class="db-head">
              <h4>核心共创伙伴（共 {{ activeProject.contributorCount }} 人 · {{ activeProject.totalContributions }} 次贡献）</h4>
              <span>点击成员查看多维能力画像</span>
            </div>
            <ul v-if="activeProject.topContributors.length" class="drawer-contribs">
              <li v-for="c in activeProject.topContributors" :key="c.id">
                <img :src="avatarUrl(c.avatar)" :alt="c.name" />
                <div class="dc-body">
                  <div class="dc-top">
                    <a :href="withBase(`/member-insights?user=${encodeURIComponent(c.id)}`)">{{ c.name }} <small>@{{ c.id }}</small></a>
                    <span>{{ c.count }} 次 ({{ c.share }}%)</span>
                  </div>
                  <div class="dc-bar"><div :style="{ width: `${Math.max(4, c.share)}%` }"></div></div>
                </div>
                <a class="dc-report" :href="withBase(`/report?user=${encodeURIComponent(c.id)}`)">报告 ↗</a>
              </li>
            </ul>
            <p v-else class="empty-tip">暂无关联的组织成员贡献明细。</p>
          </section>

          <footer class="drawer-actions">
            <a
              class="d-btn primary"
              :href="`https://github.com/datawhalechina/${activeProject.name}`"
              target="_blank"
              rel="noopener noreferrer"
            >前往 GitHub 仓库 ↗</a>
            <a class="d-btn" :href="withBase(`/repo-badge?repo=${encodeURIComponent(activeProject.name)}`)">生成项目 README 徽章</a>
            <a class="d-btn" :href="withBase(`/members?domain=${encodeURIComponent(activeProject.track)}`)">找同方向伙伴</a>
          </footer>
        </aside>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.project-directory {
  margin-top: 12px;
}

.quick-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
}

.quick-tags button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  font-size: 12px;
  font-weight: 600;
  color: var(--vp-c-text-2);
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  border-radius: 3px;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s, color 0.15s;
}

.quick-tags button span {
  font-family: Georgia, serif;
  font-size: 11px;
  opacity: 0.8;
}

.quick-tags button:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.quick-tags button.active {
  background: var(--editorial-blue);
  border-color: var(--editorial-blue);
  color: #fff;
}

.filter-bar {
  display: grid;
  grid-template-columns: 1.5fr 1fr 1fr;
  gap: 10px;
  padding: 12px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  border-radius: 3px;
}

.search-input,
.filter-select {
  padding: 8px 12px;
  font-size: 13px;
  color: var(--vp-c-text-1);
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  border-radius: 3px;
}

.result-meta {
  margin: 12px 0 16px !important;
  font-size: 12px;
  color: var(--vp-c-text-2);
}

.project-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.proj-card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 14px 16px;
  border: 1px solid var(--vp-c-divider);
  border-top: 2px solid var(--vp-c-text-1);
  border-radius: 3px;
  background: var(--vp-c-bg);
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}

.proj-card:hover {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-bg-soft);
}

.pc-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.pc-track {
  font-size: 11px;
  font-weight: 700;
  color: var(--vp-c-brand-1);
}

.pc-gov {
  padding: 1px 6px;
  font-size: 10px;
  font-weight: 700;
  border-radius: 2px;
  border: 1px solid;
}

.gov-good { color: #3c7a6b; border-color: #3c7a6b; }
.gov-lead { color: #2765bd; border-color: #2765bd; }
.gov-relay { color: #de513c; border-color: #de513c; }
.gov-seed { color: var(--vp-c-text-3); border-color: var(--vp-c-divider); }

.dark .gov-good { color: #8bb7a9; border-color: #8bb7a9; }
.dark .gov-lead { color: #8eb4ed; border-color: #8eb4ed; }
.dark .gov-relay { color: #ed876f; border-color: #ed876f; }

.pc-name {
  margin: 10px 0 12px !important;
  font-family: var(--editorial-serif);
  font-size: 17px;
  font-weight: 800;
  color: var(--vp-c-text-1);
  word-break: break-word;
}

.pc-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  padding: 8px 10px;
  background: var(--vp-c-bg-soft);
  border-radius: 2px;
  margin-bottom: 12px;
}

.pc-stat .lbl {
  display: block;
  font-size: 10px;
  color: var(--vp-c-text-3);
}

.pc-stat strong {
  font-family: Georgia, serif;
  font-size: 14px;
  color: var(--vp-c-text-1);
}

.pc-stat strong.gain {
  color: var(--editorial-red);
}

.pc-foot {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.avatar-stack {
  display: flex;
  align-items: center;
}

.avatar-stack img {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  object-fit: cover;
  border: 1.5px solid var(--vp-c-bg);
  margin-left: -6px;
}

.avatar-stack img:first-child {
  margin-left: 0;
}

.no-contrib-tip {
  font-size: 11px;
  color: var(--vp-c-text-3);
}

.weekly-pill {
  padding: 2px 7px;
  font-size: 10px;
  font-weight: 700;
  background: rgba(39, 101, 189, 0.12);
  color: var(--vp-c-brand-1);
  border-radius: 2px;
  white-space: nowrap;
}

.bus-pill {
  font-size: 11px;
  color: var(--vp-c-text-3);
  white-space: nowrap;
}

.pager {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 14px;
  margin-top: 22px;
  font-size: 13px;
  color: var(--vp-c-text-2);
}

.pager button {
  padding: 6px 14px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 3px;
  color: var(--vp-c-brand-1);
  cursor: pointer;
}

.pager button:disabled { opacity: 0.4; cursor: not-allowed; }

/* Drawer styles */
.drawer-backdrop {
  position: fixed;
  inset: 0;
  z-index: 200;
  background: rgba(15, 22, 24, 0.48);
  display: flex;
  justify-content: flex-end;
}

.project-drawer {
  width: min(560px, 94vw);
  height: 100%;
  overflow-y: auto;
  background: var(--vp-c-bg);
  border-left: 2px solid var(--vp-c-text-1);
  padding: 24px 26px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.drawer-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding-bottom: 14px;
  border-bottom: 2px solid var(--vp-c-text-1);
}

.dh-tags {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.dh-since { font-size: 11px; color: var(--vp-c-text-3); }

.drawer-head h2 {
  margin: 0;
  font-family: var(--editorial-serif);
  font-size: 24px;
  font-weight: 800;
  color: var(--vp-c-text-1);
}

.close-btn {
  width: 32px;
  height: 32px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 3px;
  font-size: 15px;
  color: var(--vp-c-text-2);
  cursor: pointer;
}

.drawer-kpis {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  padding: 12px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  border-radius: 3px;
}

.drawer-kpis span { display: block; font-size: 11px; color: var(--vp-c-text-3); }
.drawer-kpis strong { font-family: Georgia, serif; font-size: 18px; color: var(--vp-c-text-1); }

.drawer-block {
  border: 1px solid var(--vp-c-divider);
  border-radius: 3px;
  padding: 12px 14px;
}

.db-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}

.db-head h4 {
  margin: 0;
  font-family: var(--editorial-serif);
  font-size: 14px;
  font-weight: 800;
  color: var(--vp-c-text-1);
}

.db-head span { font-size: 11px; color: var(--vp-c-text-3); }
.drawer-chart { width: 100%; height: 210px; }
.empty-tip { margin: 12px 0; font-size: 12px; color: var(--vp-c-text-3); text-align: center; }

.drawer-contribs {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.drawer-contribs li {
  display: flex;
  align-items: center;
  gap: 10px;
}

.drawer-contribs img {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}

.dc-body { flex: 1; min-width: 0; }
.dc-top { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 3px; }
.dc-top a { color: var(--vp-c-text-1); font-weight: 600; text-decoration: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dc-top a:hover { color: var(--vp-c-brand-1); }
.dc-top small { color: var(--vp-c-text-3); font-weight: 400; }
.dc-top span { font-family: Georgia, serif; font-size: 11px; color: var(--vp-c-text-2); white-space: nowrap; }
.dc-bar { height: 4px; background: var(--vp-c-bg-soft); border-radius: 2px; overflow: hidden; }
.dc-bar div { height: 100%; background: var(--editorial-blue); }
.dc-report { font-size: 11px; color: var(--vp-c-brand-1); text-decoration: none; white-space: nowrap; }

.drawer-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: auto;
  padding-top: 8px;
}

.d-btn {
  flex: 1;
  min-width: 130px;
  text-align: center;
  padding: 9px 12px;
  font-size: 12px;
  font-weight: 600;
  border: 1px solid var(--vp-c-divider);
  border-radius: 3px;
  color: var(--vp-c-text-1);
  text-decoration: none;
}

.d-btn:hover { border-color: var(--vp-c-brand-1); color: var(--vp-c-brand-1); }
.d-btn.primary { background: var(--editorial-blue); border-color: var(--editorial-blue); color: #fff !important; }

@media (max-width: 960px) {
  .filter-bar { grid-template-columns: 1fr; }
  .project-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (max-width: 640px) {
  .project-grid { grid-template-columns: 1fr; }
  .drawer-kpis { grid-template-columns: repeat(2, 1fr); }
}
</style>
