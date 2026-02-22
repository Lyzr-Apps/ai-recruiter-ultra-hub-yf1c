'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { callAIAgent, uploadFiles } from '@/lib/aiAgent';
import type { AIAgentResponse } from '@/lib/aiAgent';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import {
  HiShieldCheck,
  HiDocumentText,
  HiBriefcase,
  HiRocketLaunch,
  HiUserGroup,
  HiChartBar,
  HiMagnifyingGlass,
  HiArrowUpTray,
  HiCheckCircle,
  HiXCircle,
  HiExclamationTriangle,
  HiChevronRight,
  HiChevronDown,
  HiBars3,
  HiXMark,
  HiArrowPath,
  HiLockClosed,
  HiCpuChip,
  HiSparkles,
  HiClipboardDocumentList,
  HiPlusCircle,
  HiEye,
  HiMapPin,
  HiCurrencyDollar,
  HiSignal,
  HiFlag,
  HiUsers,
  HiClock,
  HiAcademicCap,
  HiCommandLine,
  HiHome,
  HiBuildingOffice2,
} from 'react-icons/hi2';

// ─── Agent IDs ───────────────────────────────────────────────────────────────
const AGENT_IDS = {
  RESUME: '699a8034c1653e1be7d96255',
  JOB_MATCH: '699a8035315da8d55b45178c',
  AUTO_APPLY: '699a8035b0da46f6ada21c6d',
  RECRUITER: '699a8035d5e86513c94d3197',
} as const;

// ─── TypeScript Interfaces ───────────────────────────────────────────────────
interface OptimizationSuggestion {
  category: string;
  priority: string;
  text: string;
}
interface GapAnalysis {
  skill: string;
  severity: string;
  recommendation: string;
}
interface ResumeIntelligenceResult {
  ats_score: number;
  optimization_suggestions: OptimizationSuggestion[];
  gap_analysis: GapAnalysis[];
  confidence_percentage: number;
  parsing_engine: string;
  fallback_used: boolean;
  resume_summary: string;
  keyword_matches: string[];
  missing_keywords: string[];
}
interface MatchedJob {
  job_title: string;
  company: string;
  location: string;
  salary_range: string;
  remote: boolean;
  match_percentage: number;
  confidence: number;
  skills_match_pct: number;
  experience_match_pct: number;
  location_match_pct: number;
  weighted_final_score: number;
  matching_skills: string[];
  missing_skills: string[];
  explanation: string;
}
interface JobMatchResult {
  matched_jobs: MatchedJob[];
  total_matches: number;
  search_metadata: { filters_applied: string; model_used: string };
}
interface ApplicationSubmitted {
  company: string;
  role: string;
  status: string;
  date: string;
  human_in_loop: boolean;
  mode_used: string;
}
interface AutoApplyResult {
  applications_processed: number;
  applications_submitted: ApplicationSubmitted[];
  daily_limit_remaining: number;
  errors: string[];
  audit_summary: string;
  privacy_mode_active: boolean;
}
interface SkillHeatmapItem {
  skill: string;
  proficiency: number;
}
interface RankedApplicant {
  name: string;
  email: string;
  ai_ranking_score: number;
  skill_heatmap: SkillHeatmapItem[];
  bias_check_status: string;
  bias_flags: string[];
  duplicate_detected: boolean;
  ranking_rationale: string;
  resume_highlights: string[];
}
interface RecruiterRankingResult {
  ranked_applicants: RankedApplicant[];
  total_applicants: number;
  role_title: string;
  screening_time_saved_minutes: number;
}

interface KanbanCard {
  id: string;
  company: string;
  role: string;
  match: number;
}

interface PostedJob {
  id: string;
  title: string;
  description: string;
  requirements: string;
  location: string;
  salary: string;
  remote: boolean;
}

type UserRole = 'seeker' | 'recruiter';
type SeekerView = 'dashboard' | 'resume' | 'jobmatch' | 'autoapply';
type RecruiterView = 'dashboard' | 'applicants';

// ─── Animated Counter Hook ───────────────────────────────────────────────────
function useAnimatedCounter(target: number, duration = 1200) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (target === 0) { setCount(0); return; }
    let start = 0;
    const step = target / (duration / 16);
    const timer = setInterval(() => {
      start += step;
      if (start >= target) { setCount(target); clearInterval(timer); }
      else setCount(Math.floor(start));
    }, 16);
    return () => clearInterval(timer);
  }, [target, duration]);
  return count;
}

// ─── ATS Score Gauge (SVG Circle) ────────────────────────────────────────────
function ATSGauge({ score, size = 160 }: { score: number; size?: number }) {
  const radius = (size - 16) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;
  const color = score >= 75 ? 'hsl(142 70% 45%)' : score >= 50 ? 'hsl(45 90% 50%)' : 'hsl(0 84% 60%)';
  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} stroke="hsl(270 20% 90%)" strokeWidth={10} fill="none" />
        <circle
          cx={size / 2} cy={size / 2} r={radius}
          stroke={color} strokeWidth={10} fill="none"
          strokeDasharray={circumference} strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-1000 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-bold" style={{ color }}>{score}</span>
        <span className="text-xs text-muted-foreground">ATS Score</span>
      </div>
    </div>
  );
}

// ─── Mini Match Ring ─────────────────────────────────────────────────────────
function MatchRing({ value, size = 48 }: { value: number; size?: number }) {
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  const o = c - (value / 100) * c;
  const col = value >= 75 ? 'hsl(262 83% 58%)' : value >= 50 ? 'hsl(280 70% 50%)' : 'hsl(0 84% 60%)';
  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="hsl(270 20% 90%)" strokeWidth={4} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={col} strokeWidth={4} fill="none"
          strokeDasharray={c} strokeDashoffset={o} strokeLinecap="round" className="transition-all duration-700" />
      </svg>
      <span className="absolute text-[10px] font-bold">{value}%</span>
    </div>
  );
}

// ─── Stat Card ───────────────────────────────────────────────────────────────
function StatCard({ label, value, icon, suffix = '' }: { label: string; value: number; icon: React.ReactNode; suffix?: string }) {
  const animated = useAnimatedCounter(value);
  return (
    <Card className="hover:shadow-lg transition-shadow border-border/60 bg-card/80 backdrop-blur-sm">
      <CardContent className="p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="p-2 rounded-xl bg-primary/10 text-primary">{icon}</div>
        </div>
        <div className="text-2xl font-bold tracking-tight">{animated}{suffix}</div>
        <p className="text-sm text-muted-foreground mt-0.5">{label}</p>
      </CardContent>
    </Card>
  );
}

// ─── Inline Error Banner ─────────────────────────────────────────────────────
function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex items-center gap-3 p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-sm">
      <HiExclamationTriangle className="w-5 h-5 text-destructive shrink-0" />
      <span className="flex-1 text-destructive">{message}</span>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="shrink-0">
          <HiArrowPath className="w-4 h-4 mr-1" /> Retry
        </Button>
      )}
    </div>
  );
}

// ─── Empty State ─────────────────────────────────────────────────────────────
function EmptyState({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="p-4 rounded-full bg-muted mb-4">
        <HiSparkles className="w-8 h-8 text-muted-foreground" />
      </div>
      <h3 className="text-lg font-semibold mb-1">{title}</h3>
      <p className="text-sm text-muted-foreground max-w-sm mb-4">{description}</p>
      {action}
    </div>
  );
}

// ─── Skeleton Grid ───────────────────────────────────────────────────────────
function SkeletonCards({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <Card key={i}><CardContent className="p-5 space-y-3">
          <Skeleton className="h-8 w-8 rounded-xl" />
          <Skeleton className="h-7 w-20" />
          <Skeleton className="h-4 w-28" />
        </CardContent></Card>
      ))}
    </div>
  );
}

