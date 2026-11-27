export type Language = 'zh' | 'en';

export type AppMode = 'demo' | 'live';

export type NavSection =
  | 'dashboard'
  | 'step1'
  | 'step2'
  | 'step3'
  | 'step4'
  | 'step5'
  | 'report'
  | 'settings';

export type StepId = 'step1' | 'step2' | 'step3' | 'step4' | 'step5';

export type CommunicationScope = 'domestic' | 'overseas' | 'both';

export type QualitativeLevel = 'low' | 'medium' | 'high';

export type EvidenceStatus =
  | 'supported'
  | 'inferred'
  | 'hypothesis'
  | 'insufficient';

export type ValidationStatus =
  | 'aligned'
  | 'needs_optimization'
  | 'risk'
  | 'insufficient_evidence'
  | 'not_applicable';

export interface Market {
  id: string;
  region: string;
  countryOrSubmarket: string;
  language: string;
  labelZh: string;
  labelEn: string;
  isCustom?: boolean;
}

export interface AudienceProfile {
  tags: string[];
  ageRange: string;
  languages: string;
  interests: string;
  occupations: string;
  existingPerception: string;
}

export interface ProjectConstraints {
  contentFormat: string;
  videoDuration: string;
  budget: string;
  availableAssets: string;
  publishTimeline: string;
  brandTone: string;
  taboosOrRestrictions: string;
  otherConstraints: string;
}

export interface StaleModuleMap {
  context?: boolean;
  researchPlan?: boolean;
  insights?: boolean;
  culturalMapping?: boolean;
  opportunities?: boolean;
  validation?: boolean;
}

export interface MarketContextItem {
  marketId: string;
  marketLabel: string;
  communicationEnvironment: string;
  socioculturalBackground: string;
  existingAwareness: string;
  potentialCognitiveGaps: string;
}

export interface ProjectContext {
  id: string;
  projectId: string;
  subjectOverview: string;
  coreTask: string;
  marketEnvironments: MarketContextItem[];
  crossMarketSummary: string;
  knowledgeBoundaries: {
    facts: string[];
    inferences: string[];
    hypotheses: string[];
  };
  preliminaryChallenges: string[];
  keyInfoToVerify: string[];
  isDemo?: boolean;
  isEdited?: boolean;
  updatedAt: string;
}

export interface SearchKeywordItem {
  query: string;
  zhExplanation: string;
}

