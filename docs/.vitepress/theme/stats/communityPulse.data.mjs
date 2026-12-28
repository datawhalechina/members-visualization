import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { defineLoader } from 'vitepress'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.resolve(__dirname, '../../../public/data')

const REPO_TRACK_MAP = {
  // AI Agent
  'hello-agents': 'AI Agent',
  'agent-tutorial': 'AI Agent',
  'agentic-ai': 'AI Agent',
  'wow-agent': 'AI Agent',
  'handy-multi-agent': 'AI Agent',
  'hugging-multi-agent': 'AI Agent',
  'easy-langent': 'AI Agent',
  'agent-learning-hub': 'AI Agent',
  'how-agentic': 'AI Agent',
  // LLM
  'happy-llm': 'LLM',
  'self-llm': 'LLM',
  'llm-cookbook': 'LLM',
  'llm-universe': 'LLM',
  'llm-deploy': 'LLM',
  'llm-research': 'LLM',
  'llmbook': 'LLM',
  'llms-from-scratch-cn': 'LLM',
  'so-large-lm': 'LLM',
  'base-llm': 'LLM',
  'hugging-llm': 'LLM',
  'hands-on-llm': 'LLM',
  'hands-on-llama': 'LLM',
  'code-your-own-llm': 'LLM',
  'tiny-universe': 'LLM',
  'post-training-of-llms': 'LLM',
  'leegenai-tutorial': 'LLM',
  'zero-to-sglang': 'LLM',
  'llm-algo-leetcode': 'LLM',
  // RAG
  'all-in-rag': 'RAG',
  'wow-rag': 'RAG',
  'easy-vectordb': 'RAG',
  'easy-vecdb': 'RAG',
  // AI 工具与 Vibe Coding
  'easy-vibe': 'AI工具与开发',
  'vibe-vibe': 'AI工具与开发',
  'vibe-blog': 'AI工具与开发',
  'handy-ollama': 'AI工具与开发',
  'handy-n8n': 'AI工具与开发',
  'self-dify': 'AI工具与开发',
  'coze-ai-assistant': 'AI工具与开发',
  'unlock-hf': 'AI工具与开发',
  'unlock-deepseek': 'AI工具与开发',
  'smart-prompt': 'AI工具与开发',
  'ai-wiki': 'AI工具与开发',
  'faster-git': 'AI工具与开发',
  // 机器学习 & 数学基础
  'pumpkin-book': '机器学习与数学',
  'watermelon-book': '机器学习与数学',
  'LeeDL-Tutorial': '深度学习',
  'leedl-tutorial': '深度学习',
  'unusual-deep-learning': '深度学习',
  'udl-tutorial': '深度学习',
  'd2l-ai-solutions-manual': '深度学习',
  // 强化学习
  'easy-rl': '强化学习',
  'joyrl': '强化学习',
  'joyrl-book': '强化学习',
  'hugging-rl': '强化学习',
  'key-book': '强化学习',
  'fun-marl': '强化学习',
  'team-learning-rl': '强化学习',
  // 计算机视觉 & 多模态
  'dive-into-cv-pytorch': '计算机视觉',
  'deep-learning-for-computer-vision': '计算机视觉',
  'magic-cv': '计算机视觉',
  'team-learning-cv': '计算机视觉',
  'yolo-master': '计算机视觉',
  'easy-dip': '计算机视觉',
  'med-imaging-primer': '计算机视觉',
  'hugging-audio': '多模态',
  'sora-tutorial': '多模态',
  'hugging-vis': '多模态',
  'vced': '多模态',
  // NLP
  'easy-nlp': 'NLP',
  'base-nlp': 'NLP',
  'hands-dirty-nlp': 'NLP',
  'learn-nlp-with-transformers': 'NLP',
  'team-learning-nlp': 'NLP',
  'hand-bert': 'NLP',
  'fun-transformer': 'NLP',
  // 数据科学 & 框架教程
  'joyful-pandas': '数据科学与框架',
  'fantastic-matplotlib': '数据科学与框架',
  'powerful-numpy': '数据科学与框架',
  'wow-plotly': '数据科学与框架',
  'thorough-pytorch': '数据科学与框架',
  'openmmlab-tutorial': '数据科学与框架',
  'hands-on-data-analysis': '数据科学与框架',
  'team-learning-data-mining': '数据科学与框架',
  'competition-baseline': '数据科学与框架',
  'whale-quant': '数据科学与框架',
  // 推荐与图学习
  'fun-rec': '推荐系统',
  'torch-rechub': '推荐系统',
  'fun-ir': '推荐系统',
  // 具身智能
  'easy-robot': '具身智能',
  'easy-ros2arm': '具身智能',
  'every-embodied': '具身智能',
  'ai-hardware-robotics': '具身智能',
  'white-cloud-robotics': '具身智能',
  // 编程与全栈
  'learn-python-the-smart-way': '编程与工程',
  'learn-python-the-smart-way-v2': '编程与工程',
  'leetcode-notes': '编程与工程',
  'team-learning-program': '编程与工程',
  'team-learning-sql': '编程与工程',
  'wonderful-sql': '编程与工程',
  'cstart': '编程与工程',
  'go-talent': '编程与工程',
  'wow-fullstack': '编程与工程',
  'whale-web': '编程与工程',
  'sweettalk-django': '编程与工程',
  'daily-interview': '编程与工程',
  'get-job': '编程与工程'
}

