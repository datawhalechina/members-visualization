// Shared deterministic & open-world track inference rules (zero manual maintenance needed for new repos)
export const REPO_TRACK_MAP = {
  'hello-agents': 'AI Agent',
  'agent-tutorial': 'AI Agent',
  'agentic-ai': 'AI Agent',
  'wow-agent': 'AI Agent',
  'handy-multi-agent': 'AI Agent',
  'hugging-multi-agent': 'AI Agent',
  'easy-langent': 'AI Agent',
  'agent-learning-hub': 'AI Agent',
  'how-agentic': 'AI Agent',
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
  'all-in-rag': 'RAG',
  'wow-rag': 'RAG',
  'easy-vectordb': 'RAG',
  'easy-vecdb': 'RAG',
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
  'pumpkin-book': '机器学习与数学',
  'watermelon-book': '机器学习与数学',
  'leedl-tutorial': '深度学习',
  'unusual-deep-learning': '深度学习',
  'udl-tutorial': '深度学习',
  'd2l-ai-solutions-manual': '深度学习',
  'easy-rl': '强化学习',
  'joyrl': '强化学习',
  'joyrl-book': '强化学习',
  'hugging-rl': '强化学习',
  'key-book': '强化学习',
  'fun-marl': '强化学习',
  'team-learning-rl': '强化学习',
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
  'easy-nlp': 'NLP',
  'base-nlp': 'NLP',
  'hands-dirty-nlp': 'NLP',
  'learn-nlp-with-transformers': 'NLP',
  'team-learning-nlp': 'NLP',
  'hand-bert': 'NLP',
  'fun-transformer': 'NLP',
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
  'fun-rec': '推荐系统',
  'torch-rechub': '推荐系统',
  'fun-ir': '推荐系统',
  'easy-robot': '具身智能',
  'easy-ros2arm': '具身智能',
  'every-embodied': '具身智能',
  'ai-hardware-robotics': '具身智能',
  'white-cloud-robotics': '具身智能',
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

export const DOMAIN_TO_TRACK = {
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

export function inferRepoTrack(repoLower, rawDomainVotes) {
  const key = String(repoLower || '').trim().toLowerCase()
  if (key && REPO_TRACK_MAP[key]) return REPO_TRACK_MAP[key]
  if (/agent|claw/.test(key)) return 'AI Agent'
  if (/rag|vectordb|vecdb/.test(key)) return 'RAG'
  if (/llm|llama|deepseek|sglang|gpt|qwen/.test(key)) return 'LLM'
  if (/vibe|ollama|dify|coze|n8n|prompt|claude|cursor|wiki/.test(key)) return 'AI工具与开发'
  if (/robot|embodied|ros2/.test(key)) return '具身智能'
  if (/(^|-)rl($|-)|marl|joyrl/.test(key)) return '强化学习'
  if (/(^|-)cv($|-)|yolo|vision|dip|imaging/.test(key)) return '计算机视觉'
  if (/audio|sora|multimodal|vced|video|whisper/.test(key)) return '多模态'
  if (/nlp|bert|transformer/.test(key)) return 'NLP'
  if (/rec|rechub|recommend/.test(key)) return '推荐系统'
  if (/pandas|numpy|matplotlib|plotly|pytorch|data-mining|data-analysis|quant|time-series|viz/.test(key)) return '数据科学与框架'
  if (/python|sql|leetcode|java|go-|cpp|cstart|django|fullstack|interview|algorithm|structure|pattern|judge/.test(key)) return '编程与工程'
  if (/ml|math|book|optim|dl|deep-learning|statistical/.test(key)) return '机器学习与数学'

  if (rawDomainVotes && rawDomainVotes.size > 0) {
    const trackVotes = new Map()
    for (const [d, w] of rawDomainVotes.entries()) {
      const mapped = DOMAIN_TO_TRACK[d] || d
      trackVotes.set(mapped, (trackVotes.get(mapped) || 0) + w)
    }
    const sorted = [...trackVotes.entries()].sort((a, b) => b[1] - a[1])
    if (sorted[0]) return sorted[0][0]
  }
  return '社区与综合生态'
}