export interface ResearchTask {
  id: string;
  projectId: string;
  title: string;
  marketId: string;
  purpose: string;
  goalAlignment: string;
  questions: string[];
  recommendedSourceTypes: string[];
  recommendedPlatforms: string[];
  searchKeywords: SearchKeywordItem[];
  priority: 'high' | 'medium' | 'low';
  status: 'recommended' | 'accepted' | 'in_progress' | 'completed';
  order: number;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SourceEvaluation {
  goalRelevance: string;
  audienceMatch: string;
  timeliness: string;
  sourceQuality: string;
  researchValue: string;
  sampleBias: string;
  duplicationNote: string;
}

export interface ResearchSource {
  id: string;
  projectId: string;
  title: string;
  platform: string;
  url: string;
  authorOrOrg: string;
  publishedAt: string;
  importedAt: string;
  marketId: string;
  language: string;
  sourceType:
    | 'web_link'
    | 'news_article'
    | 'social_comments'
    | 'document_upload'
    | 'screenshot'
    | 'manual_observation'
    | 'ai_candidate';
  content: string;
  taskId: string;
  relevanceNote: string;
  limitations: string;
  reviewStatus: 'candidate' | 'included' | 'excluded' | 'hold';
  aiEvaluation?: SourceEvaluation;
  userNotes: string;
  attachmentName?: string;
  isDemo?: boolean;
}

export type InsightCategory =
  | 'awareness'
  | 'gaps'
  | 'triggers'
  | 'sentiment'
  | 'barriers'
  | 'consumption';

export interface AudienceInsight {
  id: string;
  projectId: string;
  marketId: string;
  category: InsightCategory;
  title: string;
  content: string;
  projectImplication: string;
  supportingSourceIds: string[];
  sourceQuotes: { sourceId: string; quote: string }[];
  evidenceStatus: EvidenceStatus;
  limitations: string;
  verificationSuggestion: string;
  userNotes: string;
  isBookmarked: boolean;
  inAssetPool: boolean;
  isDemo?: boolean;
  isEdited?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CulturalElement {
  id: string;
  projectId: string;
  marketId: string;
  name: string;
  description: string;
  category: string;
  familiarity: QualitativeLevel;
  familiarityPos: number; // 0-100 coordinate on horizontal axis
  novelty: QualitativeLevel;
  noveltyPos: number; // 0-100 coordinate on vertical axis
  interestHook: string;
  culturalBarrier: string;
  communicationValue: string;
  supportingSourceIds: string[];
  risks: string;
  rationale: string;
  inAssetPool: boolean;
  isDemo?: boolean;
  isEdited?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TrendMechanism {
  coreMechanism: string;
  mechanismTags: string[];
  narrativeStructure: string;
  emotionalTriggers: string[];
  languageDependency: QualitativeLevel;
  languageDependencyNote: string;
  culturalDependency: QualitativeLevel;
  culturalDependencyNote: string;
  visualIndependence: QualitativeLevel;
  visualIndependenceNote: string;
  transferableElements: string[];
  localizationBarriers: string[];
  platformAdaptability: string;
  evidenceAndLimitations: string;
}

export interface TrendTransferAnalysis {
  marketId: string;
  retainDirectly: string[];
  localizeElements: string[];
  avoidTransferring: string[];
  needsVerification: string[];
  culturalMisreadings: string[];
}

export interface TrendCase {
  id: string;
  projectId: string;
  title: string;
  industry: string;
  platform: string;
  originMarket: string;
  publishedAt: string;
  contentType: string;
  url: string;
  description: string;
  scriptOrTranscript?: string;
  metrics: {
    views?: string;
    likes?: string;
    comments?: string;
    shares?: string;
    verifiedData: boolean;
  };
  selectionReason: string;
  targetMarketIds: string[];
  mechanism?: TrendMechanism;
  transferAnalyses: TrendTransferAnalysis[];
  inAssetPool: boolean;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Opportunity {
  id: string;
  projectId: string;
  title: string;
  marketId: string;
  elementIds: string[];
  insightIds: string[];
  trendCaseIds: string[];
  matchRationale: string;
  expressionDirection: string;
  goalAlignment: string;
  risks: string;
  questionsToVerify: string[];
  missingTrendReference: boolean;
  status: 'active' | 'bookmarked' | 'excluded';
  inAssetPool: boolean;
  isDemo?: boolean;
  isEdited?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AssetPoolItem {
  id: string;
  projectId: string;
  sourceType: 'insight' | 'element' | 'trend' | 'opportunity' | 'custom';
  refId?: string;
  title: string;
  summary: string;
  marketId?: string;
  platform?: string;
  tags: string[];
  provenanceChain: string[];
  createdAt: string;
  isDemo?: boolean;
}

export interface CanvasBlock {
  id: string;
  assetId: string;
  sourceType: AssetPoolItem['sourceType'];
  refId?: string;
  title: string;
  summary: string;
  note: string;
}

export interface CreativeVariant {
  id: string;
  marketId: string;
  title: string;
  language: string;
  culturalReferences: string;
  visualElements: string;
  openingApproach: string;
  narrativePacing: string;
  platformExpression: string;
  explanationDepth: string;
  localizedScript: string;
}

export interface RevisionTask {
  id: string;
  dimensionKey: string;
  suggestion: string;
  status: 'pending' | 'accepted' | 'rejected' | 'done';
  createdAt: string;
}

export interface CreativeHistoryEntry {
  id: string;
  savedAt: string;
  label: string;
  snapshot: {
    name: string;
    coreIdea: string;
    coreMessage: string;
    copyOrScript: string;
  };
}

export interface CreativeConcept {
  id: string;
  projectId: string;
  name: string;
  coreIdea: string;
  targetMarkets: string[];
  targetAudience: string;
  platforms: string[];
  coreMessage: string;
  contentFormat: string;
  contentStructure: string;
  openingHook: string;
  visualStyle: string;
  narrativeApproach: string;
  copyOrScript: string;
  usedInsightIds: string[];
  usedElementIds: string[];
  usedTrendIds: string[];
  usedOpportunityIds: string[];
  canvasBlocks: CanvasBlock[];
  localizationNotes: string;
  productionNeeds: string;
  userNotes: string;
  status: 'draft' | 'shortlisted' | 'final';
  variants: CreativeVariant[];
  revisionTasks: RevisionTask[];
  history: CreativeHistoryEntry[];
  createdAt: string;
  updatedAt: string;
  isDemo?: boolean;
}

export interface ValidationDimensionResult {
  key:
    | 'goal_alignment'
    | 'audience_relevance'
    | 'cultural_accessibility'
    | 'novelty_familiarity'
    | 'trend_transferability'
    | 'platform_fit'
    | 'factual_accuracy'
    | 'communication_risks'
    | 'production_feasibility';
  labelZh: string;
  labelEn: string;
  status: ValidationStatus;
  analysis: string;
  evidenceBasis: string;
  issues: string[];
  optimizationSuggestions: string[];
  needsVerification: string[];
}

export interface AudiencePerspectiveSim {
  id: string;
  personaName: string;
  priorKnowledgeLevel: string;
  firstNoticed: string;
  understoodMessage: string;
  likelyMissed: string;
  potentialMisreading: string;
  neededContext: string;
}

export interface CrossMarketValidationSummary {
  globallyConsistent: string[];
  needsLocalization: { marketId: string; detail: string }[];
  avoidExpressions: { marketId: string; detail: string }[];
  marketBarriers: { marketId: string; detail: string }[];
  evidenceGaps: { marketId: string; detail: string }[];
  priorityAdjustments: string[];
}

export interface ValidationResult {
  id: string;
  projectId: string;
  conceptId: string;
  marketId: string; // 'all' or specific marketId
  comparedMarketIds: string[];
  runAt: string;
  modeUsed: AppMode;
  isSimulated: boolean;
  versionLabel: string;
  dimensions: ValidationDimensionResult[];
  audiencePerspectives: AudiencePerspectiveSim[];
  crossMarketSummary?: CrossMarketValidationSummary;
}

export interface Report {
  id: string;
  projectId: string;
  selectedSections: string[];
  executiveNote: string;
  generatedAt: string;
}

export interface Project {
  id: string;
  name: string;
  theme: string;
  subjectIntro: string;
  backgroundNotes: string;
  scope: CommunicationScope;
  markets: Market[];
  targetAudiences: AudienceProfile;
  platforms: Record<string, string[]>;
  goals: string[];
  constraints: ProjectConstraints;
  currentStep: StepId;
  completedSteps: StepId[];
  isDemo: boolean;
  staleModules: StaleModuleMap;
  coverImage?: string;
  createdAt: string;
  updatedAt: string;
  // Stage Data
  context?: ProjectContext;
  researchTasks: ResearchTask[];
  researchSources: ResearchSource[];
  audienceInsights: AudienceInsight[];
  culturalElements: CulturalElement[];
  trendCases: TrendCase[];
  opportunities: Opportunity[];
  assetPool: AssetPoolItem[];
  creativeConcepts: CreativeConcept[];
  validations: ValidationResult[];
  report?: Report;
}
