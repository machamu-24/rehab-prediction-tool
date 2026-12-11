import { RULE_TYPE_LABELS } from "@shared/ruleTypes";
import { FIM_MOTOR_OUTCOME_NAME, getPredictionOutcomes, resolvePredictionOutcomeId } from "@shared/outcomeSelection";
import { TimeQueryEditor } from "@/components/TimeQueryEditor";
import { KoyamaTimeSummary } from "@/components/KoyamaTimeSummary";
import { predictionTimeContext, usesKoyamaTimeAxis, hasKoyamaTimeAxis } from "@/lib/predictionTimeContext";
import { koyamaSharedInputs, koyamaSharedInputSource } from "@/lib/koyamaSharedInputs";
import { getFimTotalCalculation, withCalculatedFimTotals } from "@shared/patientFimTotals";
import { FimTotalCalculation } from "@/components/FimTotalCalculation";
import { NomogramReferenceCard } from "@/components/NomogramReferenceCard";
import {
  timeQuerySchema,
  timeMatchLabel,
  requiresTimingReview,
  type TimeQuery,
} from "@shared/literatureTimeline";
import {
  getResultDisplayStatus,
  getExclusionReasonLabel,
  isConsensusResult,
  isContinuousResult,
  REFERENCE_RESULT_DESCRIPTION,
  REFERENCE_LITERATURE_DESCRIPTION,
  type ResultDisplayStatus,
} from "@shared/resultStatus";
const isDemoMode = import.meta.env.VITE_DEMO_MODE === "true";
import { TimelineSummary } from "@/components/LiteratureTimeline";
import {
  NumericPredictionResults,
  NumericPredictionValue,
} from "@/components/NumericPredictionResults";
import { patientInputsSchema } from "@shared/patientValidation";
import { omitInvalidPatientScores } from "@shared/patientScoreRanges";
import { PatientNumberInput } from "@/components/PatientNumberInput";
import { PatientModelPicker } from "@/components/PatientModelPicker";
import { SavedAssessmentPicker } from "@/components/SavedAssessmentPicker";
import { SavedInputsTable } from "@/components/SavedInputsTable";
import { prepareSavedAssessment, readReuseContext, readReuseRequest, savedDateLabel, savedPhaseLabel, savedFieldName, savedFieldDefinitions, type ReuseContext, type ReuseMode, type SavedAssessment } from "@/lib/savedAssessment";
import { useLocation, useSearch } from "wouter";
import { createPatientModelPreset, type PatientModel, type PatientModelPhase } from "@shared/patientModels";
import type {
  EngineOutput as EvaluationOutput,
  RuleEvaluationResult,
} from "@shared/ruleEngine";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Activity,
  AlertCircle,
  BookOpen,
  CornerUpLeft,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  ExternalLink,
  Info,
  Lightbulb,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { PatientSectionCard } from "@/components/PatientSectionCard";

