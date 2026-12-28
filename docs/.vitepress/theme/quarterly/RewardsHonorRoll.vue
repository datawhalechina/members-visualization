<script setup>
import { ref, computed, onMounted } from 'vue'
import { withBase } from 'vitepress'

const awards = [
  {
    key: '2026-05-08',
    tabLabel: '2026年 5–8月',
    title: '2026 Datawhale（5–8月）开源贡献者颁奖名单',
    image: '/rewards/2026_05_08.png'
  },
  {
    key: '2026-01-04',
    tabLabel: '2026年 1–4月',
    title: '2026 Datawhale（1–4月）开源贡献者颁奖名单',
    image: '/rewards/2026_01_04.png'
  },
  {
    key: '2025-Q4',
    tabLabel: '2025 第4季度',
    title: '2025 Datawhale 第4季度开源贡献者颁奖名单',
    image: '/rewards/2025Q4.png'
  },
  {
    key: '2025-Q3',
    tabLabel: '2025 第3季度',
    title: '2025 Datawhale 第3季度开源贡献者颁奖名单',
    image: '/rewards/2025Q3.png'
  }
]

const selectedKey = ref(awards[0].key)
const current = computed(() => awards.find(a => a.key === selectedKey.value) || awards[0])

function selectPeriod(key) {
  selectedKey.value = key
  if (typeof window !== 'undefined') {
    const url = new URL(window.location.href)
    url.searchParams.set('period', key)
    window.history.replaceState(window.history.state, '', url)
  }
}

onMounted(() => {
  if (typeof window === 'undefined') return
  const q = new URLSearchParams(window.location.search).get('period')
  if (q && awards.some(a => a.key === q)) {
    selectedKey.value = q
  }
})
</script>

<template>
  <div class="rewards-honor">
    <div class="period-bar">
      <div class="period-tabs" role="tablist" aria-label="表彰期次选择">
        <button
          v-for="item in awards"
          :key="item.key"
          type="button"
          role="tab"
          :aria-selected="item.key === selectedKey"
          class="period-tab"
          :class="{ active: item.key === selectedKey }"
          @click="selectPeriod(item.key)"
        >
          {{ item.tabLabel }}
        </button>
      </div>
      <div class="bar-actions">
        <a class="minor-btn" :href="withBase(current.image)" :download="`${current.title}.png`">保存颁奖海报</a>
        <a class="minor-link" :href="withBase('/quarterly')">查看阶段贡献明细 →</a>
      </div>
    </div>

    <div class="poster-card">
      <img
        :key="current.key"
        :src="withBase(current.image)"
        :alt="current.title"
        class="poster-img"
      />
      <p class="poster-desc">感谢所有为开源社区做出杰出贡献的开发者们 🌟</p>
    </div>
  </div>
</template>

<style scoped>
.rewards-honor {
  margin-top: 12px;
}

.period-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 16px;
  margin-bottom: 18px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  border-radius: 3px;
}

.period-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.period-tab {
  padding: 7px 14px;
  font-size: 13px;
  font-weight: 600;
  color: var(--vp-c-text-2);
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  border-radius: 3px;
  cursor: pointer;
  transition: all 0.15s;
}

.period-tab:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.period-tab.active {
  background: var(--editorial-blue);
  border-color: var(--editorial-blue);
  color: #fff;
}

.bar-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.minor-btn {
  padding: 6px 12px;
  font-size: 12px;
  font-weight: 600;
  color: var(--vp-c-text-1) !important;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  border-radius: 3px;
  text-decoration: none !important;
}

.minor-btn:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1) !important;
}

.minor-link {
  font-size: 12px;
  font-weight: 600;
  color: var(--vp-c-brand-1);
  text-decoration: none;
}

.poster-card {
  padding: 18px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 4px;
  background: var(--vp-c-bg);
}

.poster-img {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 4px;
}

.poster-desc {
  margin: 14px 0 0 !important;
  text-align: center;
  font-size: 13px;
  color: var(--vp-c-text-2);
}
</style>