const DOMAIN_TO_TRACK = {
  'AI Agent': 'AI Agent',
  'LLM': 'LLM',
  'RAG': 'RAG',
  'AI工具': 'AI工具与开发',
  '机器学习': '机器学习与数学',
  '深度学习': '深度学习',
  '强化学习': '强化学习',
  '计算机视觉': '计算机视觉',
  '医学影像': '计算机视觉',
  '多模态': '多模态',
  'NLP': 'NLP',
  '框架教程': '数据科学与框架',
  '数据分析': '数据科学与框架',
  '数据挖掘': '数据科学与框架',
  '数据科学': '数据科学与框架',
  '数据竞赛': '数据科学与框架',
  '大数据': '数据科学与框架',
  '推荐系统': '推荐系统',
  '图神经网络': '机器学习与数学',
  '具身智能': '具身智能',
  '编程基础': '编程与工程',
  '前端开发': '编程与工程',
  '后端开发': '编程与工程',
  '全栈开发': '编程与工程',
  '面试求职': '编程与工程',
  '人工智能': '机器学习与数学'
}

function inferTrackByName(repoLower, contributorDomains) {
  if (REPO_TRACK_MAP[repoLower]) return REPO_TRACK_MAP[repoLower]
  if (/agent/.test(repoLower)) return 'AI Agent'
  if (/rag|vectordb|vecdb/.test(repoLower)) return 'RAG'
  if (/llm|llama|deepseek|sglang|gpt|qwen/.test(repoLower)) return 'LLM'
  if (/vibe|ollama|dify|coze|n8n|prompt|claude|cursor/.test(repoLower)) return 'AI工具与开发'
  if (/robot|embodied|ros2/.test(repoLower)) return '具身智能'
  if (/(^|-)rl($|-)|marl|joyrl/.test(repoLower)) return '强化学习'
  if (/(^|-)cv($|-)|yolo|vision|dip|imaging/.test(repoLower)) return '计算机视觉'
  if (/audio|sora|multimodal|vced|video|whisper/.test(repoLower)) return '多模态'
  if (/nlp|bert|transformer/.test(repoLower)) return 'NLP'
  if (/rec|rechub|recommend/.test(repoLower)) return '推荐系统'
  if (/pandas|numpy|matplotlib|plotly|pytorch|data-mining|data-analysis|quant|time-series|viz/.test(repoLower)) return '数据科学与框架'
  if (/python|sql|leetcode|java|go-|cpp|cstart|django|fullstack|interview|algorithm|structure|pattern/.test(repoLower)) return '编程与工程'
  if (/ml|math|book|optim|dl|deep-learning|statistical/.test(repoLower)) return '机器学习与数学'

  if (contributorDomains && contributorDomains.size > 0) {
    const sorted = [...contributorDomains.entries()].sort((a, b) => b[1] - a[1])
    return sorted[0][0]
  }
  return '社区与综合生态'
}