// 3状態トグルコンポーネント（項目ごとに選択肢を明示できる）
function TriStateToggle({
  value,
  onChange,
  labels,
  labelledBy,
  describedBy,
}: {
  value: boolean | undefined;
  onChange: (v: boolean | undefined) => void;
  labels?: FieldDef["booleanLabels"];
  labelledBy?: string;
  describedBy?: string;
}) {
  const states: {
    label: string;
    val: boolean | undefined;
    activeClass: string;
  }[] = [
    {
      label: "未評価",
      val: undefined,
      activeClass: "bg-muted text-muted-foreground border-border",
    },
    {
      label: labels?.true ?? "あり",
      val: true,
      activeClass: "bg-primary text-primary-foreground",
    },
    {
      label: labels?.false ?? "なし",
      val: false,
      activeClass: "bg-primary text-primary-foreground",
    },
  ];
  return (
    <div
      role="group"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      className="flex rounded-md border border-border overflow-hidden text-xs font-medium"
    >
      {states.map(s => (
        <button
          key={String(s.val)}
          type="button"
          aria-pressed={value === s.val}
          onClick={() => onChange(s.val)}
          className={`relative px-3 py-1.5 transition-colors border-r last:border-r-0 border-border focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-current ${
            value === s.val
              ? s.activeClass
              : "bg-background text-muted-foreground hover:bg-muted/60"
          }`}
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}

type PatientInputs = Record<string, string | number | boolean | undefined>;

import {
  PATIENT_FIELDS,
  BASIC_PATIENT_SECTION,
  ONSET_DAY_FIELD,
  ONSET_DAY_ALIASES,
  getRequiredPatientFields,
  getVisiblePatientSections,
  type FieldDef,
  type SectionDef,
} from "@/lib/patientFields";
import { admissionSharedInputs, initiallyLinkAdmissionDays, switchAdmissionPhase } from "@/lib/admissionSharedInputs";
import { commonPatientInputField, COMMON_HEMIPARESIS_FIELD, LEGACY_UNILATERAL_FIELD } from "@shared/patientInputAliases";
import {
  ASSESSMENT_PHASES,
  assessmentSchema,
  getAssessmentFieldPhase,
  isAssessmentFieldAvailable,
  getInputsForAssessmentPhase,
} from "@shared/assessment";

type RuleResult = RuleEvaluationResult;
type EngineOutput = EvaluationOutput & { predictionId?: number };
type MissingInputAction = (fields: readonly string[]) => ReactNode;
type ScrollRequest = { kind: "summary" } | { kind: "input"; fields: Set<string> };

const knownPatientFieldKeys = new Set(
  PATIENT_FIELDS.flatMap(section => section.fields.map(field => field.key))
);

function missingInputKey(key: string) {
  return ONSET_DAY_ALIASES.some(alias => alias === key)
    ? ONSET_DAY_FIELD
    : commonPatientInputField(key);
}



const EVIDENCE_COLORS: Record<string, string> = {
  "Systematic Review": "bg-purple-100 text-purple-800 border-purple-300",
  RCT: "bg-blue-100 text-blue-800 border-blue-300",
  "Cohort Study": "bg-green-100 text-green-800 border-green-300",
  "Case-Control": "bg-yellow-100 text-yellow-800 border-yellow-300",
  "Expert Classification": "bg-gray-100 text-gray-700 border-gray-300",
  Other: "bg-gray-100 text-gray-600 border-gray-200",
};

function formatPercentMetric(value: number): string {
  const normalized = value <= 1 ? value * 100 : value;
  return `${normalized.toFixed(1)}%`;
}

type RuleStatus = ResultDisplayStatus;
const getRuleStatus = getResultDisplayStatus;

const RULE_STATUS_STYLES: Record<
  RuleStatus,
  {
    label: string;
    border: string;
    bg: string;
    text: string;
    badge: string;
    swatch: string;
  }
> = {
  literature: {
    label: "参考文献（原文確認）",
    border: "border-blue-200 dark:border-blue-800",
    bg: "bg-blue-50 dark:bg-blue-950",
    text: "text-blue-900 dark:text-blue-100",
    badge: "border-blue-300 bg-blue-100 text-blue-900 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-100",
    swatch: "bg-[#406997] dark:bg-[#7da8d8]",
  },
  reference: {
    label: "参考結果",
    border: "border-slate-200 dark:border-slate-700",
    bg: "bg-slate-50 dark:bg-slate-900",
    text: "text-slate-900 dark:text-slate-100",
    badge: "border-slate-300 bg-slate-100 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100",
    swatch: "bg-[#525960] dark:bg-[#b8c0c9]",
  },
  supports: {
    label: "目標アウトカムを支持",
    border: "border-emerald-200 dark:border-emerald-800",
    bg: "bg-emerald-50 dark:bg-emerald-950",
    text: "text-emerald-900 dark:text-emerald-100",
    badge: "border-emerald-300 bg-emerald-100 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100",
    swatch: "bg-[#0e7a45] dark:bg-[#6bc498]",
  },
  against: {
    label: "目標アウトカムの達成困難を示唆",
    border: "border-rose-200 dark:border-rose-800",
    bg: "bg-rose-50 dark:bg-rose-950",
    text: "text-rose-900 dark:text-rose-100",
    badge: "border-rose-300 bg-rose-100 text-rose-900 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-100",
    swatch: "bg-[#b33b36] dark:bg-[#f29792]",
  },
  estimate: {
    label: "数値予測",
    border: "border-violet-200 dark:border-violet-800",
    bg: "bg-violet-50 dark:bg-violet-950",
    text: "text-violet-900 dark:text-violet-100",
    badge: "border-violet-300 bg-violet-100 text-violet-900 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-100",
    swatch: "bg-[#7a5bb0] dark:bg-[#baa7e0]",
  },
  excluded: {
    label: "判定対象外",
    border: "border-neutral-200 dark:border-neutral-700",
    bg: "bg-neutral-50 dark:bg-neutral-900",
    text: "text-neutral-900 dark:text-neutral-100",
    badge: "border-neutral-300 bg-neutral-100 text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100",
    swatch: "bg-[#81786d] dark:bg-[#a29a90]",
  },
};

const CLASSIFICATION_STATUS_ORDER = [
  "supports",
  "against",
  "reference",
  "literature",
  "excluded",
] as const satisfies readonly RuleStatus[];

function groupRuleResults(
  results: RuleResult[]
): Record<RuleStatus, RuleResult[]> {
  const groups: Record<RuleStatus, RuleResult[]> = {
    literature: [],
    reference: [],
    supports: [],
    against: [],
    estimate: [],
    excluded: [],
  };
  for (const result of results) {
    groups[getRuleStatus(result)].push(result);
  }
  return groups;
}

export function LiteratureSummary({
  results,
  renderMissingInputAction,
}: {
  results: RuleResult[];
  renderMissingInputAction?: MissingInputAction;
}) {
  const continuousResults = results.filter(isContinuousResult);
  const classificationResults = results.filter(
    result => !isContinuousResult(result)
  );
  const counts = classificationResults.reduce(
    (acc, r) => {
      acc[getRuleStatus(r)] += 1;
      return acc;
    },
    {
      literature: 0,
      reference: 0,
      supports: 0,
      against: 0,
      estimate: 0,
      excluded: 0,
    } as Record<RuleStatus, number>
  );
  const judgedCount =
    counts.supports + counts.against + counts.estimate + counts.reference;
  const aggregatedResults = classificationResults.filter(isConsensusResult);
  const timingReviewCount = aggregatedResults.filter(
    r => requiresTimingReview(r.timeMatch)
  ).length;

  return (
    <div id="literature-summary" className="scroll-mt-20 space-y-4">
      {continuousResults.length > 0 && (
        <NumericPredictionResults
          results={continuousResults}
          renderMissingInputAction={renderMissingInputAction}
        />
      )}
      {(classificationResults.length > 0 || results.length === 0) && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">文献照合サマリー</CardTitle>
            <CardDescription>
              入力条件に対して登録済み文献ルールが示す傾向です。患者さんの予測確率ではありません。
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span>
                登録ルール:{" "}
                <strong className="text-foreground">
                  {classificationResults.length}
                </strong>
                件
              </span>
              <span>
                評価できたルール:{" "}
                <strong className="text-foreground">{judgedCount}</strong>件
              </span>
            </div>
            {classificationResults.some(r => r.timeMatch) && (
              <p className="text-xs text-muted-foreground">
                支持・困難の集計対象：{aggregatedResults.length}件
                {" ／ うち評価時期の確認："}{timingReviewCount}件
              </p>
            )}
            {classificationResults.some(r => requiresTimingReview(r.timeMatch)) && (
              <p className="text-xs text-muted-foreground">
                日数差による集計の制限はありません。各文献の評価時点・アウトカム測定時点は詳細で確認できます。
              </p>
            )}
            {/* 原文確認と対象外も、登録ルール全体に占める割合を表示する。 */}
            {classificationResults.length > 0 && (
              <div
                aria-hidden="true"
                className="flex h-3 overflow-hidden rounded-full bg-muted"
              >
                {CLASSIFICATION_STATUS_ORDER.filter(status => counts[status] > 0).map(status => (
                  <div
                    key={status}
                    className={`border-r border-card last:border-r-0 ${RULE_STATUS_STYLES[status].swatch}`}
                    style={{ width: `${100 * counts[status] / classificationResults.length}%` }}
                  />
                ))}
              </div>
            )}
            <ul aria-label="文献照合の内訳" className="grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
              {CLASSIFICATION_STATUS_ORDER.map(status => {
                const style = RULE_STATUS_STYLES[status];
                return (
                  <li key={status} className="flex items-baseline gap-2 text-xs">
                    <span aria-hidden="true" className={`size-2 shrink-0 self-center rounded-sm ${style.swatch}`} />
                    <p>{style.label}</p>
                    <p className="ml-auto shrink-0 font-semibold tabular-nums">{counts[status]}件</p>
                  </li>
                );
              })}
            </ul>
            {counts.reference > 0 && (
              <p className="text-xs text-muted-foreground">
                参考結果：{REFERENCE_RESULT_DESCRIPTION}
              </p>
            )}
            {counts.literature > 0 && (
              <p className="text-xs text-muted-foreground">参考文献（原文確認）：{REFERENCE_LITERATURE_DESCRIPTION}</p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function RuleResultCard({
  result,
  classification = false,
  renderMissingInputAction,
}: {
  result: RuleResult;
  classification?: boolean;
  renderMissingInputAction?: MissingInputAction;
}) {
  const [open, setOpen] = useState(false);
  const status = getRuleStatus(result);
  const continuous = isContinuousResult(result);
  const statusStyle =
    continuous && status === "estimate"
      ? { ...RULE_STATUS_STYLES[status], label: "数値予測" }
      : RULE_STATUS_STYLES[status];
  const hasLiteratureSummary =
    Boolean(result.literatureSummary.overview) ||
    Boolean(result.literatureSummary.targetPopulation) ||
    result.literatureSummary.predictors.length > 0 ||
    Boolean(result.literatureSummary.clinicalNote);
  const statusIcon =
    status === "supports" ? (
      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
    ) : status === "against" ? (
      <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
    ) : (
      <Info className="h-4 w-4 shrink-0 text-slate-500" />
    );

  const missingInputAction = result.status === "missing_input"
    ? renderMissingInputAction?.(result.missingFields)
    : null;
  if (result.referenceOnly) {
    return <NomogramReferenceCard result={{ ...result, referenceOnly: result.referenceOnly }} missingInputAction={missingInputAction} />;
  }

  if (!result.isApplicable) {
    return (
      <div
        className={`rounded-lg border p-3 ${statusStyle.border} ${statusStyle.bg}`}
      >
        <div className="flex items-start gap-2">
          <span className="mt-0.5">{statusIcon}</span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className={`text-sm font-medium ${statusStyle.text}`}>
                {result.ruleName}
              </p>
              <Badge
                variant="outline"
                className={`text-xs px-1.5 py-0 ${statusStyle.badge}`}
              >
                {getExclusionReasonLabel(result)}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {result.status === "missing_input" &&
              result.missingFields.length > 0
                ? `不足している評価項目：${result.missingFields.map(field => savedFieldName(missingInputKey(field))).join("、")}`
                : (result.unavailableReason ??
                  "この履歴には判定対象外となった理由が記録されていません。")}
            </p>
            {result.status === "missing_input" && (
              <p className="text-xs text-muted-foreground mt-1">
                不足項目を評価・入力すると、再照合できます。
              </p>
            )}
            {missingInputAction}
          </div>
        </div>
      </div>
    );
  }

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <div
        className={`rounded-lg border ${statusStyle.border} overflow-hidden`}
      >
        <CollapsibleTrigger asChild>
          <div
            className={`flex items-start gap-3 p-3 cursor-pointer hover:opacity-90 transition-opacity ${statusStyle.bg}`}
          >
            <span className="mt-0.5">{statusIcon}</span>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-sm font-semibold">{result.ruleName}</p>
                <Badge
                  variant="outline"
                  className={`text-xs px-1.5 py-0 ${statusStyle.badge}`}
                >
                  {classification ? "分類結果" : statusStyle.label}
                </Badge>
                <Badge variant="outline" className="text-xs px-1.5 py-0">
                  {RULE_TYPE_LABELS[result.ruleType] ?? result.ruleType}
                </Badge>
                {result.timeMatch && (
                  <Badge variant="outline" className="text-xs px-1.5 py-0">
                    {timeMatchLabel(result.timeMatch)}
                  </Badge>
                )}
                <Badge
                  variant="outline"
                  className={`text-xs px-1.5 py-0 border ${EVIDENCE_COLORS[result.evidenceLevel] ?? ""}`}
                >
                  {result.evidenceLevel}
                </Badge>
              </div>
              {continuous ? (
                <NumericPredictionValue result={result} />
              ) : (
                <p className={classification ? "text-base font-semibold mt-2" : "text-xs mt-1"}>{result.prediction}</p>
              )}
              <TimelineSummary
                definition={{ timeline: result.timeline }}
                continuous={continuous}
              />
              {result.probability !== null && (
                <p className="text-xs text-muted-foreground">
                  確率: {(result.probability * 100).toFixed(1)}%
                </p>
              )}
            </div>
            <div className="shrink-0 text-muted-foreground">
              {open ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </div>
          </div>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="px-3 pb-3 pt-2 border-t border-dashed space-y-3">
            {result.timeMatch && !continuous && (
              <div className="space-y-1">
                <p className="text-xs font-medium">評価時期について</p>
                <p className="text-xs text-muted-foreground">{result.timeMatch.reason}</p>
              </div>
            )}
            {hasLiteratureSummary && (
              <div className="bg-background rounded-md border p-3 space-y-2">
                <p className="text-xs font-semibold text-foreground">
                  文献の要点
                </p>
                {result.literatureSummary.overview && (
                  <p className="text-xs text-muted-foreground">
                    {result.literatureSummary.overview}
                  </p>
                )}
                {result.literatureSummary.targetPopulation && (
                  <p className="text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">対象: </span>
                    {result.literatureSummary.targetPopulation.replace(
                      /^対象[:：]\s*/,
                      ""
                    )}
                  </p>
                )}
                {result.literatureSummary.predictors.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    <span className="text-xs font-medium text-foreground mr-1">
                      使用評価:
                    </span>
                    {result.literatureSummary.predictors.map(predictor => (
                      <Badge
                        key={predictor}
                        variant="secondary"
                        className="text-xs px-1.5 py-0"
                      >
                        {predictor}
                      </Badge>
                    ))}
                  </div>
                )}
                {result.literatureSummary.clinicalNote && (
                  <p className="text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">補足: </span>
                    {result.literatureSummary.clinicalNote}
                  </p>
                )}
              </div>
            )}

            {result.matchExplanation.length > 0 && (
              <div className="bg-background rounded-md border p-3 space-y-2">
                <p className="text-xs font-semibold text-foreground">
                  今回の入力で該当した理由
                </p>
                <div className="space-y-1">
                  {result.matchExplanation.map((line, i) => (
                    <p key={i} className="text-xs text-muted-foreground">
                      {line}
                    </p>
                  ))}
                </div>
              </div>
            )}

            {/* 精度指標 */}
            {(result.accuracy ||
              result.sensitivity ||
              result.specificity ||
              result.auc) && (
              <div className="flex flex-wrap gap-3 text-xs">
                {result.accuracy && (
                  <span className="text-muted-foreground">
                    文献内正診率:{" "}
                    <strong>
                      {formatPercentMetric(Number(result.accuracy))}
                    </strong>
                  </span>
                )}
                {result.sensitivity && (
                  <span className="text-muted-foreground">
                    感度:{" "}
                    <strong>
                      {formatPercentMetric(Number(result.sensitivity))}
                    </strong>
                  </span>
                )}
                {result.specificity && (
                  <span className="text-muted-foreground">
                    特異度:{" "}
                    <strong>
                      {formatPercentMetric(Number(result.specificity))}
                    </strong>
                  </span>
                )}
                {result.auc && (
                  <span className="text-muted-foreground">
                    AUC: <strong>{result.auc.toFixed(2)}</strong>
                  </span>
                )}
              </div>
            )}
            {/* 文献リンク */}
            <div className="flex items-center gap-2">
              <BookOpen className="h-3 w-3 text-muted-foreground shrink-0" />
              <span className="text-xs text-muted-foreground">
                {result.source}
              </span>
              {result.sourceUrl && (
                <a
                  href={result.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline shrink-0"
                >
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>
        </CollapsibleContent>
      </div>
    </Collapsible>
  );
}

export function LiteratureResults({
  results,
  children,
  outcomeName,
  renderMissingInputAction,
}: {
  results: RuleResult[];
  children?: ReactNode;
  outcomeName?: string;
  renderMissingInputAction?: MissingInputAction;
}) {
  const classificationResults = results.filter(
    result => !isContinuousResult(result)
  );
  const groupedResults = groupRuleResults(classificationResults);
  if (outcomeName === FIM_MOTOR_OUTCOME_NAME) {
    const numericResults = results.filter(isContinuousResult);
    return (
      <div className="space-y-4">
        <div id="literature-summary" className="scroll-mt-20 space-y-4">
          {numericResults.length > 0 && <NumericPredictionResults results={numericResults} renderMissingInputAction={renderMissingInputAction} />}
          {classificationResults.length > 0 && (
            <Card className="border-slate-200">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">運動FIMの到達分類</CardTitle>
                <CardDescription>
                  文献ごとの基準に到達するかを示す結果です。Fukudaの基準は発症90日後の運動FIM 62点以上です。上の点数予測と、それぞれの予測対象時点をあわせて確認してください。
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {classificationResults.map(result => (
                  <RuleResultCard key={result.ruleId} result={result} classification renderMissingInputAction={renderMissingInputAction} />
                ))}
              </CardContent>
            </Card>
          )}
          {results.length === 0 && <p className="text-sm text-muted-foreground">このアウトカムに登録された有効な文献ルールがありません。</p>}
        </div>
        {children}
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <LiteratureSummary results={results} renderMissingInputAction={renderMissingInputAction} />
      {children}
      {/* 個別ルール結果 */}
      {(classificationResults.length > 0 || results.length === 0) && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">該当文献の照合結果</CardTitle>
            <CardDescription>
              評価できたルール:{" "}
              {
                classificationResults.filter(result => result.isApplicable)
                  .length
              }
              件 / 登録ルール: {classificationResults.length}件
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {groupedResults &&
              CLASSIFICATION_STATUS_ORDER.map(status => {
                const items = groupedResults[status];
                if (items.length === 0) return null;
                const style = RULE_STATUS_STYLES[status];
                if (status === "excluded") {
                  return (
                    <details
                      key={status}
                      className={`group rounded-md border ${style.border}`}
                    >
                      <summary
                        className={`flex cursor-pointer list-none items-center justify-between gap-3 rounded-md px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-4 [&::-webkit-details-marker]:hidden ${style.bg} ${style.text}`}
                      >
                        <span className="flex items-center gap-2 text-sm font-semibold">
                          <ChevronRight
                            className="h-4 w-4 transition-transform group-open:rotate-90"
                            aria-hidden="true"
                          />
                          {style.label}
                        </span>
                        <span className="flex items-center gap-2">
                          <span className="text-xs">文献と理由を確認</span>
                          <Badge
                            variant="outline"
                            className={`text-xs ${style.badge}`}
                          >
                            {items.length}件
                          </Badge>
                        </span>
                      </summary>
                      <div className="space-y-2 p-3">
                        <p className="text-xs text-muted-foreground">
                          入力不足・条件不一致・計算未対応などの理由で、今回の判定に含めていない文献です。追加で必要な評価は「追加評価の提案」でも確認できます。
                        </p>
                        {items.map(result => (
                          <RuleResultCard key={result.ruleId} result={result} renderMissingInputAction={renderMissingInputAction} />
                        ))}
                      </div>
                    </details>
                  );
                }
                return (
                  <section key={status} className="space-y-2">
                    <div
                      className={`flex items-center justify-between rounded-md border px-3 py-2 ${style.border} ${style.bg}`}
                    >
                      <h3 className={`text-sm font-semibold ${style.text}`}>
                        {style.label}
                      </h3>
                      <Badge
                        variant="outline"
                        className={`text-xs ${style.badge}`}
                      >
                        {items.length}件
                      </Badge>
                    </div>
                    {status === "reference" && (
                      <p className="text-xs text-muted-foreground px-1">
                        {REFERENCE_RESULT_DESCRIPTION}
                      </p>
                    )}
                    {status === "literature" && (
                      <p className="text-xs text-muted-foreground px-1">{REFERENCE_LITERATURE_DESCRIPTION}</p>
                    )}
                    <div className="space-y-2">
                      {items.map(r => (
                        <RuleResultCard key={r.ruleId} result={r} />
                      ))}
                    </div>
                  </section>
                );
              })}
            {classificationResults.length === 0 && (
              <div className="text-center py-8 text-muted-foreground">
                <Info className="h-8 w-8 mx-auto mb-2 opacity-40" />
                <p className="text-sm">
                  このアウトカムに登録された文献ルールがありません
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function PredictPage() {
  const [, navigate] = useLocation();
  const search = useSearch();
  const reuseRequest = useMemo(() => readReuseRequest(search), [search]);
  const appliedRequest = useRef<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [reuseContext, setReuseContext] = useState<ReuseContext | null>(null);
  const [reuseWarnings, setReuseWarnings] = useState<string[]>([]);
  const [reuseError, setReuseError] = useState("");
  const [selectedOutcomeId, setSelectedOutcomeId] = useState<number | null>(
    null
  );
  const [enteredInputs, setInputs] = useState<PatientInputs>({});
  const [result, setResult] = useState<EngineOutput | null>(null);
  const [evaluatedInputKey, setEvaluatedInputKey] = useState("");
  const [savedPredictionId, setSavedPredictionId] = useState<number | null>(
    null
  );
  const [caseId, setCaseId] = useState("");
  const [assessedOn, setAssessedOn] = useState(() =>
    new Date().toLocaleDateString("en-CA")
  );
  const [assessmentPhase, setAssessmentPhase] =
    useState<keyof typeof ASSESSMENT_PHASES>("admission");
  const [timeContext, setTimeContext] = useState<TimeQuery>({ kind: "future" });
  const [admissionDaysLinked, setAdmissionDaysLinked] = useState(true);
  const [showAllFields, setShowAllFields] = useState(false);
  const [sectionOpen, setSectionOpen] = useState<Record<string, boolean>>({});
  const [scrollRequest, setScrollRequest] = useState<ScrollRequest | null>(null);
  const utils = trpc.useUtils();

  const { data: outcomes, isLoading: outcomesLoading, error: outcomesError } =
    trpc.outcomes.list.useQuery();
  const requestedHistory = trpc.history.get.useQuery({ id: reuseRequest?.id ?? 0 }, { enabled: Boolean(reuseRequest) });
  const predictionOutcomes = getPredictionOutcomes(outcomes ?? []);
  useEffect(() => {
    if (!outcomes) return;
    const resolved = resolvePredictionOutcomeId(selectedOutcomeId, outcomes);
    if (resolved !== selectedOutcomeId) {
      setSelectedOutcomeId(resolved);
      setResult(null);
    }
  }, [outcomes, selectedOutcomeId]);
  const selectedOutcome = outcomes?.find(o => o.id === selectedOutcomeId);
  const { data: availableRules } = trpc.rules.list.useQuery(
    { outcomeId: selectedOutcomeId ?? undefined },
    { enabled: selectedOutcomeId !== null }
  );
  const daySynchronizationEnabled = !isDemoMode && !usesKoyamaTimeAxis(availableRules);
  const admissionInputs = admissionSharedInputs(enteredInputs, timeContext, assessmentPhase, admissionDaysLinked && daySynchronizationEnabled);
  const inputs = hasKoyamaTimeAxis(availableRules)
    ? koyamaSharedInputs(admissionInputs, timeContext)
    : withCalculatedFimTotals(admissionInputs);
  const currentInputKey = JSON.stringify({
    outcomeId: selectedOutcomeId,
    inputs,
    caseId,
    assessedOn,
    assessmentPhase,
    timeContext,
  });
  const resultIsStale =
    result !== null && currentInputKey !== evaluatedInputKey;
  const requiredFields = useMemo(
    () => getRequiredPatientFields(availableRules, isDemoMode ? undefined : timeContext.kind),
    [availableRules, timeContext.kind]
  );
  const displayedFields = new Set([
    ...requiredFields,
    ...(reuseContext ? Object.keys(enteredInputs) : []),
  ]);
  const inputJump = result && scrollRequest?.kind === "input" ? scrollRequest : null;
  const phaseInputs = getInputsForAssessmentPhase(inputs, assessmentPhase);

  const getInputSections = (fields: ReadonlySet<string>) => {
    const sections = getVisiblePatientSections(fields, showAllFields);
    const additionalFields: FieldDef[] = Array.from(fields)
      .filter(key => !knownPatientFieldKeys.has(key) && commonPatientInputField(key) === key)
      .map(key => {
        const value = enteredInputs[key];
        return savedFieldDefinitions.get(key) ?? {
          key,
          label: savedFieldName(key),
          type: typeof value === "boolean" ? "boolean"
            : typeof value === "string" && value !== "" && !Number.isFinite(Number(value)) ? "text"
            : "number",
        };
      });
    if (additionalFields.length > 0) {
      sections.push({ section: "追加された文献の評価項目", fields: additionalFields });
    }
    return sections;
  };
  const visibleSections = getInputSections(new Set([...displayedFields, ...(inputJump?.fields ?? [])]));
  const sectionKey = (section: SectionDef) =>
    JSON.stringify([selectedOutcomeId, timeContext.kind, section.section]);

  const jumpToMissingInputs = (missingFields: readonly string[]) => {
    const fields = new Set(missingFields.map(missingInputKey));
    const openSections = getInputSections(new Set([...displayedFields, ...fields]))
      .filter(section => section.fields.some(field => fields.has(field.key)));
    setSectionOpen(previous => ({
      ...previous,
      ...Object.fromEntries(openSections.map(section => [sectionKey(section), true])),
    }));
    setScrollRequest({ kind: "input", fields });
  };

  const renderMissingInputAction: MissingInputAction = fields => fields.length > 0 && (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className="mt-2 border-input bg-card text-foreground"
      onClick={() => jumpToMissingInputs(fields)}
    >
      <CornerUpLeft aria-hidden="true" />
      不足している入力を開く
    </Button>
  );

  const saveDraft = () => {
    try {
      sessionStorage.setItem("rehab-local-draft-v2", JSON.stringify({
        ...JSON.parse(currentInputKey),
        inputs: enteredInputs,
        admissionDaysLinked,
        reuseContext,
      }));
      toast.success("このタブに下書きを保存しました（タブを閉じるまで保持）");
    } catch {
      toast.error("下書きを保存できませんでした");
    }
  };
  const restoreDraft = () => {
    try {
      const raw = sessionStorage.getItem("rehab-local-draft-v2");
      if (!raw) {
        toast.info("このタブに下書きはありません");
        return;
      }
      const draft = JSON.parse(raw);
      if (
        !draft.inputs ||
        typeof draft.inputs !== "object" ||
        Array.isArray(draft.inputs) ||
        (draft.outcomeId !== null && !Number.isSafeInteger(draft.outcomeId))
      )
        throw new Error();
      for (const value of Object.values(draft.inputs))
        if (!["string", "number", "boolean"].includes(typeof value))
          throw new Error();
      const meta = assessmentSchema.parse(draft);
      setTimeContext(
        draft.timeContext
          ? timeQuerySchema.parse(draft.timeContext)
          : { kind: "future" }
      );
      const restoredInputs = omitInvalidPatientScores(draft.inputs);
      setInputs(restoredInputs as PatientInputs);
      setAdmissionDaysLinked(typeof draft.admissionDaysLinked === "boolean" ? draft.admissionDaysLinked : initiallyLinkAdmissionDays(restoredInputs as PatientInputs, draft.timeContext ? timeQuerySchema.parse(draft.timeContext) : { kind: "future" }));
      setReuseContext(readReuseContext(draft.reuseContext));
      setReuseWarnings([]);
      setSelectedOutcomeId(outcomes ? resolvePredictionOutcomeId(draft.outcomeId, outcomes) : draft.outcomeId);
      setCaseId(meta.caseId ?? "");
      if (meta.assessedOn) setAssessedOn(meta.assessedOn);
      if (meta.assessmentPhase) setAssessmentPhase(meta.assessmentPhase);
      setResult(null);
      setSavedPredictionId(null);
      if (Object.keys(restoredInputs).length < Object.keys(draft.inputs).length)
        toast.info("下書きを復元しました。範囲外の点数は空欄にしました");
      else toast.success("下書きを復元しました");
    } catch {
      toast.error("下書きの形式が不正です。復元できませんでした");
    }
  };

  const predictMutation = trpc.predict.run.useMutation({
    onMutate: () => ({ inputKey: currentInputKey }),
    onSuccess: (data, _variables, context) => {
      setResult(data as unknown as EngineOutput);
      setEvaluatedInputKey(context?.inputKey ?? "");
      setSavedPredictionId(data.predictionId);
      utils.history.list.invalidate();
      utils.history.exportCsv.invalidate();
      setScrollRequest({ kind: "summary" });
      toast.success("文献照合が完了し、履歴に保存しました");
    },
    onError: e => toast.error(`文献照合エラー: ${e.message}`),
  });

  const previewMutation = trpc.predict.preview.useMutation({
    onMutate: () => ({ inputKey: currentInputKey }),
    onSuccess: (data, _variables, context) => {
      setResult(data);
      setEvaluatedInputKey(context?.inputKey ?? "");
      setSavedPredictionId(null);
      setScrollRequest({ kind: "summary" });
      toast.success("保存せずに照合しました");
    },
    onError: e => toast.error(`文献照合エラー: ${e.message}`),
  });
  const isEvaluating = predictMutation.isPending || previewMutation.isPending || Boolean(reuseRequest && (requestedHistory.isFetching || outcomesLoading));

  useEffect(() => {
    if (!scrollRequest) return;
    const frame = window.requestAnimationFrame(() => {
      const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth";
      if (scrollRequest.kind === "summary") {
        document.getElementById("literature-summary")?.scrollIntoView({ behavior, block: "start", inline: "nearest" });
        return;
      }
      for (const key of scrollRequest.fields) {
        const row = document.getElementById(`patient-field-${key}`);
        if (!row) continue;
        const input = row.querySelector<HTMLElement>(
          'input:enabled:not([readonly]), button[aria-pressed="true"], button[role="combobox"]'
        );
        const phase = getAssessmentFieldPhase(key);
        const phaseButton = phase && row.parentElement
          ?.querySelector<HTMLButtonElement>(`#patient-phase-help-${phase} button`);
        const target = input ? row : phaseButton || row;
        (input ?? target).focus({ preventScroll: true });
        target.scrollIntoView({ behavior, block: "center", inline: "nearest" });
        break;
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [scrollRequest]);

  const handleInputChange = (
    key: string,
    value: string | number | boolean | undefined
  ) => {
    if (key === "days_onset_to_admission" && assessmentPhase === "admission" && daySynchronizationEnabled)
      setAdmissionDaysLinked(false);
    setInputs(prev => {
      const next = { ...prev, [key]: value };
      if (key === COMMON_HEMIPARESIS_FIELD) delete next[LEGACY_UNILATERAL_FIELD];
      return next;
    });
  };

  const handleTimeContextChange = (query: TimeQuery) => {
    if (assessmentPhase === "admission" && admissionDaysLinked && daySynchronizationEnabled && !query.evaluation)
      setInputs(previous => {
        const next = { ...previous };
        delete next.days_onset_to_admission;
        return next;
      });
    setTimeContext(query);
  };

  const handleAssessmentPhaseChange = (next: keyof typeof ASSESSMENT_PHASES) => {
    const shared = switchAdmissionPhase(enteredInputs, timeContext, assessmentPhase, next, admissionDaysLinked && daySynchronizationEnabled);
    setInputs(shared.inputs);
    setTimeContext(shared.timeContext);
    setAdmissionDaysLinked(shared.linked);
    setAssessmentPhase(next);
  };

  const handleReset = () => {
    appliedRequest.current = null;
    if (reuseRequest) navigate("/", { replace: true });
    setReuseContext(null);
    setReuseWarnings([]);
    setReuseError("");
    setInputs({});
    setTimeContext({ kind: "future" });
    setAdmissionDaysLinked(true);
    setCaseId("");
    setAssessedOn(new Date().toLocaleDateString("en-CA"));
    setAssessmentPhase("admission");
    setResult(null);
    setSavedPredictionId(null);
    try {
      sessionStorage.removeItem("rehab-local-draft-v2");
    } catch {
      /* Browser storage may be disabled. */
    }
  };

  const handleLoadPatientModel = (model: PatientModel, phase: PatientModelPhase) => {
    setReuseContext(null);
    setReuseWarnings([]);
    const preset = createPatientModelPreset(model, phase);
    setInputs(preset.inputs);
    setCaseId(preset.caseId);
    setAssessedOn(preset.assessedOn);
    setAssessmentPhase(preset.assessmentPhase);
    setTimeContext(preset.timeContext);
    setAdmissionDaysLinked(initiallyLinkAdmissionDays(preset.inputs, preset.timeContext));
    setResult(null);
    setEvaluatedInputKey("");
    setSavedPredictionId(null);
    toast.success(`${model.name}（${ASSESSMENT_PHASES[phase]}）を入力しました`);
  };

  const loadSavedAssessment = useCallback((record: SavedAssessment, mode: ReuseMode) => {
    const prepared = prepareSavedAssessment(record, mode, new Date().toLocaleDateString("en-CA"));
    const resolvedOutcomeId = resolvePredictionOutcomeId(record.outcomeId, outcomes ?? []);
    setInputs(prepared.inputs);
    setCaseId(prepared.caseId);
    setAssessedOn(prepared.assessedOn);
    setAssessmentPhase(prepared.assessmentPhase);
    setTimeContext(prepared.timeContext);
    setAdmissionDaysLinked(initiallyLinkAdmissionDays(prepared.inputs, prepared.timeContext));
    setSelectedOutcomeId(resolvedOutcomeId);
    setReuseContext({ record: structuredClone(record), mode });
    setReuseWarnings([...prepared.warnings,
      ...(resolvedOutcomeId === null ? ["保存時のアウトカムは現在選択できません。照合するアウトカムを選択してください。"] : resolvedOutcomeId !== record.outcomeId ? ["保存時のアウトカムを現在の統合先へ切り替えました。選択内容を確認してください。"] : []),
    ]);
    setReuseError("");
    setResult(null);
    setEvaluatedInputKey("");
    setSavedPredictionId(null);
    setPickerOpen(false);
    toast.success(mode === "repeat" ? "保存された入力を読み込みました" : "次回評価用に引き継ぎました");
  }, [outcomes]);

  useEffect(() => {
    const record = requestedHistory.data?.prediction;
    if (!reuseRequest || !record || requestedHistory.isFetching || requestedHistory.error || !outcomes || record.id !== reuseRequest.id) return;
    const key = `${reuseRequest.id}:${reuseRequest.mode}`;
    if (appliedRequest.current === key) return;
    appliedRequest.current = key;
    try {
      loadSavedAssessment(record, reuseRequest.mode);
      navigate("/", { replace: true });
    } catch (error) {
      appliedRequest.current = null;
      setReuseError(error instanceof Error ? error.message : "保存された入力を読み込めませんでした");
    }
  }, [reuseRequest, requestedHistory.data, requestedHistory.isFetching, requestedHistory.error, outcomes, loadSavedAssessment, navigate]);

  const handlePredict = (save: boolean) => {
    if (!selectedOutcomeId) {
      toast.warning("アウトカムを選択してください");
      return;
    }
    const numericInputs: PatientInputs = {};
    for (const [k, v] of Object.entries(
      phaseInputs
    )) {
      if (v === "" || v === undefined) continue;
      if (typeof v === "boolean") {
        numericInputs[k] = v;
        continue;
      }
      const n = Number(v);
      numericInputs[k] = isNaN(n) ? v : n;
    }
    const onsetDays = numericInputs[ONSET_DAY_FIELD];
    if (onsetDays !== undefined && onsetDays !== null && onsetDays !== "") {
      for (const alias of ONSET_DAY_ALIASES) {
        numericInputs[alias] = onsetDays;
      }
    }
    const validation = patientInputsSchema.safeParse(numericInputs);
    if (!validation.success) {
      const issue = validation.error.issues[0];
      toast.error(
        `${savedFieldName(missingInputKey(issue.path.join(".")))}: ${issue.message}`
      );
      return;
    }
    const meta = assessmentSchema.safeParse({
      caseId,
      assessedOn,
      assessmentPhase,
    });
    if (!meta.success) {
      toast.error(meta.error.issues[0].message);
      return;
    }
    const time = timeQuerySchema.safeParse(
      predictionTimeContext(availableRules, validation.data, timeContext)
    );
    if (!time.success) {
      toast.error(time.error.issues[0].message);
      return;
    }
    const payload = {
      timeContext: isDemoMode ? undefined : time.data,
      outcomeId: selectedOutcomeId,
      patientInputs: validation.data,
      ...meta.data,
    };
    if (save) predictMutation.mutate(payload);
    else previewMutation.mutate(payload);
  };

  return (
    <div className="@container max-w-7xl mx-auto space-y-6">
      {/* ページヘッダー */}
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-xl bg-primary flex items-center justify-center">
          <Activity className="h-5 w-5 text-primary-foreground" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-foreground">文献照合</h1>
          <p className="text-sm text-muted-foreground">
            患者情報を入力し、登録済みの文献ルールと照合します
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 @min-[58rem]:grid-cols-[clamp(20rem,28%,22rem)_minmax(0,1fr)]">
        {/* ---- 左カラム: 入力フォーム ---- */}
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-base">保存済み症例から入力</CardTitle>
              <CardDescription>過去の評価記録を選び、再照合や次回評価に利用できます。</CardDescription></CardHeader>
            <CardContent><Button type="button" variant="outline" className="w-full" disabled={isEvaluating || outcomesLoading} onClick={() => setPickerOpen(true)}>保存済み症例を選択</Button></CardContent>
          </Card>
          <SavedAssessmentPicker open={pickerOpen} onOpenChange={setPickerOpen} disabled={isEvaluating || outcomesLoading} caseId={caseId} onLoad={(record, mode) => {
            try { loadSavedAssessment(record, mode); } catch (error) { toast.error(error instanceof Error ? error.message : "入力を読み込めませんでした"); }
          }} />
          {reuseRequest && (requestedHistory.isFetching || outcomesLoading) && <p role="status" className="text-sm text-muted-foreground">保存された評価記録を読み込んでいます…</p>}
          {(reuseError || requestedHistory.error || outcomesError) && reuseRequest && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm space-y-2">
            <p>記録を読み込めませんでした：{reuseError || requestedHistory.error?.message || outcomesError?.message}</p>
            <Button type="button" variant="outline" onClick={() => { setReuseError(""); requestedHistory.refetch(); utils.outcomes.list.invalidate(); }}>再読み込み</Button>
            <Button type="button" variant="ghost" onClick={() => { setReuseError(""); navigate("/", { replace: true }); }}>閉じる</Button>
          </div>}
          {reuseContext && <Card className="border-blue-200 bg-blue-50/40">
            <CardHeader className="pb-3"><CardTitle className="text-base">{reuseContext.mode === "repeat" ? "保存された入力を読み込みました" : "次回評価用に引き継ぎました"}</CardTitle>
              <CardDescription>元の記録：{reuseContext.record.caseId ? `症例 ${reuseContext.record.caseId}` : "症例ID未登録"} ／ 履歴 #{reuseContext.record.id}<br />
                {reuseContext.mode === "followup" ? "前回の評価日" : "保存時の評価日"}：{savedDateLabel(reuseContext.record)} ／ {savedPhaseLabel(reuseContext.record)}</CardDescription></CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p>{reuseContext.mode === "repeat" ? "保存時の値・評価日・時間軸を読み込んでいます。現在の文献で新たに照合します。過去の結果は履歴で確認できます。" : "症例ID・入院時などの既往評価・固定情報を引き継いでいます。今回の測定値・変化量・時間軸の日数を入力し、評価日も確認してください。"}</p>
              {reuseWarnings.length > 0 && <ul className="list-disc pl-5 space-y-1 text-xs text-amber-800">{reuseWarnings.map(warning => <li key={warning}>{warning}</li>)}</ul>}
              <details className="rounded-md border bg-background p-3"><summary className="cursor-pointer text-sm font-medium">{reuseContext.mode === "followup" ? "前回の評価値を参照" : "元の保存入力を確認"}（{savedDateLabel(reuseContext.record)}）</summary>
                <div className="mt-3"><SavedInputsTable inputs={reuseContext.record.patientInputs} /></div>
              </details>
            </CardContent>
          </Card>}
          {/* アウトカム選択 */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">アウトカム選択</CardTitle>
              <CardDescription>
                照合するアウトカムを選択してください
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Select
                value={selectedOutcomeId?.toString() ?? ""}
                onValueChange={v => {
                  setSelectedOutcomeId(Number(v));
                  setResult(null);
                }}
                disabled={outcomesLoading || isEvaluating}
              >
                <SelectTrigger className="w-full">
                  <SelectValue
                    placeholder={
                      outcomesLoading ? "読み込み中..." : "アウトカムを選択"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {predictionOutcomes.map(o => (
                    <SelectItem key={o.id} value={o.id.toString()}>
                      {o.name}
                      {o.unit ? ` (${o.unit})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedOutcome && (
                <p className="text-xs text-muted-foreground mt-2">
                  {selectedOutcome.description}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">症例・評価時点</CardTitle>
              <CardDescription>
                同じ症例IDで保存すると、履歴で評価日順に確認できます。
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <Label htmlFor="case-id">匿名症例ID（任意）</Label>
                <Input
                  id="case-id"
                  value={caseId}
                  onChange={e => setCaseId(e.target.value)}
                  placeholder="例: CASE-001"
                  maxLength={64}
                />
              </div>
              <div>
                <Label htmlFor="assessed-on">評価日</Label>
                <Input
                  id="assessed-on"
                  type="date"
                  value={assessedOn}
                  onChange={e => setAssessedOn(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="assessment-phase">評価時点</Label>
                <select
                  id="assessment-phase"
                  className="w-full h-9 rounded-md border px-2 bg-background"
                  value={assessmentPhase}
                  onChange={e =>
                    handleAssessmentPhaseChange(
                      e.target.value as keyof typeof ASSESSMENT_PHASES
                    )
                  }
                >
                  {Object.entries(ASSESSMENT_PHASES).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              {!isDemoMode && (
                <>
                  {!usesKoyamaTimeAxis(availableRules) && (
                    <TimeQueryEditor
                      value={timeContext}
                      onChange={handleTimeContextChange}
                    />
                  )}
                  {hasKoyamaTimeAxis(availableRules) && (
                    <KoyamaTimeSummary inputs={inputs} />
                  )}
                </>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={saveDraft}
                  disabled={isEvaluating}
                >
                  下書きを保存
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={restoreDraft}
                  disabled={isEvaluating}
                >
                  下書きを復元
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                下書きはこのタブ内に保存され、再読み込み後に復元できます。タブを閉じると消去されます。
              </p>
            </CardContent>
          </Card>
          <details className="rounded-lg border bg-card px-3 py-2.5 text-sm">
            <summary className="cursor-pointer rounded-sm font-medium focus-visible:outline-2 focus-visible:outline-ring">
              評価項目の表示設定
            </summary>
            <label className="mt-2 flex items-center gap-2">
              <input
                type="checkbox"
                className="accent-primary"
                checked={showAllFields}
                onChange={e => setShowAllFields(e.target.checked)}
              />
              すべての評価項目を表示
            </label>
          </details>
          <p className="text-xs text-muted-foreground">
            通常は選択したアウトカム{!isDemoMode && "と将来予測／同時点の判別"}に必要な項目を表示します。入院時の項目には当時の値を入力してください。未評価の値は空欄のままにできます。
            {(assessmentPhase === "admission" || assessmentPhase === "week3") && (
              <>
                {" "}
                変化量（ΔBBS・ΔFIM）は「入棟1ヶ月後」「経過評価」「退院時」で入力できます。
              </>
            )}
          </p>
          {/* 患者情報入力 */}
          {visibleSections.map(section => {
            const key = sectionKey(section);
            const unavailableField = section.fields.find(field =>
              !isAssessmentFieldAvailable(field.key, assessmentPhase)
            );
            const requiredPhase = unavailableField && getAssessmentFieldPhase(unavailableField.key);
            return (
              <PatientSectionCard
                key={key}
                section={section}
                inputs={phaseInputs}
                requiredFields={requiredFields}
                open={sectionOpen[key] ?? (section.section === BASIC_PATIENT_SECTION)}
                onOpenChange={open => setSectionOpen(previous => ({ ...previous, [key]: open }))}
              >
                {requiredPhase && (
                  <div id={`patient-phase-help-${requiredPhase}`} className="space-y-2 text-xs text-muted-foreground">
                    <p>
                      {requiredPhase === "month1"
                        ? "入棟時から1ヶ月後までの変化量を使う項目です。"
                        : "入棟3週間後の実測値を使う項目です。"}
                      入力するには評価時点を「{ASSESSMENT_PHASES[requiredPhase]}」に切り替えてください。
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        handleAssessmentPhaseChange(requiredPhase);
                        if (inputJump && section.fields.some(field => inputJump.fields.has(field.key))) {
                          setScrollRequest({ ...inputJump });
                        }
                      }}
                    >
                      {ASSESSMENT_PHASES[requiredPhase]}の評価に切り替える
                    </Button>
                  </div>
                )}
                {section.fields.map(field => (
                  <div
                    key={field.key}
                    id={`patient-field-${field.key}`}
                    tabIndex={-1}
                    aria-labelledby={`patient-label-${field.key}`}
                    className={cn(
                      "space-y-1.5 rounded-sm outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring",
                      inputJump?.fields.has(field.key) && "bg-amber-50 outline-2 outline-dashed outline-amber-700 dark:bg-amber-950 dark:outline-amber-400"
                    )}
                  >
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <Label
                        id={`patient-label-${field.key}`}
                        htmlFor={`patient-${field.key}`}
                        className="w-full shrink-0 text-sm leading-tight sm:w-40"
                      >
                        {field.label}
                      </Label>
                      {field.type === "boolean" ? (
                        <TriStateToggle
                          value={inputs[field.key] as boolean | undefined}
                          onChange={v => handleInputChange(field.key, v)}
                          labels={field.booleanLabels}
                          labelledBy={`patient-label-${field.key}`}
                          describedBy={
                            field.description
                              ? `patient-help-${field.key}`
                              : undefined
                          }
                        />
                      ) : field.type === "select" ? (
                        <Select
                          value={(inputs[field.key] as string) ?? ""}
                          onValueChange={v => handleInputChange(field.key, v)}
                        >
                          <SelectTrigger
                            id={`patient-${field.key}`}
                            aria-describedby={
                              field.description
                                ? `patient-help-${field.key}`
                                : undefined
                            }
                            className="h-8 min-w-24 flex-1 text-sm"
                          >
                            <SelectValue placeholder="選択" />
                          </SelectTrigger>
                          <SelectContent>
                            {field.options?.map(opt => (
                              <SelectItem key={opt} value={opt}>
                                {opt}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : field.type === "text" ? (
                        <Input id={`patient-${field.key}`} className="h-8 text-sm flex-1" value={String(inputs[field.key] ?? "")} onChange={event => handleInputChange(field.key, event.target.value)} />
                      ) : (
                        <div className="flex min-w-24 flex-1 items-center gap-1.5">
                          <PatientNumberInput
                            fieldKey={field.key}
                            disabled={!isAssessmentFieldAvailable(field.key, assessmentPhase)}
                            readOnly={!!getFimTotalCalculation(inputs, field.key)}
                            placeholder={field.placeholder}
                            describedBy={
                              !isAssessmentFieldAvailable(field.key, assessmentPhase)
                                ? `patient-phase-help-${requiredPhase}`
                                : field.description ? `patient-help-${field.key}` : undefined
                            }
                            value={
                              inputs[field.key] as string | number | undefined
                            }
                            onValueChange={value =>
                              handleInputChange(field.key, value)
                            }
                          />
                          {field.unit && (
                            <span className="text-xs text-muted-foreground shrink-0 w-8">
                              {field.unit}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <FimTotalCalculation inputs={inputs} field={field.key} />
                    {field.key === "days_onset_to_admission" && assessmentPhase === "admission" && daySynchronizationEnabled && (
                      <p className="text-xs text-muted-foreground">
                        {admissionDaysLinked ? (
                          <>上部の「評価値を測定した時点」から自動反映します。測定日と入院日が異なる場合は、ここで調整できます。</>
                        ) : (
                          <>この欄の個別入力を使用しています。
                            <button type="button" className="ml-1 underline underline-offset-2" onClick={() => setAdmissionDaysLinked(true)}>
                              測定時点との連動に戻す
                            </button>
                          </>
                        )}
                      </p>
                    )}
                    {field.description && (
                      <p
                        id={`patient-help-${field.key}`}
                        className="text-xs text-muted-foreground leading-relaxed"
                      >
                        {field.description}
                      </p>
                    )}
                    {koyamaSharedInputSource(field.key) && (
                      <p className="text-xs text-muted-foreground">
                        {enteredInputs[field.key] === undefined ? (
                          <>{koyamaSharedInputSource(field.key)}から自動反映します。ここで編集した値を優先します。</>
                        ) : (
                          <>
                            この欄の個別入力を使用しています。
                            <button
                              type="button"
                              className="ml-1 underline underline-offset-2"
                              onClick={() => setInputs(previous => {
                                const next = { ...previous };
                                delete next[field.key];
                                return next;
                              })}
                            >
                              上の入力との連動に戻す
                            </button>
                          </>
                        )}
                      </p>
                    )}
                  </div>
                ))}
              </PatientSectionCard>
            );
          })}

          {/* アクションボタン */}
          <div className="flex flex-wrap gap-3">
            <Button
              className="flex-1"
              onClick={() => handlePredict(true)}
              disabled={
                isEvaluating ||
                !selectedOutcomeId ||
                (!!savedPredictionId && !resultIsStale && !!result)
              }
            >
              {predictMutation.isPending ? (
                <>
                  <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                  照合中...
                </>
              ) : (
                <>
                  <BookOpen className="h-4 w-4 mr-2" />
                  照合して履歴に保存
                </>
              )}
            </Button>
            <Button
              variant="outline"
              onClick={() => handlePredict(false)}
              disabled={isEvaluating || !selectedOutcomeId}
            >
              {previewMutation.isPending ? "照合中..." : "保存せず照合"}
            </Button>
            <Button
              variant="outline"
              onClick={handleReset}
              disabled={isEvaluating}
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              リセット
            </Button>
          </div>
        </div>

        {/* ---- 右カラム: 文献照合結果 ---- */}
        <div className="min-w-0 space-y-4">
          {!result ? (
            <Card className="h-64 flex items-center justify-center border-dashed">
              <div className="text-center text-muted-foreground">
                <Activity className="h-10 w-10 mx-auto mb-3 opacity-30" />
                <p className="text-sm">
                  患者情報を入力して文献と照合してください
                </p>
              </div>
            </Card>
          ) : (
            <>
              <p className="text-xs text-muted-foreground">
                {savedPredictionId
                  ? `履歴 #${savedPredictionId} に保存済み`
                  : "プレビュー：この結果は履歴に保存されていません"}
              </p>
              {resultIsStale && (
                <div
                  role="status"
                  className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100"
                >
                  入力が変更されています。以下は変更前の結果です。再度、文献照合を実行してください。
                </div>
              )}
              <LiteratureResults
                results={result.results}
                outcomeName={selectedOutcome?.name}
                renderMissingInputAction={renderMissingInputAction}
              >
                {/* 追加評価の提案 */}
                {result.suggestions.filter(s => s.reason === "missing_input")
                  .length > 0 && (
                  <Card className="border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base flex items-center gap-2 text-amber-800 dark:text-amber-100">
                        <Lightbulb className="h-4 w-4" />
                        追加評価の提案
                      </CardTitle>
                      <CardDescription className="text-amber-800 dark:text-amber-200">
                        以下の評価を追加すると、照合・原文参照に使える文献が増えます
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {result.suggestions
                        .filter(s => s.reason === "missing_input")
                        .map(s => (
                          <div
                            key={s.ruleId}
                            className="flex items-start gap-2 text-sm"
                          >
                            <AlertCircle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                            <div className="min-w-0">
                              <span className="font-medium text-amber-900 dark:text-amber-100">
                                {s.ruleName}
                              </span>
                              <span className="text-amber-900 dark:text-amber-100">：</span>
                              <span className="text-amber-900 dark:text-amber-100">
                                {s.missingFields
                                  .map(field => savedFieldName(missingInputKey(field)))
                                  .join("、")}
                                の入力が必要です
                              </span>
                              {s.missingFields.some(
                                field =>
                                  !isAssessmentFieldAvailable(
                                    missingInputKey(field),
                                    assessmentPhase
                                  )
                              ) && (
                                <p className="text-xs text-amber-800 dark:text-amber-200">
                                  変化量は「入棟1ヶ月後」「経過評価」「退院時」で入力できます。
                                </p>
                              )}
                              <div>{renderMissingInputAction(s.missingFields)}</div>
                            </div>
                          </div>
                        ))}
                    </CardContent>
                  </Card>
                )}
              </LiteratureResults>
            </>
          )}
          {!result && (
            <PatientModelPicker onLoad={handleLoadPatientModel} disabled={isEvaluating} />
          )}
        </div>
      </div>
    </div>
  );
}
