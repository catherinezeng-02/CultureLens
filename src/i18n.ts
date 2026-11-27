import { Language } from './types';

export const MARKET_CATALOG = [
  {
    regionId: 'china_domestic',
    regionZh: '中国国内',
    regionEn: 'China Domestic',
    submarkets: [
      { id: 'cn_mainland', labelZh: '中国全国', labelEn: 'China Mainland', language: '中文' },
      { id: 'cn_tier1', labelZh: '中国一二线城市', labelEn: 'China Tier 1-2 Cities', language: '中文' },
      { id: 'cn_hk_mo_tw', labelZh: '港澳台地区', labelEn: 'HK / Macau / Taiwan', language: '繁體中文' },
    ],
  },
  {
    regionId: 'north_america',
    regionZh: '北美',
    regionEn: 'North America',
    submarkets: [
      { id: 'us', labelZh: '美国', labelEn: 'United States', language: 'English' },
      { id: 'ca', labelZh: '加拿大', labelEn: 'Canada', language: 'English / Français' },
    ],
  },
  {
    regionId: 'europe',
    regionZh: '欧洲',
    regionEn: 'Europe',
    submarkets: [
      { id: 'uk', labelZh: '英国', labelEn: 'United Kingdom', language: 'English' },
      { id: 'fr', labelZh: '法国', labelEn: 'France', language: 'Français' },
      { id: 'de', labelZh: '德国', labelEn: 'Germany', language: 'Deutsch' },
      { id: 'eu_general', labelZh: '欧洲泛区', labelEn: 'Pan-Europe', language: 'English / Multi' },
    ],
  },
  {
    regionId: 'southeast_asia',
    regionZh: '东南亚',
    regionEn: 'Southeast Asia',
    submarkets: [
      { id: 'sea_general', labelZh: '东南亚区域', labelEn: 'Southeast Asia', language: 'English / Local' },
      { id: 'sg', labelZh: '新加坡', labelEn: 'Singapore', language: 'English / 中文' },
      { id: 'my', labelZh: '马来西亚', labelEn: 'Malaysia', language: 'Bahasa / English / 中文' },
      { id: 'th', labelZh: '泰国', labelEn: 'Thailand', language: 'ไทย' },
      { id: 'id', labelZh: '印度尼西亚', labelEn: 'Indonesia', language: 'Bahasa Indonesia' },
    ],
  },
  {
    regionId: 'east_asia',
    regionZh: '东亚',
    regionEn: 'East Asia',
    submarkets: [
      { id: 'jp', labelZh: '日本', labelEn: 'Japan', language: '日本語' },
      { id: 'kr', labelZh: '韩国', labelEn: 'South Korea', language: '한국어' },
    ],
  },
  {
    regionId: 'south_asia',
    regionZh: '南亚',
    regionEn: 'South Asia',
    submarkets: [{ id: 'in', labelZh: '印度', labelEn: 'India', language: 'English / हिन्दी' }],
  },
  {
    regionId: 'middle_east',
    regionZh: '中东',
    regionEn: 'Middle East',
    submarkets: [
      { id: 'ae', labelZh: '阿联酋', labelEn: 'UAE', language: 'العربية / English' },
      { id: 'sa', labelZh: '沙特阿拉伯', labelEn: 'Saudi Arabia', language: 'العربية' },
    ],
  },
  {
    regionId: 'latin_america',
    regionZh: '拉丁美洲',
    regionEn: 'Latin America',
    submarkets: [
      { id: 'br', labelZh: '巴西', labelEn: 'Brazil', language: 'Português' },
      { id: 'mx', labelZh: '墨西哥', labelEn: 'Mexico', language: 'Español' },
    ],
  },
  {
    regionId: 'africa',
    regionZh: '非洲',
    regionEn: 'Africa',
    submarkets: [{ id: 'za', labelZh: '南非 / 泛非英语区', labelEn: 'Africa (EN)', language: 'English' }],
  },
  {
    regionId: 'oceania',
    regionZh: '大洋洲',
    regionEn: 'Oceania',
    submarkets: [{ id: 'au', labelZh: '澳大利亚 / 新西兰', labelEn: 'Australia & NZ', language: 'English' }],
  },
];

export const PRESET_AUDIENCE_TAGS = [
  { id: 'general_public', zh: '普通公众', en: 'General Public' },
  { id: 'young_consumers', zh: '年轻消费者', en: 'Young Consumers' },
  { id: 'tech_enthusiasts', zh: '科技爱好者', en: 'Tech Enthusiasts' },
  { id: 'culture_lovers', zh: '文化艺术爱好者', en: 'Culture & Art Lovers' },
  { id: 'potential_buyers', zh: '潜在消费者', en: 'Potential Buyers' },
  { id: 'industry_pros', zh: '行业专业人士', en: 'Industry Professionals' },
  { id: 'enterprise_clients', zh: '企业客户', en: 'Enterprise Clients' },
  { id: 'investors', zh: '投资者', en: 'Investors' },
  { id: 'travelers', zh: '旅游人群', en: 'Travelers & Tourists' },
];