const CITY_RULES = [
  ['上海', /shanghai|上海/i],
  ['北京', /beijing|peking|北京/i],
  ['深圳', /shenzhen|深圳/i],
  ['杭州', /hangzhou|杭州/i],
  ['南京', /nanjing|南京/i],
  ['广州', /guangzhou|canton|广州/i],
  ['武汉', /wuhan|武汉/i],
  ['成都', /chengdu|成都/i],
  ['西安', /xi'?an|西安/i],
  ['中国香港', /hong\s*kong|\bhk\b|香港/i],
  ['新加坡', /singapore|新加坡/i],
  ['合肥', /hefei|合肥/i],
  ['天津', /tianjin|天津/i],
  ['重庆', /chongqing|重庆/i],
  ['苏州', /suzhou|苏州/i],
  ['长沙', /changsha|长沙/i],
  ['哈尔滨', /harbin|哈尔滨/i],
  ['厦门', /xiamen|厦门/i],
  ['大连', /dalian|大连/i],
  ['济南/青岛', /jinan|qingdao|济南|青岛/i],
  ['中国台湾', /taiwan|taipei|台湾|台北/i],
  ['北美地区', /\busa\b|united states|california|new york|seattle|boston|san francisco|pittsburgh|chicago|canada|toronto|vancouver/i],
  ['欧洲地区', /london|\buk\b|united kingdom|germany|france|zurich|switzerland|netherlands|munich|oxford|cambridge/i],
  ['亚太其他', /tokyo|japan|sydney|melbourne|australia|korea|seoul|india/i]
]

const ORG_RULES = [
  ['东南大学', /southeast university|\bseu\b|东南大学/i],
  ['南京大学', /nanjing university|\bnju\b|南京大学/i],
  ['浙江大学', /zhejiang university|\bzju\b|浙江大学/i],
  ['清华大学', /tsinghua|\bthu\b|清华大学/i],
  ['上海科技大学', /shanghaitech|上海科技大学/i],
  ['北京大学', /peking university|\bpku\b|北京大学/i],
  ['复旦大学', /fudan|复旦/i],
  ['上海交通大学', /shanghai jiao\s*tong|\bsjtu\b|上海交大|上海交通大学/i],
  ['电子科技大学', /electronic science and technology|\buestc\b|电子科大|电子科技大学/i],
  ['西安电子科技大学', /xidian|西电|西安电子科技大学/i],
  ['中国科学院大学 / 中科院', /\bucas\b|chinese academy of sciences|\bcas\b|中科院|中国科学院/i],
  ['哈尔滨工业大学', /harbin institute of technology|\bhit\b|哈工大|哈尔滨工业大学/i],
  ['北京航空航天大学', /beihang|\bbuaa\b|北航|北京航空航天大学/i],
  ['华中科技大学', /huazhong university|\bhust\b|华科|华中科技大学/i],
  ['武汉大学', /wuhan university|\bwhu\b|武汉大学/i],
  ['同济大学', /tongji|同济/i],
  ['天津大学', /tianjin university|天津大学/i],
  ['四川大学', /sichuan university|四川大学/i],
  ['西安交通大学', /xi'?an jiaotong|\bxjtu\b|西安交大|西安交通大学/i],
  ['厦门大学', /xiamen university|\bxmu\b|厦门大学/i],
  ['大连理工大学', /dalian university of technology|大连理工/i],
  ['北京交通大学', /beijing jiaotong|北京交通大学/i],
  ['北京邮电大学', /beijing university of posts|\bbupt\b|北邮|北京邮电大学/i],
  ['中山大学', /sun yat-sen|\bsysu\b|中山大学/i],
  ['香港科技大学', /hong kong university of science|\bhkust\b|港科大|香港科技大学/i],
  ['新加坡国立大学', /national university of singapore|\bnus\b|新加坡国立/i],
  ['Datawhale 社区', /datawhale/i],
  ['字节跳动', /bytedance|字节跳动|tiktok/i],
  ['阿里巴巴 / 阿里云', /alibaba|aliyun|阿里|蚂蚁|ant group/i],
  ['腾讯', /tencent|腾讯/i],
  ['华为', /huawei|华为/i],
  ['百度', /baidu|百度/i]
]

const ACADEMIA_RE = /university|college|institute|academy|school|lab|\bucas\b|\bxmu\b|\bustc\b|\bsjtu\b|\bzju\b|\bthu\b|\bpku\b|\bseu\b|\bnju\b|\bhit\b|\bbuaa\b|\bbit\b|\bwhu\b|\bhust\b|\bscu\b|\bcuhk\b|\bhkust\b|\bnus\b|\bntu\b|\bbupt\b|\bsysu\b|大学|学院|研究所|研究院|中科院|实验室|高校/i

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

function parseMonthTuple(m) {
  const [y, mo] = String(m).split('-').map(Number)
  return [y || 0, mo || 0]
}

function compareMonth(a, b) {
  const [ay, am] = parseMonthTuple(a)
  const [by, bm] = parseMonthTuple(b)
  return ay - by || am - bm
}

const GENERIC_LOCATIONS = /^(china|中国|prc|p\.?r\.?\s*china|earth|world|global|mars|universe|internet|anywhere|unknown|n\/a|-+|\.+)$/i

function normalizeLocationOpenWorld(rawLoc) {
  const cleaned = String(rawLoc || '').trim().replace(/^["'@]+|["']+$/g, '')
  if (!cleaned || GENERIC_LOCATIONS.test(cleaned)) return null
  for (const [city, regex] of CITY_RULES) {
    if (regex.test(cleaned)) return city
  }
  // Open-world fallback: strip trailing ", China" / "China" and title-case/clean so new cities auto-surface
  const stripped = cleaned
    .replace(/[,，/\s]+(p\.?r\.?\s*)?(china|中国)$/i, '')
    .replace(/^(中国|china)[,，/\s]+/i, '')
    .replace(/省|市|壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区/g, '')
    .trim()
  if (!stripped || GENERIC_LOCATIONS.test(stripped) || stripped.length > 24) return null
  return stripped
}

function normalizeOrganizationOpenWorld(rawCompany) {
  const cleaned = String(rawCompany || '')
    .trim()
    .replace(/^["'@\s]+|["'\s]+$/g, '')
    .replace(/\s+/g, ' ')
  if (!cleaned || /^(none|null|n\/a|student|freelance|independent|self|-+|\.+)$/i.test(cleaned)) return null
  for (const [orgName, regex] of ORG_RULES) {
    if (regex.test(cleaned)) return orgName
  }
  // Open-world fallback: take primary institution before comma/slash/department & strip corporate suffixes
  const primary = cleaned
    .split(/[,，/|·]| - /)[0]
    .replace(/\b(inc\.?|ltd\.?|co\.?|corp\.?|llc)\b/gi, '')
    .trim()
  if (!primary || primary.length < 2 || primary.length > 36) return null
  return primary
}

function classifyCommitMessage(msg) {
  const text = String(msg || '').trim()
  if (/^merge\s+(pull\s+request|branch|remote-tracking)\b/i.test(text)) return 'pr_merge'
  if (/^docs?(\([^)]*\))?!?:/i.test(text) || /^readme\b/i.test(text)) return 'docs'
  if (/^feat(ure)?(\([^)]*\))?!?:/i.test(text)) return 'feat'
  if (/^(fix|bugfix|hotfix)(\([^)]*\))?!?:/i.test(text)) return 'fix'
  if (/^(chore|refactor|ci|build|test|style|perf|revert)(\([^)]*\))?!?:/i.test(text)) return 'chore'
  return 'unscoped'
}

export function buildCommunityPulseData() {
  const rawMembers = readJsonSafe('members.json', [])
  const commitsWeekly = readJsonSafe('commits_weekly.json', {})
  const repoList = readJsonSafe('datawhalechina/organization/repo_list.json', [])
  const monthlyIndex = readJsonSafe('datawhalechina/monthly_contributors_index.json', [])

  // 1. Parse members & build repo -> contributor stats
  const repoContribStats = new Map() // repoLower -> { contributors: [{id, name, count}], domainVotes: Map }
  const members = rawMembers.map(raw => {
    const id = String(raw.id || '').trim()
    const name = raw.name && !['null', 'None', 'undefined'].includes(String(raw.name).trim())
      ? String(raw.name).trim().replace(/^"|"$/g, '')
      : id
    const domains = parseListField(raw.domain)
    const repos = parseListField(raw.repositories)
    const repoContribs = (raw.repo_contributions && typeof raw.repo_contributions === 'object')
      ? raw.repo_contributions
      : {}

    const entries = Object.entries(repoContribs)
    if (entries.length > 0) {
      for (const [rName, countRaw] of entries) {
        const key = String(rName).trim().toLowerCase()
        const count = Number(countRaw) || 0
        if (!key || count <= 0) continue
        if (!repoContribStats.has(key)) {
          repoContribStats.set(key, { displayName: rName, contributors: [], domainVotes: new Map() })
        }
        const st = repoContribStats.get(key)
        st.contributors.push({ id, name, count })
        const weight = Math.log2(count + 1)
        for (const d of domains) {
          const mapped = DOMAIN_TO_TRACK[d]
          if (mapped) st.domainVotes.set(mapped, (st.domainVotes.get(mapped) || 0) + weight)
        }
      }
    } else {
      for (const rName of repos) {
        const key = String(rName).trim().toLowerCase()
        if (!key) continue
        if (!repoContribStats.has(key)) {
          repoContribStats.set(key, { displayName: rName, contributors: [], domainVotes: new Map() })
        }
        repoContribStats.get(key).contributors.push({ id, name, count: 1 })
      }
    }

    return {
      id,
      name,
      domains,
      repos,
      orgReposCount: Number(raw.org_repos_count) || repos.length,
      orgTotalStars: Number(raw.org_total_stars) || 0,
      orgTotalContributions: Number(raw.org_total_contributions) || 0,
      followers: Number(raw.followers) || 0,
      location: String(raw.location || '').trim().replace(/^"|"$/g, ''),
      company: String(raw.company || '').trim().replace(/^"|"$/g, '')
    }
  })

  // 2. Read all repo/*.json histories
  const repoDir = path.join(DATA_DIR, 'datawhalechina/repo')
  const repoFiles = existsSync(repoDir) ? readdirSync(repoDir).filter(f => f.endsWith('.json')) : []
  const repoHistories = []
  const allMonthSet = new Set()

  for (const file of repoFiles) {
    const item = readJsonSafe(`datawhalechina/repo/${file}`)
    if (!item || !item.repo_name) continue
    const monthlyStars = item.monthly_stars || {}
    for (const m of Object.keys(monthlyStars)) {
      const [y] = parseMonthTuple(m)
      if (y >= 2019) allMonthSet.add(m)
    }
    repoHistories.push(item)
  }

  const allMonths = [...allMonthSet].sort(compareMonth)
  const orgMonthlyGain = Object.fromEntries(allMonths.map(m => [m, 0]))
  const orgMonthlyCumulative = Object.fromEntries(allMonths.map(m => [m, 0]))
  const repoRecent3mMap = new Map()
  const last3Months = allMonths.slice(-3)

  for (const repo of repoHistories) {
    const ms = repo.monthly_stars || {}
    let running = 0
    // Add pre-2019 stars into initial baseline
    for (const [m, c] of Object.entries(ms)) {
      const [y] = parseMonthTuple(m)
      if (y < 2019) running += Number(c) || 0
    }
    for (const m of allMonths) {
      const gain = Number(ms[m]) || 0
      running += gain
      orgMonthlyGain[m] += gain
      orgMonthlyCumulative[m] += running
    }
    const recent3m = last3Months.reduce((s, m) => s + (Number(ms[m]) || 0), 0)
    repoRecent3mMap.set(String(repo.repo_name).toLowerCase(), recent3m)
  }

  const starTimeline = allMonths.map(m => ({
    month: m,
    gain: orgMonthlyGain[m],
    total: orgMonthlyCumulative[m]
  }))

  // 3. Star tier pyramid + Track matrix + Repo health / bus factor
  const tierDefs = [
    { id: '10k', label: '万星殿堂 (≥10k)', min: 10000, max: Infinity, repoCount: 0, stars: 0 },
    { id: '3k', label: '旗舰标杆 (3k–10k)', min: 3000, max: 9999, repoCount: 0, stars: 0 },
    { id: '1k', label: '千星精品 (1k–3k)', min: 1000, max: 2999, repoCount: 0, stars: 0 },
    { id: '100', label: '成长中坚 (100–999)', min: 100, max: 999, repoCount: 0, stars: 0 },
    { id: 'seed', label: '新芽孵化 (<100)', min: 0, max: 99, repoCount: 0, stars: 0 }
  ]

  const trackAgg = new Map() // track -> { track, repoCount, totalStars, recent3mStars, contributorSet, totalContributions, topRepos: [] }
  const repoHealthList = []

  // Merge repoList & repoHistories
  const seenRepos = new Map()
  for (const r of repoList) {
    const shortName = String(r.name || '').split('/').pop()
    if (!shortName) continue
    seenRepos.set(shortName.toLowerCase(), {
      name: shortName,
      stars: Number(r.star_count) || 0
    })
  }
  for (const r of repoHistories) {
    const key = String(r.repo_name).toLowerCase()
    if (!seenRepos.has(key)) {
      seenRepos.set(key, { name: r.repo_name, stars: Number(r.star_count) || 0 })
    }
  }

  let totalOrgStars = 0
  for (const [repoLower, info] of seenRepos.entries()) {
    const stars = info.stars
    totalOrgStars += stars
    for (const tier of tierDefs) {
      if (stars >= tier.min && stars <= tier.max) {
        tier.repoCount++
        tier.stars += stars
        break
      }
    }

    const cStats = repoContribStats.get(repoLower)
    const track = inferTrackByName(repoLower, cStats?.domainVotes)
    if (!trackAgg.has(track)) {
      trackAgg.set(track, {
        track,
        repoCount: 0,
        totalStars: 0,
        recent3mStars: 0,
        contributorSet: new Set(),
        totalContributions: 0,
        topRepos: []
      })
    }
    const t = trackAgg.get(track)
    t.repoCount++
    t.totalStars += stars
    t.recent3mStars += repoRecent3mMap.get(repoLower) || 0
    t.topRepos.push({ name: info.name, stars })

    const contribs = cStats ? [...cStats.contributors].sort((a, b) => b.count - a.count) : []
    const totalRepoContribs = contribs.reduce((s, c) => s + c.count, 0)
    for (const c of contribs) t.contributorSet.add(c.id)
    t.totalContributions += totalRepoContribs

    // Compute Bus Factor & Top-1 concentration for meaningful repos
    if (stars >= 500 && contribs.length >= 1 && totalRepoContribs > 0) {
      const top1Share = Number(((contribs[0].count / totalRepoContribs) * 100).toFixed(1))
      let acc = 0
      let busFactor = 0
      for (const c of contribs) {
        acc += c.count
        busFactor++
        if (acc >= totalRepoContribs * 0.5) break
      }
      let healthType = '众创共建'
      if (top1Share >= 70 || contribs.length <= 2) healthType = '核心单点 (需接力)'
      else if (top1Share >= 42) healthType = '核心领航'

      repoHealthList.push({
        name: info.name,
        track,
        stars,
        recent3mStars: repoRecent3mMap.get(repoLower) || 0,
        contributors: contribs.length,
        totalContributions: totalRepoContribs,
        top1User: contribs[0].name || contribs[0].id,
        top1Share,
        busFactor,
        coCreationIndex: Number((100 - top1Share).toFixed(1)),
        healthType
      })
    }
  }

  const domainMatrix = [...trackAgg.values()]
    .map(t => ({
      track: t.track,
      repoCount: t.repoCount,
      totalStars: t.totalStars,
      recent3mStars: t.recent3mStars,
      contributors: t.contributorSet.size,
      totalContributions: t.totalContributions,
      topRepos: t.topRepos.sort((a, b) => b.stars - a.stars).slice(0, 4).map(r => r.name)
    }))
    .filter(t => t.track !== '社区与综合生态' || t.totalStars > 1000)
    .sort((a, b) => b.totalStars - a.totalStars)

  // 4. Chronological Participant Evolution & Retention from monthly_contributors_*.json
  const sortedIndex = [...monthlyIndex].sort((a, b) =>
    a.year - b.year || a.start_month - b.start_month || (b.end_month - b.start_month) - (a.end_month - a.start_month)
  )
  // Deduplicate overlapping ranges starting in the same (year, start_month)
  const cleanPeriods = []
  const seenStartKey = new Set()
  for (const p of sortedIndex) {
    const key = `${p.year}-${p.start_month}`
    if (seenStartKey.has(key)) continue
    seenStartKey.add(key)
    cleanPeriods.push(p)
  }

  const seenContributorsEver = new Set()
  const periodAppearanceCount = new Map()
  const periodEvolution = []

  for (let idx = 0; idx < cleanPeriods.length; idx++) {
    const p = cleanPeriods[idx]
    const detail = readJsonSafe(`datawhalechina/${p.filename}`, {})
    const groups = detail?.contributors || {}
    const allInPeriod = [
      ...(groups.outstanding || []),
      ...(groups.excellent || []),
      ...(groups.active || [])
    ]
    let newCount = 0
    let retainedCount = 0
    let validCommitsSum = 0

    for (const c of allInPeriod) {
      const uname = String(c.username || '').toLowerCase()
      if (!uname) continue
      validCommitsSum += Number(c.valid_commits) || 0
      periodAppearanceCount.set(uname, (periodAppearanceCount.get(uname) || 0) + 1)
      if (idx === 0) {
        newCount++
      } else if (seenContributorsEver.has(uname)) {
        retainedCount++
      } else {
        newCount++
      }
    }
    for (const c of allInPeriod) {
      const uname = String(c.username || '').toLowerCase()
      if (uname) seenContributorsEver.add(uname)
    }

    periodEvolution.push({
      label: p.period_label.replace('2025年', '25/').replace('2026年', '26/').replace('月', ''),
      fullLabel: p.period_label,
      total: allInPeriod.length,
      newContributors: newCount,
      retainedContributors: retainedCount,
      retentionRate: idx === 0 ? null : Number(((retainedCount / Math.max(1, allInPeriod.length)) * 100).toFixed(1)),
      outstanding: Number(p.outstanding_count) || (groups.outstanding?.length ?? 0),
      excellent: Number(p.excellent_count) || (groups.excellent?.length ?? 0),
      active: Number(p.active_count) || (groups.active?.length ?? 0),
      validCommits: validCommitsSum
    })
  }

  const evergreenCount = [...periodAppearanceCount.values()].filter(v => v >= 3).length

  // 5. Location & Organization / University Profile (Open-world deterministic clustering)
  const cityCounter = new Map()
  const cityFoldMap = new Map() // lowerKey -> canonicalDisplay
  let locatedMembers = 0
  for (const m of members) {
    if (!m.location) continue
    locatedMembers++
    const city = normalizeLocationOpenWorld(m.location)
    if (!city) continue
    const fold = city.toLowerCase()
    const display = cityFoldMap.get(fold) || city
    if (!cityFoldMap.has(fold)) cityFoldMap.set(fold, display)
    cityCounter.set(display, (cityCounter.get(display) || 0) + 1)
  }
  const topCities = [...cityCounter.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12)

  const orgCounter = new Map()
  const orgFoldMap = new Map()
  const sectorCounts = { academia: 0, industry: 0, community: 0 }
  let orgFilledMembers = 0
  for (const m of members) {
    if (!m.company) continue
    const orgName = normalizeOrganizationOpenWorld(m.company)
    if (!orgName) continue
    orgFilledMembers++
    if (/datawhale/i.test(m.company)) sectorCounts.community++
    else if (ACADEMIA_RE.test(m.company)) sectorCounts.academia++
    else sectorCounts.industry++

    const fold = orgName.toLowerCase()
    const display = orgFoldMap.get(fold) || orgName
    if (!orgFoldMap.has(fold)) orgFoldMap.set(fold, display)
    orgCounter.set(display, (orgCounter.get(display) || 0) + 1)
  }
  const topOrganizations = [...orgCounter.entries()]
    .filter(([name]) => name !== 'Datawhale 社区')
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12)

  // 6. Weekly Development Pulse (7x24h Beijing rhythm, active repos, commit types)
  const hourlyCommits = Array.from({ length: 24 }, (_, h) => ({ hour: h, commits: 0 }))
  const dailyMap = new Map()
  const weeklyRepoMap = new Map() // repo -> { commits, users: Set }
  const commitTypeCounter = { docs: 0, feat: 0, fix: 0, pr_merge: 0, chore: 0, unscoped: 0 }
  const dayHourMatrix = new Map() // `${date}|${hour}` -> count

  const userCommits = commitsWeekly.user_commits || {}
  const activeWeeklyUsers = Object.keys(userCommits).length

  for (const [uid, payload] of Object.entries(userCommits)) {
    const hourly = payload.beijing_hourly_distribution || {}
    for (const [hStr, cnt] of Object.entries(hourly)) {
      const h = Number(hStr)
      if (h >= 0 && h < 24) hourlyCommits[h].commits += Number(cnt) || 0
    }
    const daily = payload.daily_commits || {}
    for (const [dStr, cnt] of Object.entries(daily)) {
      dailyMap.set(dStr, (dailyMap.get(dStr) || 0) + (Number(cnt) || 0))
    }
    const rc = payload.repo_commits || {}
    for (const [rName, cnt] of Object.entries(rc)) {
      const c = Number(cnt) || 0
      if (c <= 0) continue
      if (!weeklyRepoMap.has(rName)) weeklyRepoMap.set(rName, { name: rName, commits: 0, users: new Set() })
      const entry = weeklyRepoMap.get(rName)
      entry.commits += c
      entry.users.add(uid)
    }
    for (const msgObj of (payload.commit_messages || [])) {
      const cType = classifyCommitMessage(msgObj.message)
      commitTypeCounter[cType] = (commitTypeCounter[cType] || 0) + 1
      if (msgObj.date != null && msgObj.beijing_hour != null) {
        const k = `${msgObj.date}|${Number(msgObj.beijing_hour)}`
        dayHourMatrix.set(k, (dayHourMatrix.get(k) || 0) + 1)
      }
    }
  }

  const sortedDates = [...dailyMap.keys()].sort().slice(-7)
  const dailySeries = sortedDates.map(d => ({ date: d, commits: dailyMap.get(d) || 0 }))
  const punchCard = []
  sortedDates.forEach((d, dayIdx) => {
    for (let h = 0; h < 24; h++) {
      punchCard.push([h, dayIdx, dayHourMatrix.get(`${d}|${h}`) || 0])
    }
  })

  const activeReposWeekly = [...weeklyRepoMap.values()]
    .map(r => ({ name: r.name, commits: r.commits, contributors: r.users.size }))
    .sort((a, b) => b.commits - a.commits || b.contributors - a.contributors)
    .slice(0, 10)

  const nightCommits = hourlyCommits
    .filter(x => x.hour >= 22 || x.hour < 6)
    .reduce((s, x) => s + x.commits, 0)
  const totalWeeklyCommits = Number(commitsWeekly.total_commits) || hourlyCommits.reduce((s, x) => s + x.commits, 0)
  const peakHourObj = [...hourlyCommits].sort((a, b) => b.commits - a.commits)[0] || { hour: 21, commits: 0 }

  return {
    summary: {
      totalRepositories: seenRepos.size,
      totalStars: totalOrgStars,
      latestStarMonth: allMonths.at(-1) || '',
      recentMonthStarGain: starTimeline.at(-1)?.gain || 0,
      last12mStarGain: starTimeline.slice(-12).reduce((s, x) => s + x.gain, 0),
      totalContributors: members.length,
      multiRepoContributors: members.filter(m => m.orgReposCount >= 2).length,
      evergreenContributors: evergreenCount,
      weeklyCommits: totalWeeklyCommits,
      weeklyActiveRepos: Number(commitsWeekly.total_repos) || weeklyRepoMap.size,
      weeklyActiveUsers: activeWeeklyUsers,
      weeklyUpdatedAt: String(commitsWeekly.update_time || '').slice(0, 10),
      nightRatio: totalWeeklyCommits > 0 ? Number(((nightCommits / totalWeeklyCommits) * 100).toFixed(1)) : 0,
      peakHour: peakHourObj.hour
    },
    starTimeline,
    starTiers: tierDefs.map(t => ({
      id: t.id,
      label: t.label,
      repoCount: t.repoCount,
      stars: t.stars,
      starShare: totalOrgStars > 0 ? Number(((t.stars / totalOrgStars) * 100).toFixed(1)) : 0
    })),
    domainMatrix,
    repoHealth: repoHealthList.sort((a, b) => b.stars - a.stars).slice(0, 45),
    periodEvolution,
    origins: {
      locatedMembers,
      orgFilledMembers,
      sectorCounts,
      topCities,
      topOrganizations
    },
    weeklyPulse: {
      dates: sortedDates,
      dailySeries,
      hourlyCommits,
      punchCard,
      activeRepos: activeReposWeekly,
      commitTypes: [
        { key: 'docs', name: '教程与文档完善', value: commitTypeCounter.docs },
        { key: 'feat', name: '新内容与特性开发', value: commitTypeCounter.feat },
        { key: 'fix', name: '问题修复与勘误', value: commitTypeCounter.fix },
        { key: 'chore', name: '工程维护与优化', value: commitTypeCounter.chore },
        { key: 'pr_merge', name: 'PR 评审与合并', value: commitTypeCounter.pr_merge },
        { key: 'unscoped', name: '日常综合提交', value: commitTypeCounter.unscoped }
      ].filter(x => x.value > 0)
    }
  }
}

export default defineLoader({
  watch: ['../../../public/data/**/*.json'],
  load() {
    return buildCommunityPulseData()
  }
})