// ─── Heatmap Cell ────────────────────────────────────────────────────────────
function HeatmapCell({ skill, proficiency }: SkillHeatmapItem) {
  const bg = proficiency >= 80 ? 'bg-primary' : proficiency >= 60 ? 'bg-accent' : proficiency >= 40 ? 'bg-yellow-400' : 'bg-muted';
  return (
    <div className="flex flex-col items-center gap-0.5">
      <div className={`w-8 h-8 rounded ${bg} transition-colors`} title={`${skill}: ${proficiency}%`} />
      <span className="text-[9px] text-muted-foreground truncate max-w-[40px]">{skill}</span>
    </div>
  );
}

// ─── Priority Badge ──────────────────────────────────────────────────────────
function PriorityBadge({ priority }: { priority: string }) {
  const v = priority.toLowerCase();
  if (v === 'high' || v === 'critical') return <Badge variant="destructive" className="text-[10px]">{priority}</Badge>;
  if (v === 'medium') return <Badge className="bg-yellow-500 text-white border-0 text-[10px]">{priority}</Badge>;
  return <Badge variant="secondary" className="text-[10px]">{priority}</Badge>;
}

// ─── Severity Badge ──────────────────────────────────────────────────────────
function SeverityBadge({ severity }: { severity: string }) {
  const v = severity.toLowerCase();
  if (v === 'high' || v === 'critical') return <Badge variant="destructive" className="text-[10px]">{severity}</Badge>;
  if (v === 'medium') return <Badge className="bg-yellow-500 text-white border-0 text-[10px]">{severity}</Badge>;
  return <Badge variant="secondary" className="text-[10px]">{severity}</Badge>;
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN PAGE COMPONENT
// ═══════════════════════════════════════════════════════════════════════════════
export default function CRIOSPage() {
  // ─── Global State ──────────────────────────────────────────────────────────
  const [role, setRole] = useState<UserRole | null>(null);
  const [seekerView, setSeekerView] = useState<SeekerView>('dashboard');
  const [recruiterView, setRecruiterView] = useState<RecruiterView>('dashboard');
  const [privacyMode, setPrivacyMode] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // ─── Seeker Data ───────────────────────────────────────────────────────────
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [resumeData, setResumeData] = useState<ResumeIntelligenceResult | null>(null);
  const [resumeLoading, setResumeLoading] = useState(false);
  const [resumeError, setResumeError] = useState<string | null>(null);

  const [matchData, setMatchData] = useState<JobMatchResult | null>(null);
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [matchLocation, setMatchLocation] = useState('');
  const [matchRemote, setMatchRemote] = useState(false);
  const [matchSalary, setMatchSalary] = useState([50000]);
  const [matchExperience, setMatchExperience] = useState('mid');
  const [expandedJob, setExpandedJob] = useState<number | null>(null);

  const [autoApplyData, setAutoApplyData] = useState<AutoApplyResult | null>(null);
  const [autoApplyLoading, setAutoApplyLoading] = useState(false);
  const [autoApplyError, setAutoApplyError] = useState<string | null>(null);
  const [autoApplyMode, setAutoApplyMode] = useState<'assist' | 'semi-auto'>('assist');
  const [dailyLimit, setDailyLimit] = useState([10]);

  const [kanbanCards, setKanbanCards] = useState<Record<string, KanbanCard[]>>({
    saved: [{ id: '1', company: 'Acme Corp', role: 'Software Engineer', match: 92 }, { id: '2', company: 'TechFlow', role: 'Frontend Dev', match: 87 }],
    applied: [{ id: '3', company: 'DataVault', role: 'Full Stack', match: 78 }],
    interviewing: [],
    offer: [],
    rejected: [],
  });

  // ─── Recruiter Data ────────────────────────────────────────────────────────
  const [postedJobs, setPostedJobs] = useState<PostedJob[]>([
    { id: '1', title: 'Senior React Developer', description: 'Build modern web apps', requirements: 'React, TypeScript, 5+ years', location: 'Remote', salary: '$120k-$160k', remote: true },
    { id: '2', title: 'ML Engineer', description: 'Develop ML pipelines', requirements: 'Python, PyTorch, 3+ years', location: 'San Francisco', salary: '$150k-$200k', remote: false },
  ]);
  const [selectedJobForRanking, setSelectedJobForRanking] = useState<PostedJob | null>(null);
  const [rankingData, setRankingData] = useState<RecruiterRankingResult | null>(null);
  const [rankingLoading, setRankingLoading] = useState(false);
  const [rankingError, setRankingError] = useState<string | null>(null);
  const [expandedApplicant, setExpandedApplicant] = useState<number | null>(null);
  const [showPostJob, setShowPostJob] = useState(false);
  const [newJob, setNewJob] = useState({ title: '', description: '', requirements: '', location: '', salary: '', remote: false });

  // ─── Drag ref for file upload ──────────────────────────────────────────────
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);

  // ═══════════════════════════════════════════════════════════════════════════
  // AGENT CALLS
  // ═══════════════════════════════════════════════════════════════════════════

  const handleAnalyzeResume = useCallback(async () => {
    if (!resumeFile) return;
    setResumeLoading(true);
    setResumeError(null);
    setResumeData(null);
    try {
      const uploadResult = await uploadFiles(resumeFile);
      if (!uploadResult.success) {
        setResumeError('Failed to upload resume file. Please try again.');
        setResumeLoading(false);
        return;
      }
      const result: AIAgentResponse = await callAIAgent(
        `Analyze this resume and provide ATS compatibility score (0-100), optimization suggestions with category/priority/text, gap analysis with skill/severity/recommendation, confidence percentage, parsing engine info, fallback usage, resume summary, keyword matches, and missing keywords. Provide thorough and realistic analysis.`,
        AGENT_IDS.RESUME,
        { assets: uploadResult.asset_ids }
      );
      if (result.success && result.response?.result) {
        const data = result.response.result as unknown as ResumeIntelligenceResult;
        setResumeData({
          ats_score: typeof data.ats_score === 'number' ? data.ats_score : 0,
          optimization_suggestions: Array.isArray(data.optimization_suggestions) ? data.optimization_suggestions : [],
          gap_analysis: Array.isArray(data.gap_analysis) ? data.gap_analysis : [],
          confidence_percentage: typeof data.confidence_percentage === 'number' ? data.confidence_percentage : 0,
          parsing_engine: data.parsing_engine || 'Unknown',
          fallback_used: typeof data.fallback_used === 'boolean' ? data.fallback_used : false,
          resume_summary: data.resume_summary || '',
          keyword_matches: Array.isArray(data.keyword_matches) ? data.keyword_matches : [],
          missing_keywords: Array.isArray(data.missing_keywords) ? data.missing_keywords : [],
        });
      } else {
        setResumeError(result.error || 'Resume analysis failed. Please try again.');
      }
    } catch {
      setResumeError('An unexpected error occurred during analysis.');
    }
    setResumeLoading(false);
  }, [resumeFile]);

  const handleFindMatches = useCallback(async () => {
    setMatchLoading(true);
    setMatchError(null);
    setMatchData(null);
    try {
      const result: AIAgentResponse = await callAIAgent(
        `Find job matches for a candidate. Preferences: location="${matchLocation || 'Any'}", remote=${matchRemote}, minimum salary=$${matchSalary[0]}, experience level=${matchExperience}. Perform semantic similarity analysis and return explainable match breakdowns including skills_match_pct, experience_match_pct, location_match_pct, weighted_final_score, matching/missing skills, and explanation for each match. Return at least 4-6 realistic job matches.`,
        AGENT_IDS.JOB_MATCH
      );
      if (result.success && result.response?.result) {
        const data = result.response.result as unknown as JobMatchResult;
        setMatchData({
          matched_jobs: Array.isArray(data.matched_jobs) ? data.matched_jobs : [],
          total_matches: typeof data.total_matches === 'number' ? data.total_matches : 0,
          search_metadata: data.search_metadata || { filters_applied: '', model_used: '' },
        });
      } else {
        setMatchError(result.error || 'Job matching failed. Please try again.');
      }
    } catch {
      setMatchError('An unexpected error occurred during job matching.');
    }
    setMatchLoading(false);
  }, [matchLocation, matchRemote, matchSalary, matchExperience]);

  const handleRunAutoApply = useCallback(async () => {
    setAutoApplyLoading(true);
    setAutoApplyError(null);
    setAutoApplyData(null);
    try {
      const result: AIAgentResponse = await callAIAgent(
        `Process queued applications in ${autoApplyMode} mode. Daily limit: ${dailyLimit[0]}. Privacy mode: ${privacyMode}. Process applications from the queue and provide full audit trail with company, role, status, date, human_in_loop, and mode_used for each application. Include audit summary and daily_limit_remaining.`,
        AGENT_IDS.AUTO_APPLY
      );
      if (result.success && result.response?.result) {
        const data = result.response.result as unknown as AutoApplyResult;
        setAutoApplyData({
          applications_processed: typeof data.applications_processed === 'number' ? data.applications_processed : 0,
          applications_submitted: Array.isArray(data.applications_submitted) ? data.applications_submitted : [],
          daily_limit_remaining: typeof data.daily_limit_remaining === 'number' ? data.daily_limit_remaining : 0,
          errors: Array.isArray(data.errors) ? data.errors : [],
          audit_summary: data.audit_summary || '',
          privacy_mode_active: typeof data.privacy_mode_active === 'boolean' ? data.privacy_mode_active : false,
        });
      } else {
        setAutoApplyError(result.error || 'Auto-apply failed. Please try again.');
      }
    } catch {
      setAutoApplyError('An unexpected error occurred during auto-apply.');
    }
    setAutoApplyLoading(false);
  }, [autoApplyMode, dailyLimit, privacyMode]);

  const handleRankApplicants = useCallback(async () => {
    if (!selectedJobForRanking) return;
    setRankingLoading(true);
    setRankingError(null);
    setRankingData(null);
    try {
      const result: AIAgentResponse = await callAIAgent(
        `Rank applicants for the role: "${selectedJobForRanking.title}". Requirements: ${selectedJobForRanking.requirements}. Location: ${selectedJobForRanking.location}. Evaluate AI ranking scores (0-100), generate skill heatmaps with proficiency levels, check for bias, detect duplicates, and provide detailed ranking rationale for each applicant. Return at least 5 ranked applicants.`,
        AGENT_IDS.RECRUITER
      );
      if (result.success && result.response?.result) {
        const data = result.response.result as unknown as RecruiterRankingResult;
        setRankingData({
          ranked_applicants: Array.isArray(data.ranked_applicants) ? data.ranked_applicants : [],
          total_applicants: typeof data.total_applicants === 'number' ? data.total_applicants : 0,
          role_title: data.role_title || selectedJobForRanking.title,
          screening_time_saved_minutes: typeof data.screening_time_saved_minutes === 'number' ? data.screening_time_saved_minutes : 0,
        });
      } else {
        setRankingError(result.error || 'Applicant ranking failed. Please try again.');
      }
    } catch {
      setRankingError('An unexpected error occurred during ranking.');
    }
    setRankingLoading(false);
  }, [selectedJobForRanking]);

  // ─── File handlers ─────────────────────────────────────────────────────────
  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); setDragActive(true); };
  const handleDragLeave = () => setDragActive(false);
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const files = e.dataTransfer.files;
    if (files.length > 0) setResumeFile(files[0]);
  };
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) setResumeFile(e.target.files[0]);
  };

  // ─── Post Job ──────────────────────────────────────────────────────────────
  const handlePostJob = () => {
    if (!newJob.title) return;
    setPostedJobs(prev => [...prev, { ...newJob, id: Date.now().toString() }]);
    setNewJob({ title: '', description: '', requirements: '', location: '', salary: '', remote: false });
    setShowPostJob(false);
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // WELCOME SCREEN
  // ═══════════════════════════════════════════════════════════════════════════
  if (!role) {
    return (
      <div className="min-h-screen bg-background flex">
        {/* Left Hero */}
        <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-primary/20 via-accent/10 to-primary/5 items-center justify-center p-12">
          <div className="max-w-lg">
            <div className="flex items-center gap-3 mb-8">
              <div className="p-3 rounded-2xl bg-primary text-primary-foreground">
                <HiCpuChip className="w-8 h-8" />
              </div>
              <h1 className="text-4xl font-bold tracking-tight">CRIOS</h1>
            </div>
            <h2 className="text-2xl font-semibold mb-4 tracking-tight">AI Career & Recruitment Intelligence OS</h2>
            <p className="text-muted-foreground text-lg leading-relaxed mb-8">
              Semantic matching, resume intelligence, and explainable AI scoring.
              Privacy-first architecture with transparent model routing.
            </p>
            <div className="space-y-4">
              {[
                { icon: <HiDocumentText className="w-5 h-5" />, text: 'ATS-optimized resume analysis with gap detection' },
                { icon: <HiMagnifyingGlass className="w-5 h-5" />, text: 'Explainable AI job matching with confidence breakdowns' },
                { icon: <HiShieldCheck className="w-5 h-5" />, text: 'Privacy Mode with local inference support' },
                { icon: <HiUserGroup className="w-5 h-5" />, text: 'AI-ranked applicant pools with bias monitoring' },
              ].map((item, i) => (
                <div key={i} className="flex items-center gap-3 text-sm">
                  <div className="p-1.5 rounded-lg bg-primary/10 text-primary">{item.icon}</div>
                  <span>{item.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
        {/* Right Panel */}
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="w-full max-w-md">
            <div className="lg:hidden flex items-center gap-3 mb-8">
              <div className="p-2.5 rounded-xl bg-primary text-primary-foreground">
                <HiCpuChip className="w-6 h-6" />
              </div>
              <h1 className="text-3xl font-bold">CRIOS</h1>
            </div>
            <h2 className="text-2xl font-bold mb-2">Get Started</h2>
            <p className="text-muted-foreground mb-8">Select your role to access your personalized dashboard.</p>
            <div className="grid gap-4">
              <Card
                className="cursor-pointer hover:shadow-lg hover:border-primary/40 transition-all group"
                onClick={() => setRole('seeker')}
              >
                <CardContent className="p-6 flex items-center gap-4">
                  <div className="p-3 rounded-xl bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                    <HiBriefcase className="w-6 h-6" />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-semibold text-lg">Job Seeker</h3>
                    <p className="text-sm text-muted-foreground">Resume analysis, job matching & auto-apply</p>
                  </div>
                  <HiChevronRight className="w-5 h-5 text-muted-foreground group-hover:text-primary transition-colors" />
                </CardContent>
              </Card>
              <Card
                className="cursor-pointer hover:shadow-lg hover:border-primary/40 transition-all group"
                onClick={() => setRole('recruiter')}
              >
                <CardContent className="p-6 flex items-center gap-4">
                  <div className="p-3 rounded-xl bg-accent/10 text-accent group-hover:bg-accent group-hover:text-accent-foreground transition-colors">
                    <HiUserGroup className="w-6 h-6" />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-semibold text-lg">Recruiter</h3>
                    <p className="text-sm text-muted-foreground">AI ranking, skill heatmaps & bias monitoring</p>
                  </div>
                  <HiChevronRight className="w-5 h-5 text-muted-foreground group-hover:text-accent transition-colors" />
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SIDEBAR ITEMS
  // ═══════════════════════════════════════════════════════════════════════════
  const seekerMenu = [
    { id: 'dashboard' as SeekerView, label: 'Dashboard', icon: <HiHome className="w-5 h-5" /> },
    { id: 'resume' as SeekerView, label: 'Resume Intelligence', icon: <HiDocumentText className="w-5 h-5" /> },
    { id: 'jobmatch' as SeekerView, label: 'Job Match Explorer', icon: <HiMagnifyingGlass className="w-5 h-5" /> },
    { id: 'autoapply' as SeekerView, label: 'Auto-Apply Center', icon: <HiRocketLaunch className="w-5 h-5" /> },
  ];
  const recruiterMenu = [
    { id: 'dashboard' as RecruiterView, label: 'Dashboard', icon: <HiHome className="w-5 h-5" /> },
    { id: 'applicants' as RecruiterView, label: 'Applicant Ranking', icon: <HiUsers className="w-5 h-5" /> },
  ];

  // ═══════════════════════════════════════════════════════════════════════════
  // SEEKER DASHBOARD
  // ═══════════════════════════════════════════════════════════════════════════
  const SeekerDashboard = () => (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight mb-1">Seeker Dashboard</h2>
        <p className="text-muted-foreground text-sm">Your career intelligence overview</p>
      </div>
      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="ATS Score" value={resumeData?.ats_score || 0} icon={<HiChartBar className="w-5 h-5" />} />
        <StatCard label="Match Average" value={matchData ? Math.round((matchData.matched_jobs || []).reduce((a, b) => a + b.match_percentage, 0) / Math.max((matchData.matched_jobs || []).length, 1)) : 0} icon={<HiSignal className="w-5 h-5" />} suffix="%" />
        <StatCard label="Applications This Week" value={autoApplyData?.applications_processed || 0} icon={<HiClipboardDocumentList className="w-5 h-5" />} />
        <StatCard label="Interview Probability" value={resumeData ? Math.min(Math.round(resumeData.ats_score * 0.85), 99) : 0} icon={<HiAcademicCap className="w-5 h-5" />} suffix="%" />
      </div>

      {/* Explainability + Kanban */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* AI Explainability Widget */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <HiSparkles className="w-4 h-4 text-primary" /> AI Explainability
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {[
              { label: 'Skills Match', value: 72, color: 'bg-primary' },
              { label: 'Experience', value: 65, color: 'bg-accent' },
              { label: 'Location Fit', value: 88, color: 'bg-[hsl(250,65%,55%)]' },
              { label: 'Confidence', value: resumeData?.confidence_percentage || 58, color: 'bg-[hsl(290,60%,55%)]' },
            ].map(item => (
              <div key={item.label} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">{item.label}</span>
                  <span className="font-medium">{item.value}%</span>
                </div>
                <div className="h-2 bg-muted rounded-full overflow-hidden">
                  <div className={`h-full rounded-full ${item.color} transition-all duration-700`} style={{ width: `${item.value}%` }} />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Pipeline Kanban */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <HiClipboardDocumentList className="w-4 h-4 text-primary" /> Application Pipeline
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex gap-2 overflow-x-auto pb-2">
              {(['saved', 'applied', 'interviewing', 'offer', 'rejected'] as const).map(col => (
                <div key={col} className="min-w-[140px] flex-1">
                  <div className="text-xs font-medium text-muted-foreground uppercase mb-2 flex items-center justify-between">
                    <span>{col}</span>
                    <Badge variant="secondary" className="text-[10px] h-4 px-1.5">{(kanbanCards[col] || []).length}</Badge>
                  </div>
                  <div className="space-y-1.5 min-h-[60px] bg-muted/30 rounded-lg p-1.5">
                    {(kanbanCards[col] || []).map(card => (
                      <div key={card.id} className="bg-card p-2 rounded-md border text-xs shadow-sm hover:shadow transition-shadow cursor-grab">
                        <div className="font-medium truncate">{card.company}</div>
                        <div className="text-muted-foreground truncate">{card.role}</div>
                        <div className="mt-1 flex items-center gap-1">
                          <div className="h-1 flex-1 bg-muted rounded-full overflow-hidden">
                            <div className="h-full bg-primary rounded-full" style={{ width: `${card.match}%` }} />
                          </div>
                          <span className="text-[10px] font-medium">{card.match}%</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Matches */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <HiMagnifyingGlass className="w-4 h-4 text-primary" /> Recent Matches
          </CardTitle>
        </CardHeader>
        <CardContent>
          {matchData && Array.isArray(matchData.matched_jobs) && matchData.matched_jobs.length > 0 ? (
            <div className="space-y-2">
              {matchData.matched_jobs.slice(0, 4).map((job, i) => (
                <div key={i} className="flex items-center gap-3 p-3 rounded-lg border hover:shadow-sm transition-shadow">
                  <div className="p-2 rounded-lg bg-primary/10">
                    <HiBuildingOffice2 className="w-4 h-4 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-sm truncate">{job.company}</div>
                    <div className="text-xs text-muted-foreground truncate">{job.job_title}</div>
                  </div>
                  <MatchRing value={job.match_percentage} size={40} />
                  <Badge variant="secondary" className="text-[10px]">{job.confidence}% conf.</Badge>
                  <Button size="sm" variant="outline" className="text-xs" onClick={() => { setSeekerView('jobmatch'); }}>
                    View
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No matches yet"
              description="Use Job Match Explorer to find AI-matched jobs."
              action={<Button size="sm" onClick={() => setSeekerView('jobmatch')}>Find Matches</Button>}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // RESUME INTELLIGENCE
  // ═══════════════════════════════════════════════════════════════════════════
  const ResumeIntelligenceScreen = () => (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight mb-1">Resume Intelligence</h2>
        <p className="text-muted-foreground text-sm">Upload, analyze, and optimize your resume with AI</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Upload Zone */}
        <Card className="lg:col-span-1">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Upload Resume</CardTitle>
          </CardHeader>
          <CardContent>
            <div
              className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
                dragActive ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/40'
              }`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <input ref={fileInputRef} type="file" className="hidden" accept=".pdf,.doc,.docx,.txt" onChange={handleFileSelect} />
              <HiArrowUpTray className="w-8 h-8 mx-auto text-muted-foreground mb-3" />
              {resumeFile ? (
                <div>
                  <p className="font-medium text-sm">{resumeFile.name}</p>
                  <p className="text-xs text-muted-foreground mt-1">{(resumeFile.size / 1024).toFixed(1)} KB</p>
                </div>
              ) : (
                <div>
                  <p className="text-sm font-medium">Drag & drop your resume</p>
                  <p className="text-xs text-muted-foreground mt-1">PDF, DOC, DOCX, TXT</p>
                </div>
              )}
            </div>
            <Button
              className="w-full mt-4"
              disabled={!resumeFile || resumeLoading}
              onClick={handleAnalyzeResume}
            >
              {resumeLoading ? (
                <><HiArrowPath className="w-4 h-4 mr-2 animate-spin" /> Analyzing...</>
              ) : (
                <><HiSparkles className="w-4 h-4 mr-2" /> Analyze Resume</>
              )}
            </Button>
            {resumeError && <div className="mt-3"><ErrorBanner message={resumeError} onRetry={handleAnalyzeResume} /></div>}
          </CardContent>
        </Card>

        {/* ATS Gauge + Metadata */}
        <Card className="lg:col-span-1">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">ATS Score</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col items-center">
            {resumeLoading ? (
              <Skeleton className="w-40 h-40 rounded-full" />
            ) : resumeData ? (
              <>
                <ATSGauge score={resumeData.ats_score} />
                <div className="mt-4 w-full space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Confidence</span>
                    <span className="font-medium">{resumeData.confidence_percentage}%</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="text-[10px]">
                      <HiCpuChip className="w-3 h-3 mr-1" /> {resumeData.parsing_engine}
                    </Badge>
                    <Badge variant={resumeData.fallback_used ? 'destructive' : 'secondary'} className="text-[10px]">
                      {resumeData.fallback_used ? 'Fallback Used' : 'No Fallback'}
                    </Badge>
                  </div>
                  {resumeData.resume_summary && (
                    <p className="text-xs text-muted-foreground mt-2 leading-relaxed">{resumeData.resume_summary}</p>
                  )}
                </div>
              </>
            ) : (
              <EmptyState title="No analysis yet" description="Upload and analyze your resume to see your ATS score." />
            )}
          </CardContent>
        </Card>

        {/* Keywords */}
        <Card className="lg:col-span-1">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Keywords</CardTitle>
          </CardHeader>
          <CardContent>
            {resumeData ? (
              <div className="space-y-4">
                <div>
                  <p className="text-xs text-muted-foreground mb-2 font-medium">Matched Keywords</p>
                  <div className="flex flex-wrap gap-1.5">
                    {Array.isArray(resumeData.keyword_matches) && resumeData.keyword_matches.length > 0 ? resumeData.keyword_matches.map((k, i) => (
                      <Badge key={i} variant="secondary" className="text-[10px]">
                        <HiCheckCircle className="w-3 h-3 mr-1 text-green-600" />{k}
                      </Badge>
                    )) : <span className="text-xs text-muted-foreground">No keyword matches found</span>}
                  </div>
                </div>
                <Separator />
                <div>
                  <p className="text-xs text-muted-foreground mb-2 font-medium">Missing Keywords</p>
                  <div className="flex flex-wrap gap-1.5">
                    {Array.isArray(resumeData.missing_keywords) && resumeData.missing_keywords.length > 0 ? resumeData.missing_keywords.map((k, i) => (
                      <Badge key={i} variant="outline" className="text-[10px] text-destructive border-destructive/30">
                        <HiXCircle className="w-3 h-3 mr-1" />{k}
                      </Badge>
                    )) : <span className="text-xs text-muted-foreground">None missing</span>}
                  </div>
                </div>
              </div>
            ) : (
              <EmptyState title="No keywords" description="Analyze your resume to see keyword matches." />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Suggestions & Gap Analysis */}
      {resumeData && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Optimization Suggestions</CardTitle>
            </CardHeader>
            <CardContent>
              {Array.isArray(resumeData.optimization_suggestions) && resumeData.optimization_suggestions.length > 0 ? (
                <div className="space-y-2">
                  {resumeData.optimization_suggestions.map((s, i) => (
                    <div key={i} className="p-3 rounded-lg border bg-card/50 flex items-start gap-3">
                      <PriorityBadge priority={s.priority} />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-medium text-muted-foreground mb-0.5">{s.category}</div>
                        <p className="text-sm">{s.text}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No optimization suggestions available.</p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Gap Analysis</CardTitle>
            </CardHeader>
            <CardContent>
              {Array.isArray(resumeData.gap_analysis) && resumeData.gap_analysis.length > 0 ? (
                <div className="space-y-2">
                  {resumeData.gap_analysis.map((g, i) => (
                    <div key={i} className="p-3 rounded-lg border bg-card/50">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-sm font-medium">{g.skill}</span>
                        <SeverityBadge severity={g.severity} />
                      </div>
                      <p className="text-xs text-muted-foreground">{g.recommendation}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No skill gaps detected.</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // JOB MATCH EXPLORER
  // ═══════════════════════════════════════════════════════════════════════════
  const JobMatchExplorerScreen = () => (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight mb-1">Job Match Explorer</h2>
        <p className="text-muted-foreground text-sm">AI-powered semantic job matching with explainable breakdowns</p>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
            <div className="space-y-1.5">
              <Label className="text-xs">Location</Label>
              <Input placeholder="e.g., San Francisco" value={matchLocation} onChange={e => setMatchLocation(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Remote Only</Label>
              <div className="flex items-center gap-2 h-10">
                <Switch checked={matchRemote} onCheckedChange={setMatchRemote} />
                <span className="text-sm text-muted-foreground">{matchRemote ? 'Yes' : 'No'}</span>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Min Salary: ${matchSalary[0].toLocaleString()}</Label>
              <Slider value={matchSalary} onValueChange={setMatchSalary} min={30000} max={300000} step={5000} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Experience</Label>
              <select
                className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={matchExperience}
                onChange={e => setMatchExperience(e.target.value)}
              >
                <option value="entry">Entry Level</option>
                <option value="mid">Mid Level</option>
                <option value="senior">Senior Level</option>
                <option value="lead">Lead / Principal</option>
              </select>
            </div>
            <Button onClick={handleFindMatches} disabled={matchLoading} className="h-10">
              {matchLoading ? <><HiArrowPath className="w-4 h-4 mr-2 animate-spin" /> Searching...</> : <><HiMagnifyingGlass className="w-4 h-4 mr-2" /> Find Matches</>}
            </Button>
          </div>
        </CardContent>
      </Card>

      {matchError && <ErrorBanner message={matchError} onRetry={handleFindMatches} />}

      {/* Results */}
      {matchLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}><CardContent className="p-5 space-y-3">
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-8 w-20" />
            </CardContent></Card>
          ))}
        </div>
      ) : matchData && Array.isArray(matchData.matched_jobs) && matchData.matched_jobs.length > 0 ? (
        <>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span>{matchData.total_matches} matches found</span>
            {matchData.search_metadata && (
              <Badge variant="secondary" className="text-[10px]">
                <HiCommandLine className="w-3 h-3 mr-1" /> {matchData.search_metadata.model_used}
              </Badge>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {matchData.matched_jobs.map((job, i) => (
              <Card key={i} className="hover:shadow-lg transition-shadow">
                <CardContent className="p-5">
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-primary/10 shrink-0">
                      <HiBuildingOffice2 className="w-5 h-5 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-sm truncate">{job.job_title}</h3>
                      <p className="text-xs text-muted-foreground">{job.company}</p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-2">
                        <Badge variant="secondary" className="text-[10px]"><HiMapPin className="w-3 h-3 mr-0.5" />{job.location}</Badge>
                        <Badge variant="secondary" className="text-[10px]"><HiCurrencyDollar className="w-3 h-3 mr-0.5" />{job.salary_range}</Badge>
                        {job.remote && <Badge className="bg-green-100 text-green-700 border-0 text-[10px]">Remote</Badge>}
                      </div>
                    </div>
                    <MatchRing value={job.match_percentage} />
                  </div>

                  <div className="flex items-center gap-2 mt-3">
                    <Badge variant="secondary" className="text-[10px]">{job.confidence}% confidence</Badge>
                    <div className="flex-1" />
                    <Button size="sm" variant="ghost" className="text-xs h-7" onClick={() => setExpandedJob(expandedJob === i ? null : i)}>
                      <HiEye className="w-3.5 h-3.5 mr-1" /> {expandedJob === i ? 'Hide' : 'Explainability'}
                    </Button>
                    <Button size="sm" className="text-xs h-7">Apply</Button>
                  </div>

                  {expandedJob === i && (
                    <div className="mt-3 pt-3 border-t space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { label: 'Skills', value: job.skills_match_pct },
                          { label: 'Experience', value: job.experience_match_pct },
                          { label: 'Location', value: job.location_match_pct },
                          { label: 'Weighted Score', value: job.weighted_final_score },
                        ].map(item => (
                          <div key={item.label} className="space-y-1">
                            <div className="flex justify-between text-[10px] text-muted-foreground">
                              <span>{item.label}</span>
                              <span className="font-medium">{item.value}%</span>
                            </div>
                            <Progress value={item.value} className="h-1.5" />
                          </div>
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {Array.isArray(job.matching_skills) && job.matching_skills.map((s, j) => (
                          <Badge key={j} variant="secondary" className="text-[10px]"><HiCheckCircle className="w-3 h-3 mr-0.5 text-green-600" />{s}</Badge>
                        ))}
                        {Array.isArray(job.missing_skills) && job.missing_skills.map((s, j) => (
                          <Badge key={j} variant="outline" className="text-[10px] text-destructive border-destructive/30"><HiXCircle className="w-3 h-3 mr-0.5" />{s}</Badge>
                        ))}
                      </div>
                      <p className="text-xs text-muted-foreground">{job.explanation}</p>
                      <Badge variant="secondary" className="text-[10px]"><HiCpuChip className="w-3 h-3 mr-1" /> pgvector similarity</Badge>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      ) : !matchLoading && !matchError ? (
        <EmptyState
          title="No matches yet"
          description="Set your preferences and click Find Matches to discover AI-matched jobs."
          action={<Button onClick={handleFindMatches}><HiMagnifyingGlass className="w-4 h-4 mr-2" /> Find Matches</Button>}
        />
      ) : null}
    </div>
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // AUTO-APPLY CONTROL CENTER
  // ═══════════════════════════════════════════════════════════════════════════
  const AutoApplyScreen = () => (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight mb-1">Auto-Apply Control Center</h2>
        <p className="text-muted-foreground text-sm">Configure and execute automated job applications</p>
      </div>

      {/* Warning */}
      <div className="flex items-center gap-3 p-4 rounded-xl bg-yellow-50 border border-yellow-200 text-sm">
        <HiExclamationTriangle className="w-5 h-5 text-yellow-600 shrink-0" />
        <p className="text-yellow-800">Auto-Apply operates within compliance boundaries. All submissions are logged for audit. Human-in-the-loop verification is available in Assist mode.</p>
      </div>

      {/* Mode Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { id: 'assist' as const, label: 'Assist', desc: 'Review each application before submission', icon: <HiEye className="w-5 h-5" />, available: true },
          { id: 'semi-auto' as const, label: 'Semi-Auto', desc: 'Auto-apply with daily limit controls', icon: <HiRocketLaunch className="w-5 h-5" />, available: true },
          { id: 'full-auto' as const, label: 'Full Auto', desc: 'Coming soon — fully automated pipeline', icon: <HiLockClosed className="w-5 h-5" />, available: false },
        ].map(mode => (
          <Card
            key={mode.id}
            className={`cursor-pointer transition-all ${
              mode.id === autoApplyMode && mode.available ? 'border-primary shadow-md ring-2 ring-primary/20' : ''
            } ${!mode.available ? 'opacity-60' : 'hover:shadow-md'}`}
            onClick={() => mode.available && mode.id !== 'full-auto' && setAutoApplyMode(mode.id as 'assist' | 'semi-auto')}
          >
            <CardContent className="p-5 text-center">
              <div className={`p-3 rounded-xl inline-flex mb-3 ${mode.id === autoApplyMode && mode.available ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                {mode.icon}
              </div>
              <h3 className="font-semibold text-sm">{mode.label}</h3>
              <p className="text-xs text-muted-foreground mt-1">{mode.desc}</p>
              {!mode.available && <Badge variant="secondary" className="mt-2 text-[10px]"><HiLockClosed className="w-3 h-3 mr-1" />Coming Soon</Badge>}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Settings */}
      <Card>
        <CardContent className="p-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 items-end">
            <div className="space-y-2">
              <Label className="text-xs">Daily Limit: {dailyLimit[0]} applications</Label>
              <Slider value={dailyLimit} onValueChange={setDailyLimit} min={1} max={50} step={1} />
            </div>
            <div className="space-y-2">
              <Label className="text-xs">Privacy Mode</Label>
              <div className="flex items-center gap-2">
                <Switch checked={privacyMode} onCheckedChange={setPrivacyMode} />
                <div className="flex items-center gap-1.5">
                  <HiShieldCheck className={`w-4 h-4 ${privacyMode ? 'text-green-600' : 'text-muted-foreground'}`} />
                  <span className="text-sm">{privacyMode ? 'Enabled' : 'Disabled'}</span>
                </div>
              </div>
            </div>
            <Button onClick={handleRunAutoApply} disabled={autoApplyLoading}>
              {autoApplyLoading ? <><HiArrowPath className="w-4 h-4 mr-2 animate-spin" /> Running...</> : <><HiRocketLaunch className="w-4 h-4 mr-2" /> Run Auto-Apply</>}
            </Button>
          </div>
        </CardContent>
      </Card>

      {autoApplyError && <ErrorBanner message={autoApplyError} onRetry={handleRunAutoApply} />}

      {/* Results */}
      {autoApplyData && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Audit Log</CardTitle>
              <div className="flex items-center gap-2">
                <Badge variant="secondary">{autoApplyData.applications_processed} processed</Badge>
                <Badge variant="secondary">{autoApplyData.daily_limit_remaining} remaining</Badge>
                {autoApplyData.privacy_mode_active && <Badge className="bg-green-100 text-green-700 border-0 text-[10px]"><HiShieldCheck className="w-3 h-3 mr-1" />Private</Badge>}
              </div>
            </div>
            {autoApplyData.audit_summary && <CardDescription className="text-xs mt-1">{autoApplyData.audit_summary}</CardDescription>}
          </CardHeader>
          <CardContent>
            {Array.isArray(autoApplyData.applications_submitted) && autoApplyData.applications_submitted.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left">
                      <th className="pb-2 text-xs text-muted-foreground font-medium">Date</th>
                      <th className="pb-2 text-xs text-muted-foreground font-medium">Company</th>
                      <th className="pb-2 text-xs text-muted-foreground font-medium">Role</th>
                      <th className="pb-2 text-xs text-muted-foreground font-medium">Status</th>
                      <th className="pb-2 text-xs text-muted-foreground font-medium">Human-in-Loop</th>
                      <th className="pb-2 text-xs text-muted-foreground font-medium">Mode</th>
                    </tr>
                  </thead>
                  <tbody>
                    {autoApplyData.applications_submitted.map((app, i) => (
                      <tr key={i} className="border-b last:border-0">
                        <td className="py-2.5 text-xs text-muted-foreground">{app.date}</td>
                        <td className="py-2.5 text-xs font-medium">{app.company}</td>
                        <td className="py-2.5 text-xs">{app.role}</td>
                        <td className="py-2.5">
                          <Badge variant={app.status.toLowerCase() === 'submitted' || app.status.toLowerCase() === 'success' ? 'default' : 'secondary'} className="text-[10px]">{app.status}</Badge>
                        </td>
                        <td className="py-2.5">
                          {app.human_in_loop ? <HiCheckCircle className="w-4 h-4 text-green-600" /> : <HiXCircle className="w-4 h-4 text-muted-foreground" />}
                        </td>
                        <td className="py-2.5 text-xs text-muted-foreground">{app.mode_used}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground text-center py-4">No applications submitted yet.</p>
            )}
            {Array.isArray(autoApplyData.errors) && autoApplyData.errors.length > 0 && (
              <div className="mt-3 p-3 rounded-lg bg-destructive/5 border border-destructive/20">
                <p className="text-xs font-medium text-destructive mb-1">Errors</p>
                {autoApplyData.errors.map((err, i) => (
                  <p key={i} className="text-xs text-destructive/80">{err}</p>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {!autoApplyData && !autoApplyLoading && !autoApplyError && (
        <EmptyState
          title="Ready to auto-apply"
          description="Configure your preferences and click Run Auto-Apply to start processing your application queue."
        />
      )}
    </div>
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // RECRUITER DASHBOARD
  // ═══════════════════════════════════════════════════════════════════════════
  const RecruiterDashboardScreen = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight mb-1">Recruiter Dashboard</h2>
          <p className="text-muted-foreground text-sm">Overview of your recruitment pipeline</p>
        </div>
        <Button onClick={() => setShowPostJob(true)}>
          <HiPlusCircle className="w-4 h-4 mr-2" /> Post Job
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Open Roles" value={postedJobs.length} icon={<HiBriefcase className="w-5 h-5" />} />
        <StatCard label="Total Applicants" value={rankingData?.total_applicants || 0} icon={<HiUsers className="w-5 h-5" />} />
        <StatCard label="AI Shortlisted" value={rankingData ? (Array.isArray(rankingData.ranked_applicants) ? rankingData.ranked_applicants.filter(a => a.ai_ranking_score >= 70).length : 0) : 0} icon={<HiSparkles className="w-5 h-5" />} />
        <StatCard label="Time Saved" value={rankingData?.screening_time_saved_minutes || 0} icon={<HiClock className="w-5 h-5" />} suffix=" min" />
      </div>

      {/* Job List */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Open Roles</CardTitle>
        </CardHeader>
        <CardContent>
          {postedJobs.length > 0 ? (
            <div className="space-y-2">
              {postedJobs.map(job => (
                <div key={job.id} className="flex items-center gap-4 p-4 rounded-lg border hover:shadow-sm transition-shadow">
                  <div className="p-2 rounded-lg bg-primary/10">
                    <HiBriefcase className="w-5 h-5 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-sm">{job.title}</h3>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      <Badge variant="secondary" className="text-[10px]"><HiMapPin className="w-3 h-3 mr-0.5" />{job.location}</Badge>
                      <Badge variant="secondary" className="text-[10px]"><HiCurrencyDollar className="w-3 h-3 mr-0.5" />{job.salary}</Badge>
                      {job.remote && <Badge className="bg-green-100 text-green-700 border-0 text-[10px]">Remote</Badge>}
                    </div>
                  </div>
                  <Button size="sm" onClick={() => { setSelectedJobForRanking(job); setRecruiterView('applicants'); }}>
                    <HiUsers className="w-4 h-4 mr-1" /> View Applicants
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No open roles" description="Post a job to start receiving applicants." action={<Button onClick={() => setShowPostJob(true)}>Post Job</Button>} />
          )}
        </CardContent>
      </Card>

      {/* Post Job Panel */}
      {showPostJob && (
        <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm flex justify-end" onClick={() => setShowPostJob(false)}>
          <div className="w-full max-w-md bg-background h-full shadow-2xl overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold">Post New Job</h3>
                <Button variant="ghost" size="icon" onClick={() => setShowPostJob(false)}>
                  <HiXMark className="w-5 h-5" />
                </Button>
              </div>
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Job Title</Label>
                  <Input placeholder="e.g., Senior React Developer" value={newJob.title} onChange={e => setNewJob(p => ({ ...p, title: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Description</Label>
                  <textarea className="w-full min-h-[80px] rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none" placeholder="Job description..." value={newJob.description} onChange={e => setNewJob(p => ({ ...p, description: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Requirements</Label>
                  <Input placeholder="e.g., React, TypeScript, 5+ years" value={newJob.requirements} onChange={e => setNewJob(p => ({ ...p, requirements: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Location</Label>
                  <Input placeholder="e.g., San Francisco" value={newJob.location} onChange={e => setNewJob(p => ({ ...p, location: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Salary Range</Label>
                  <Input placeholder="e.g., $120k-$160k" value={newJob.salary} onChange={e => setNewJob(p => ({ ...p, salary: e.target.value }))} />
                </div>
                <div className="flex items-center gap-2">
                  <Switch checked={newJob.remote} onCheckedChange={v => setNewJob(p => ({ ...p, remote: v }))} />
                  <Label className="text-xs">Remote Position</Label>
                </div>
                <Button className="w-full" onClick={handlePostJob} disabled={!newJob.title}>
                  <HiPlusCircle className="w-4 h-4 mr-2" /> Post Job
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // RECRUITER APPLICANT LIST
  // ═══════════════════════════════════════════════════════════════════════════
  const RecruiterApplicantScreen = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight mb-1">Applicant Ranking</h2>
          <p className="text-muted-foreground text-sm">
            {selectedJobForRanking ? `Applicants for: ${selectedJobForRanking.title}` : 'Select a role to rank applicants'}
          </p>
        </div>
        {!selectedJobForRanking && (
          <Button variant="outline" onClick={() => setRecruiterView('dashboard')}>
            <HiChevronRight className="w-4 h-4 mr-1 rotate-180" /> Back to Dashboard
          </Button>
        )}
      </div>

      {/* Role Selector */}
      {!selectedJobForRanking ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Select a Role</CardTitle>
          </CardHeader>
          <CardContent>
            {postedJobs.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {postedJobs.map(job => (
                  <Card key={job.id} className="cursor-pointer hover:shadow-md hover:border-primary/40 transition-all" onClick={() => setSelectedJobForRanking(job)}>
                    <CardContent className="p-4 flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-primary/10"><HiBriefcase className="w-5 h-5 text-primary" /></div>
                      <div className="flex-1 min-w-0">
                        <h4 className="text-sm font-medium truncate">{job.title}</h4>
                        <p className="text-xs text-muted-foreground">{job.location}</p>
                      </div>
                      <HiChevronRight className="w-4 h-4 text-muted-foreground" />
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <EmptyState title="No roles posted" description="Post a job first to rank applicants." action={<Button onClick={() => { setRecruiterView('dashboard'); setShowPostJob(true); }}>Post Job</Button>} />
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Selected Role Header */}
          <Card>
            <CardContent className="p-4 flex items-center gap-4">
              <div className="p-2 rounded-lg bg-primary/10">
                <HiBriefcase className="w-5 h-5 text-primary" />
              </div>
              <div className="flex-1">
                <h3 className="font-semibold text-sm">{selectedJobForRanking.title}</h3>
                <p className="text-xs text-muted-foreground">{selectedJobForRanking.location} | {selectedJobForRanking.salary}</p>
              </div>
              <Button size="sm" variant="outline" onClick={() => { setSelectedJobForRanking(null); setRankingData(null); }}>
                Change Role
              </Button>
              <Button size="sm" onClick={handleRankApplicants} disabled={rankingLoading}>
                {rankingLoading ? <><HiArrowPath className="w-4 h-4 mr-1 animate-spin" /> Ranking...</> : <><HiSparkles className="w-4 h-4 mr-1" /> Rank Applicants</>}
              </Button>
            </CardContent>
          </Card>

          {rankingError && <ErrorBanner message={rankingError} onRetry={handleRankApplicants} />}

          {/* Ranking Results */}
          {rankingLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Card key={i}><CardContent className="p-4 flex items-center gap-4">
                  <Skeleton className="w-10 h-10 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-1/3" />
                    <Skeleton className="h-3 w-1/4" />
                  </div>
                  <Skeleton className="h-8 w-16 rounded-md" />
                </CardContent></Card>
              ))}
            </div>
          ) : rankingData && Array.isArray(rankingData.ranked_applicants) && rankingData.ranked_applicants.length > 0 ? (
            <div className="space-y-3">
              {rankingData.ranked_applicants.map((applicant, i) => (
                <Card key={i} className="hover:shadow-md transition-shadow">
                  <CardContent className="p-4">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-sm font-bold text-primary">
                        #{i + 1}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="font-semibold text-sm">{applicant.name}</h4>
                          {applicant.duplicate_detected && (
                            <Badge variant="destructive" className="text-[10px]"><HiFlag className="w-3 h-3 mr-0.5" />Duplicate</Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">{applicant.email}</p>
                      </div>
                      {/* Score Badge */}
                      <div className={`px-3 py-1.5 rounded-lg text-sm font-bold ${
                        applicant.ai_ranking_score >= 80 ? 'bg-green-100 text-green-700' :
                        applicant.ai_ranking_score >= 60 ? 'bg-yellow-100 text-yellow-700' :
                        'bg-red-100 text-red-700'
                      }`}>
                        {applicant.ai_ranking_score}
                      </div>
                      {/* Bias Badge */}
                      <Badge className={`text-[10px] border-0 ${
                        applicant.bias_check_status.toLowerCase() === 'pass' || applicant.bias_check_status.toLowerCase() === 'passed'
                          ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'
                      }`}>
                        {applicant.bias_check_status.toLowerCase() === 'pass' || applicant.bias_check_status.toLowerCase() === 'passed'
                          ? <HiCheckCircle className="w-3 h-3 mr-0.5" />
                          : <HiExclamationTriangle className="w-3 h-3 mr-0.5" />
                        }
                        {applicant.bias_check_status}
                      </Badge>
                      {/* Skill Heatmap mini */}
                      <div className="hidden md:flex gap-0.5">
                        {Array.isArray(applicant.skill_heatmap) && applicant.skill_heatmap.slice(0, 5).map((sh, j) => (
                          <div
                            key={j}
                            className={`w-5 h-5 rounded text-[8px] flex items-center justify-center font-medium text-white ${
                              sh.proficiency >= 80 ? 'bg-primary' : sh.proficiency >= 60 ? 'bg-accent' : sh.proficiency >= 40 ? 'bg-yellow-500' : 'bg-gray-400'
                            }`}
                            title={`${sh.skill}: ${sh.proficiency}%`}
                          >
                            {sh.proficiency}
                          </div>
                        ))}
                      </div>
                      <Button size="sm" variant="ghost" className="text-xs" onClick={() => setExpandedApplicant(expandedApplicant === i ? null : i)}>
                        {expandedApplicant === i ? <HiChevronDown className="w-4 h-4" /> : <HiChevronRight className="w-4 h-4" />}
                      </Button>
                    </div>

                    {expandedApplicant === i && (
                      <div className="mt-4 pt-4 border-t space-y-4">
                        <div>
                          <p className="text-xs font-medium text-muted-foreground mb-2">Ranking Rationale</p>
                          <p className="text-sm">{applicant.ranking_rationale}</p>
                        </div>
                        <div>
                          <p className="text-xs font-medium text-muted-foreground mb-2">Skill Heatmap</p>
                          <div className="flex flex-wrap gap-2">
                            {Array.isArray(applicant.skill_heatmap) && applicant.skill_heatmap.map((sh, j) => (
                              <HeatmapCell key={j} skill={sh.skill} proficiency={sh.proficiency} />
                            ))}
                          </div>
                        </div>
                        <div>
                          <p className="text-xs font-medium text-muted-foreground mb-2">Resume Highlights</p>
                          <div className="flex flex-wrap gap-1.5">
                            {Array.isArray(applicant.resume_highlights) && applicant.resume_highlights.map((h, j) => (
                              <Badge key={j} variant="secondary" className="text-[10px]">{h}</Badge>
                            ))}
                          </div>
                        </div>
                        {Array.isArray(applicant.bias_flags) && applicant.bias_flags.length > 0 && (
                          <div className="p-3 rounded-lg bg-yellow-50 border border-yellow-200">
                            <p className="text-xs font-medium text-yellow-700 mb-1">Bias Flags</p>
                            {applicant.bias_flags.map((f, j) => (
                              <p key={j} className="text-xs text-yellow-600">{f}</p>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : !rankingLoading && !rankingError ? (
            <EmptyState
              title="No applicants ranked yet"
              description="Click Rank Applicants to get AI-powered scoring with skill heatmaps and bias checks."
              action={<Button onClick={handleRankApplicants}><HiSparkles className="w-4 h-4 mr-2" /> Rank Applicants</Button>}
            />
          ) : null}
        </>
      )}
    </div>
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // MAIN LAYOUT
  // ═══════════════════════════════════════════════════════════════════════════
  const currentMenu = role === 'seeker' ? seekerMenu : recruiterMenu;
  const currentView = role === 'seeker' ? seekerView : recruiterView;

  const renderContent = () => {
    if (role === 'seeker') {
      switch (seekerView) {
        case 'dashboard': return <SeekerDashboard />;
        case 'resume': return <ResumeIntelligenceScreen />;
        case 'jobmatch': return <JobMatchExplorerScreen />;
        case 'autoapply': return <AutoApplyScreen />;
      }
    } else {
      switch (recruiterView) {
        case 'dashboard': return <RecruiterDashboardScreen />;
        case 'applicants': return <RecruiterApplicantScreen />;
      }
    }
  };

  return (
    <div className="min-h-screen bg-background flex">
      {/* Sidebar */}
      <aside className={`${sidebarOpen ? 'w-64' : 'w-0 overflow-hidden'} transition-all duration-300 border-r bg-[hsl(270,28%,95%)] flex-shrink-0`}>
        <div className="h-full flex flex-col w-64">
          {/* Logo */}
          <div className="p-5 border-b border-[hsl(270,25%,88%)]">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-lg bg-primary text-primary-foreground">
                <HiCpuChip className="w-5 h-5" />
              </div>
              <span className="text-lg font-bold tracking-tight">CRIOS</span>
            </div>
          </div>

          {/* Role Switch */}
          <div className="p-3 border-b border-[hsl(270,25%,88%)]">
            <div className="flex rounded-lg bg-[hsl(270,25%,90%)] p-0.5">
              <button
                className={`flex-1 text-xs font-medium py-1.5 px-3 rounded-md transition-colors ${role === 'seeker' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                onClick={() => { setRole('seeker'); setSeekerView('dashboard'); }}
              >
                Job Seeker
              </button>
              <button
                className={`flex-1 text-xs font-medium py-1.5 px-3 rounded-md transition-colors ${role === 'recruiter' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                onClick={() => { setRole('recruiter'); setRecruiterView('dashboard'); }}
              >
                Recruiter
              </button>
            </div>
          </div>

          {/* Nav Items */}
          <nav className="flex-1 p-3 space-y-1">
            {currentMenu.map(item => {
              const isActive = currentView === item.id;
              return (
                <button
                  key={item.id}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-[hsl(270,30%,10%)] hover:bg-[hsl(270,25%,90%)]'
                  }`}
                  onClick={() => role === 'seeker' ? setSeekerView(item.id as SeekerView) : setRecruiterView(item.id as RecruiterView)}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Footer */}
          <div className="p-3 border-t border-[hsl(270,25%,88%)]">
            <button
              className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:bg-[hsl(270,25%,90%)] transition-colors"
              onClick={() => setRole(null)}
            >
              <HiArrowPath className="w-4 h-4" />
              <span>Switch Role</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navbar */}
        <header className="h-14 border-b bg-background/80 backdrop-blur-sm flex items-center px-4 gap-4 sticky top-0 z-40">
          <Button variant="ghost" size="icon" className="shrink-0" onClick={() => setSidebarOpen(!sidebarOpen)}>
            <HiBars3 className="w-5 h-5" />
          </Button>

          <div className="flex-1" />

          {/* Privacy Mode Toggle */}
          <div className="flex items-center gap-2">
            <HiShieldCheck className={`w-5 h-5 transition-colors ${privacyMode ? 'text-green-600' : 'text-muted-foreground'}`} />
            <Switch checked={privacyMode} onCheckedChange={setPrivacyMode} />
            <span className="text-xs text-muted-foreground hidden sm:inline">Privacy</span>
          </div>

          <Separator orientation="vertical" className="h-6" />

          {/* User Avatar */}
          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">
            {role === 'seeker' ? 'JS' : 'RC'}
          </div>
        </header>

        {/* Privacy Banner */}
        {privacyMode && (
          <div className="bg-green-50 border-b border-green-200 px-4 py-2 flex items-center gap-2 text-xs text-green-700">
            <HiShieldCheck className="w-4 h-4" />
            <span className="font-medium">Privacy Mode Active</span>
            <span className="hidden sm:inline">-- External API fallback disabled. All inference running locally.</span>
          </div>
        )}

        {/* Page Content */}
        <main className="flex-1 p-4 md:p-6 overflow-y-auto">
          {renderContent()}
        </main>
      </div>
    </div>
  );
}