export const DOMESTIC_PLATFORMS = ['抖音', '小红书', '微博', 'B站', '微信公众号', '微信视频号'];
export const OVERSEAS_PLATFORMS = ['TikTok', 'Instagram', 'YouTube', 'YouTube Shorts', 'Facebook', 'Reddit', 'X', 'LinkedIn'];

export const PRESET_GOALS = [
  { id: 'brand_awareness', zh: '提升品牌知名度', en: 'Increase Brand Awareness' },
  { id: 'cultural_awareness', zh: '提升文化认知', en: 'Build Cultural Awareness' },
  { id: 'brand_city_image', zh: '改善品牌或城市形象', en: 'Improve Brand or City Image' },
  { id: 'emotional_connection', zh: '建立情感连接', en: 'Build Emotional Connection' },
  { id: 'engagement', zh: '提升互动', en: 'Drive Engagement' },
  { id: 'conversion', zh: '推动产品转化', en: 'Drive Product Conversion' },
  { id: 'cross_cultural_understanding', zh: '促进跨文化理解', en: 'Foster Cross-Cultural Understanding' },
];

export function t(lang: Language, zh: string, en: string): string {
  return lang === 'zh' ? zh : en;
}

export const NAV_ITEMS = [
  { id: 'dashboard' as const, zh: '项目首页', en: 'Dashboard', shortZh: '首页', shortEn: 'Home' },
  { id: 'step1' as const, zh: '01 项目规划', en: '01. Project Brief', shortZh: '01 Brief', shortEn: '01 Brief' },
  { id: 'step2' as const, zh: '02 受众洞察', en: '02. Audience Insights', shortZh: '02 洞察', shortEn: '02 Insights' },
  { id: 'step3' as const, zh: '03 文化与热点', en: '03. Mapping & Trends', shortZh: '03 解构', shortEn: '03 Mapping' },
  { id: 'step4' as const, zh: '04 创意工作台', en: '04. Creative Studio', shortZh: '04 创意', shortEn: '04 Studio' },
  { id: 'step5' as const, zh: '05 方案验证', en: '05. Creative Validation', shortZh: '05 验证', shortEn: '05 Validate' },
  { id: 'report' as const, zh: '项目成果报告', en: 'Final Report', shortZh: '报告', shortEn: 'Report' },
  { id: 'settings' as const, zh: '工作台设置', en: 'Settings', shortZh: '设置', shortEn: 'Settings' },
];

export const INSIGHT_CATEGORIES = [
  { id: 'awareness' as const, zh: '已有认知', en: 'Existing Awareness' },
  { id: 'gaps' as const, zh: '认知空白', en: 'Knowledge Gaps' },
  { id: 'triggers' as const, zh: '兴趣触发点', en: 'Interest Triggers' },
  { id: 'sentiment' as const, zh: '情绪与态度', en: 'Sentiment & Attitudes' },
  { id: 'barriers' as const, zh: '文化与传播障碍', en: 'Cultural & Comm Barriers' },
  { id: 'consumption' as const, zh: '内容消费习惯', en: 'Content Consumption' },
];

export const EVIDENCE_STATUS_LABELS: Record<string, { zh: string; en: string; colorClass: string }> = {
  supported: { zh: '有资料支持', en: 'Source-Supported', colorClass: 'text-emerald-700' },
  inferred: { zh: '初步推断', en: 'Preliminary Inference', colorClass: 'text-indigo-700' },
  hypothesis: { zh: '待验证假设', en: 'Unverified Hypothesis', colorClass: 'text-amber-700' },
  insufficient: { zh: '证据不足', en: 'Insufficient Evidence', colorClass: 'text-rose-700' },
};

export const VALIDATION_STATUS_LABELS: Record<string, { zh: string; en: string; textClass: string; bgClass: string }> = {
  aligned: { zh: '初步匹配', en: 'Aligned', textClass: 'text-emerald-700', bgClass: 'bg-emerald-50' },
  needs_optimization: { zh: '需要优化', en: 'Needs Optimization', textClass: 'text-amber-700', bgClass: 'bg-amber-50' },
  risk: { zh: '存在风险', en: 'Risk Identified', textClass: 'text-rose-700', bgClass: 'bg-rose-50' },
  insufficient_evidence: { zh: '证据不足', en: 'Insufficient Evidence', textClass: 'text-slate-600', bgClass: 'bg-slate-100' },
  not_applicable: { zh: '不适用', en: 'Not Applicable', textClass: 'text-slate-500', bgClass: 'bg-slate-50' },
};
