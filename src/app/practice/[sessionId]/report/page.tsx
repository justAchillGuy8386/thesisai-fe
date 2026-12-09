"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Clock,
  FileText,
  Lightbulb,
  Loader2,
  ShieldCheck,
  Trash2,
  ChevronDown,
  ChevronUp,
  Activity,
  Sparkles,
  Mic,
  RefreshCw,
  MessageSquare,
  Save,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import {
  practiceService,
  SessionReportResponse,
  ReportQuestionItem,
} from "@/services/practiceService";
import { lecturerService } from "@/services/lecturerService";
import { AuthenticatedAudioPlayer } from "@/components/practice/AuthenticatedAudioPlayer";
import ScrollReveal from "@/components/ScrollReveal";
import {
  getCachedData,
  markBackRestoreTarget,
  readSessionState,
  setCachedData,
  writeSessionState,
} from "@/lib/pageStateCache";
import { formatVnDateTime } from "@/lib/dateUtils";

function formatShortDateTime(dateStr: string | null | undefined): string {
  return formatVnDateTime(dateStr);
}

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  if (mins === 0) return `${secs} giây`;
  return `${mins} phút ${secs.toString().padStart(2, "0")}s`;
}

function getScoreBadgeClass(score: number | null | undefined): string {
  if (score === null || score === undefined) {
    return "bg-[#FAF8F5] text-[#706B63] border-[#EAE4D9]";
  }
  if (score >= 8.0) return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (score >= 6.5) return "bg-amber-50 text-amber-800 border-amber-200";
  return "bg-rose-50 text-rose-700 border-rose-200";
}

function getReadinessStyle(level: string): string {
  if (level === "ready") return "bg-emerald-100 text-emerald-800 border-emerald-200";
  if (level === "needs_practice") return "bg-amber-100 text-amber-800 border-amber-200";
  if (level === "not_ready") return "bg-rose-100 text-rose-800 border-rose-200";
  return "bg-[#EFE9DF] text-[#5C564E] border-[#DDD5C9]";
}

function getDifficultyBadge(difficulty: string) {
  const d = (difficulty || "").toLowerCase();
  if (d.includes("easy") || d.includes("dễ")) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
        Dễ
      </span>
    );
  }
  if (d.includes("hard") || d.includes("khó")) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
        Khó
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">
      Trung bình
    </span>
  );
}

interface QuestionReportCardProps {
  sessionId: number;
  item: ReportQuestionItem;
  readOnly?: boolean;
  onAudioPurged: () => void;
}

function QuestionReportCard({
  sessionId,
  item,
  readOnly = false,
  onAudioPurged,
}: QuestionReportCardProps) {
  const [showCitations, setShowCitations] = useState(false);
  const [showRubricAndModel, setShowRubricAndModel] = useState(false);
  const [isPurging, setIsPurging] = useState(false);

  const isDone = item.processing_status === "completed";
  const isFailed = item.processing_status === "failed";
  const isUnanswered = item.processing_status === "unanswered";
  const isPending =
    item.processing_status === "queued" ||
    item.processing_status === "transcribing" ||
    item.processing_status === "evaluating";

  const wpm = item.speech_metrics?.speaking_rate_wpm
    ? Math.round(item.speech_metrics.speaking_rate_wpm)
    : null;

  const handlePurgeOne = async () => {
    if (
      !confirm(
        `Bạn muốn xóa vĩnh viễn bản ghi âm của Câu #${item.order_index}? Transcript và điểm số đánh giá vẫn được giữ nguyên.`
      )
    ) {
      return;
    }
    setIsPurging(true);
    try {
      await practiceService.purgeAnswerAudio(sessionId, item.question_id);
      toast.success(`Đã tiêu hủy file âm thanh Câu #${item.order_index}.`);
      onAudioPurged();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Không thể tiêu hủy tệp âm thanh."
      );
    } finally {
      setIsPurging(false);
    }
  };

  return (
    <article
      id={`report-q-${item.order_index}`}
      className={`scroll-mt-24 bg-white rounded-3xl border p-5 sm:p-7 shadow-xs space-y-5 card-hover-lift ${
        isFailed ? "border-rose-200" : "border-[#EAE4D9]"
      }`}
    >
      {/* Question Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-[#D97757] uppercase tracking-wider">
              Câu {item.order_index}
            </span>
            {getDifficultyBadge(item.difficulty)}
          </div>
          <h3 className="font-serif text-lg sm:text-xl text-[#1F1E1D] font-normal leading-snug">
            {item.question_text}
          </h3>
        </div>

        {/* Score or Honest Status Pill */}
        <div className="shrink-0">
          {isDone && item.overall_score !== null && item.overall_score !== undefined ? (
            <div
              className={`px-3.5 py-2 rounded-2xl border text-center min-w-[74px] ${getScoreBadgeClass(
                item.overall_score
              )}`}
            >
              <span className="block text-xl font-bold font-serif leading-none">
                {item.overall_score.toFixed(1)}
              </span>
              <span className="text-[10px] font-semibold uppercase opacity-80">
                / 10
              </span>
            </div>
          ) : isFailed ? (
            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-medium">
              <AlertCircle className="w-3.5 h-3.5" />
              Lỗi xử lý
            </span>
          ) : isPending ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-medium">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Đang xử lý
            </span>
          ) : (
            <span className="inline-flex items-center px-3 py-1.5 rounded-xl bg-[#FAF8F5] text-[#706B63] border border-[#EAE4D9] text-xs font-medium">
              Chưa trả lời
            </span>
          )}
        </div>
      </div>

      {/* State A: Failed */}
      {isFailed && (
        <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs sm:text-sm text-rose-900">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Câu trả lời gặp sự cố trong quá trình xử lý ngầm</p>
              <p className="text-xs text-rose-800/90 mt-0.5">
                {item.error_message || "Lỗi gỡ băng âm thanh hoặc chấm điểm từ hệ thống."}
              </p>
            </div>
          </div>
          {!readOnly && (
            <Link
              href={`/practice/${sessionId}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-rose-300 hover:bg-rose-50 text-rose-700 text-xs font-medium shrink-0 self-start sm:self-auto"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Mở phòng luyện tập</span>
            </Link>
          )}
        </div>
      )}

      {/* State B: Unanswered */}
      {isUnanswered && (
        <p className="text-xs text-[#706B63] italic bg-[#FAF8F5] px-4 py-3 rounded-xl border border-[#EAE4D9]">
          Sinh viên chưa ghi âm trả lời cho câu hỏi này.
        </p>
      )}

      {/* State C: Pending */}
      {isPending && (
        <div className="flex items-center gap-2 text-xs text-amber-900 bg-amber-50/70 px-4 py-3 rounded-xl border border-amber-200">
          <Loader2 className="w-4 h-4 animate-spin text-amber-600 shrink-0" />
          <span>Câu trả lời này vẫn đang xử lý ngầm, báo cáo sẽ tự động cập nhật khi hoàn tất.</span>
        </div>
      )}

      {/* State D: Completed Evaluation */}
      {isDone && (
        <>
          {/* Audio Playback + Transcript */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[#FAF8F5] border border-[#EAE4D9] space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-3 flex-wrap text-xs text-[#5C564E]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#1F1E1D]">
                  <FileText className="w-3.5 h-3.5 text-[#D97757]" />
                  Lời phát biểu (Transcript)
                </span>
                {item.duration_seconds ? (
                  <span className="inline-flex items-center gap-1 text-[#706B63]">
                    <Clock className="w-3 h-3" />
                    {formatDuration(item.duration_seconds)}
                  </span>
                ) : null}
                {wpm ? (
                  <span className="inline-flex items-center gap-1 text-[#706B63]">
                    <Activity className="w-3 h-3 text-[#D97757]" />
                    {wpm} từ/phút
                  </span>
                ) : null}
                {item.content_score !== null && item.content_score !== undefined && (
                  <span className="text-[#706B63]">
                    Nội dung: <strong className="text-[#1F1E1D]">{item.content_score.toFixed(1)}</strong>
                    {item.delivery_score !== null && item.delivery_score !== undefined
                      ? ` • Phong thái: ${item.delivery_score.toFixed(1)}`
                      : ""}
                  </span>
                )}
              </div>

              {item.audio_status === "active" && item.audio_url ? (
                !readOnly ? (
                  <button
                    type="button"
                    onClick={handlePurgeOne}
                    disabled={isPurging}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isPurging ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Trash2 className="w-3 h-3" />
                    )}
                    <span>Tiêu hủy ghi âm</span>
                  </button>
                ) : null
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] text-[#706B63] bg-white px-2.5 py-0.5 rounded-full border border-[#DDD5C9]">
                  <ShieldCheck className="w-3 h-3 text-emerald-600" />
                  Âm thanh đã tiêu hủy an toàn
                </span>
              )}
            </div>

            {item.audio_status === "active" && item.audio_url && (
              <AuthenticatedAudioPlayer audioUrl={item.audio_url} />
            )}

            <p className="text-xs sm:text-sm text-[#443E37] leading-relaxed italic bg-white p-3.5 rounded-xl border border-[#EAE4D9]">
              &ldquo;{item.transcript || "Không có nội dung văn bản."}&rdquo;
            </p>
          </div>

          {/* Feedback: Strengths vs Gaps & Suggestions */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200">
              <div className="flex items-center gap-1.5 mb-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <h4 className="text-xs font-bold text-emerald-900 uppercase tracking-wide">
                  Điểm mạnh
                </h4>
              </div>
              {item.feedback?.strengths && item.feedback.strengths.length > 0 ? (
                <ul className="space-y-1.5 text-xs sm:text-sm text-emerald-950">
                  {item.feedback.strengths.map((s, i) => (
                    <li key={i} className="flex items-start gap-2 leading-relaxed">
                      <span className="text-emerald-500 font-bold">•</span>
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-emerald-800/80 italic">Chưa ghi nhận điểm mạnh nổi bật.</p>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-amber-50/50 border border-amber-200">
              <div className="flex items-center gap-1.5 mb-2">
                <Lightbulb className="w-4 h-4 text-amber-600" />
                <h4 className="text-xs font-bold text-amber-900 uppercase tracking-wide">
                  Thiếu sót &amp; Gợi ý cải thiện
                </h4>
              </div>
              <div className="space-y-1.5 text-xs sm:text-sm text-amber-950">
                {item.feedback?.weaknesses?.map((w, i) => (
                  <div key={`w-${i}`} className="flex items-start gap-2 leading-relaxed">
                    <span className="text-amber-500 font-bold">•</span>
                    <span>{w}</span>
                  </div>
                ))}
                {item.feedback?.suggestions?.map((sug, i) => (
                  <div
                    key={`s-${i}`}
                    className="flex items-start gap-2 leading-relaxed font-medium text-amber-900"
                  >
                    <span className="text-amber-600 font-bold">↳</span>
                    <span>{sug}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Rubric & Model Answer Accordion */}
          <div className="rounded-2xl border border-[#E0D9CE] overflow-hidden bg-[#FAF8F5]">
            <button
              type="button"
              onClick={() => setShowRubricAndModel(!showRubricAndModel)}
              className="w-full px-4 py-3 flex items-center justify-between text-left text-xs font-semibold text-[#1F1E1D] hover:bg-[#F2ECE1] transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-[#D97757]" />
                Xem điểm thành phần Rubric &amp; Câu trả lời mẫu gợi ý
              </span>
              {showRubricAndModel ? (
                <ChevronUp className="w-4 h-4 text-[#706B63]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#706B63]" />
              )}
            </button>

            {showRubricAndModel && (
              <div className="p-4 border-t border-[#E0D9CE] bg-white space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-xl bg-[#FAF8F5] border border-[#EAE4D9]">
                    <span className="text-[11px] text-[#706B63] block">Chính xác (40%)</span>
                    <span className="font-bold text-[#1F1E1D]">
                      {item.criterion_scores?.technical_accuracy?.toFixed(1) ?? "--"}/10
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#FAF8F5] border border-[#EAE4D9]">
                    <span className="text-[11px] text-[#706B63] block">Đầy đủ (35%)</span>
                    <span className="font-bold text-[#1F1E1D]">
                      {item.criterion_scores?.completeness?.toFixed(1) ?? "--"}/10
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#FAF8F5] border border-[#EAE4D9]">
                    <span className="text-[11px] text-[#706B63] block">Lập luận (25%)</span>
                    <span className="font-bold text-[#1F1E1D]">
                      {item.criterion_scores?.reasoning_defense?.toFixed(1) ?? "--"}/10
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#FAF8F5] border border-[#EAE4D9]">
                    <span className="text-[11px] text-[#706B63] block">Tốc độ nói</span>
                    <span className="font-bold text-[#1F1E1D]">
                      {item.criterion_scores?.speech_pace?.toFixed(1) ?? "--"}/10
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#FAF8F5] border border-[#EAE4D9]">
                    <span className="text-[11px] text-[#706B63] block">Trôi chảy</span>
                    <span className="font-bold text-[#1F1E1D]">
                      {item.criterion_scores?.fluency?.toFixed(1) ?? "--"}/10
                    </span>
                  </div>
                </div>

                {item.feedback?.model_answer && (
                  <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#EAE4D9] text-xs sm:text-sm text-[#3E3832] leading-relaxed whitespace-pre-line">
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-[#D97757] mb-1">
                      Gợi ý câu trả lời chuẩn mực
                    </span>
                    {item.feedback.model_answer}
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* Grounded Thesis Document Citations (always available for studying) */}
      {item.cited_sources && item.cited_sources.length > 0 && (
        <div className="rounded-2xl border border-[#EAE4D9] overflow-hidden bg-[#FAF8F5]">
          <button
            type="button"
            onClick={() => setShowCitations(!showCitations)}
            className="w-full px-4 py-3 flex items-center justify-between text-left text-xs font-medium text-[#5C564E] hover:bg-[#F2ECE1] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 flex-wrap">
              <BookOpen className="w-3.5 h-3.5 text-[#D97757] shrink-0" />
              <span className="font-semibold text-[#1F1E1D]">
                Căn cứ tài liệu để ôn tập ({item.cited_sources.length} đoạn trích)
              </span>
              <span className="text-[11px] text-[#706B63]">
                {Array.from(
                  new Set(
                    item.cited_sources.map((s) =>
                      s.page_number ? `Trang/Slide ${s.page_number}` : `Đoạn #${s.chunk_id}`
                    )
                  )
                ).join(" • ")}
              </span>
            </span>
            {showCitations ? (
              <ChevronUp className="w-4 h-4 text-[#706B63] shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#706B63] shrink-0" />
            )}
          </button>

          {showCitations && (
            <div className="p-4 border-t border-[#EAE4D9] bg-white space-y-2.5">
              {item.cited_sources.map((src) => (
                <div
                  key={src.chunk_id}
                  className="p-3 rounded-xl bg-[#FAF8F5] border border-[#EAE4D9] text-xs space-y-1"
                >
                  <div className="flex items-center gap-2 flex-wrap text-[#1F1E1D] font-semibold">
                    <span>{src.document_filename || "Tài liệu đồ án"}</span>
                    {src.page_number ? (
                      <span className="px-2 py-0.5 rounded-md bg-white border border-[#DDD5C9] text-[11px] text-[#D97757]">
                        Trang / Slide {src.page_number}
                      </span>
                    ) : null}
                    {src.section_title && (
                      <span className="text-[#706B63] font-normal">• {src.section_title}</span>
                    )}
                  </div>
                  <p className="text-[#443E37] leading-relaxed">{src.excerpt}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

function SessionReportContent() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const sessionId = Number(params?.sessionId);
  const isLecturer = user?.role === "lecturer";
  const cacheKey =
    sessionId && !isNaN(sessionId) ? `session_report:${sessionId}` : "";
  const filterKey =
    sessionId && !isNaN(sessionId) ? `report_filter:${sessionId}` : "";
  const initialCachedReport = cacheKey
    ? getCachedData<SessionReportResponse>(cacheKey)
    : null;

  const [report, setReport] = useState<SessionReportResponse | null>(
    () => initialCachedReport
  );
  const [loadedSessionId, setLoadedSessionId] = useState<number | null>(() =>
    initialCachedReport && sessionId && !isNaN(sessionId) ? sessionId : null
  );
  const [isPurgingAll, setIsPurgingAll] = useState(false);
  const [filterMode, setFilterMode] = useState<"all" | "completed" | "attention">(
    () =>
      filterKey
        ? readSessionState<"all" | "completed" | "attention">(filterKey, "all")
        : "all"
  );
  const [noteDraft, setNoteDraft] = useState(
    () => initialCachedReport?.lecturer_note ?? ""
  );
  const [isSavingNote, setIsSavingNote] = useState(false);

  useEffect(() => {
    if (filterKey) {
      writeSessionState(filterKey, filterMode);
    }
  }, [filterKey, filterMode]);

  const isLoading = Boolean(sessionId && !isNaN(sessionId)) && loadedSessionId !== sessionId;

  const fetchReport = useCallback(
    async (silent = false) => {
      if (!sessionId || isNaN(sessionId)) return;
      try {
        const data = await practiceService.getSessionReport(sessionId);
        setReport(data);
        setCachedData(`session_report:${sessionId}`, data);
        if (!silent) {
          setNoteDraft(data.lecturer_note ?? "");
        }
      } catch (err: unknown) {
        if (!silent) {
          const message =
            err instanceof Error
              ? err.message
              : "Không thể tải báo cáo phiên luyện tập.";
          toast.error(message);
          router.push("/dashboard");
        }
      } finally {
        if (!silent) setLoadedSessionId(sessionId);
      }
    },
    [sessionId, router]
  );

  useEffect(() => {
    if (!sessionId || isNaN(sessionId)) return;
    let cancelled = false;

    const loadInitial = async () => {
      try {
        const data = await practiceService.getSessionReport(sessionId);
        if (cancelled) return;
        setReport(data);
        setCachedData(`session_report:${sessionId}`, data);
        setNoteDraft(data.lecturer_note ?? "");
      } catch (err: unknown) {
        if (cancelled) return;
        const message =
          err instanceof Error
            ? err.message
            : "Không thể tải báo cáo phiên luyện tập.";
        toast.error(message);
        router.push("/dashboard");
      } finally {
        if (!cancelled) setLoadedSessionId(sessionId);
      }
    };

    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, [sessionId, router]);

  const pendingCount = report?.pending_count ?? 0;

  // Auto-refresh quietly while any background job in the session is still running
  useEffect(() => {
    if (pendingCount === 0) return;
    const timer = setInterval(() => {
      void fetchReport(true);
    }, 4000);
    return () => clearInterval(timer);
  }, [pendingCount, fetchReport]);

  const handlePurgeAllAudio = async () => {
    if (!report || report.active_audio_count === 0) return;
    if (
      !confirm(
        `Bạn có chắc chắn muốn tiêu hủy vĩnh viễn toàn bộ ${report.active_audio_count} tệp ghi âm trong phiên này? Bản gỡ băng (transcript) và toàn bộ điểm số vẫn được bảo lưu 100%.`
      )
    ) {
      return;
    }

    setIsPurgingAll(true);
    try {
      const res = await practiceService.purgeSessionAllAudio(report.session_id);
      toast.success(res.message);
      await fetchReport(true);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Không thể tiêu hủy tệp âm thanh."
      );
    } finally {
      setIsPurgingAll(false);
    }
  };

  const handleSaveLecturerNote = async (clearNote = false) => {
    if (!report) return;
    const payloadNote = clearNote ? null : noteDraft;
    setIsSavingNote(true);
    try {
      const res = await lecturerService.saveSessionNote(
        report.session_id,
        payloadNote
      );
      setReport((prev) =>
        prev
          ? {
              ...prev,
              lecturer_note: res.lecturer_note ?? null,
              lecturer_note_updated_at: res.lecturer_note_updated_at ?? null,
            }
          : prev
      );
      setNoteDraft(res.lecturer_note ?? "");
      toast.success(res.message);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Không thể lưu ghi chú giảng viên."
      );
    } finally {
      setIsSavingNote(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex flex-col items-center justify-center gap-3 text-[#706B63]">
        <Loader2 className="w-8 h-8 animate-spin text-[#D97757]" />
        <p className="text-sm font-medium">Đang tổng hợp báo cáo kết quả phiên...</p>
      </div>
    );
  }

  if (!report) {
    return null;
  }

  const attentionCount = report.failed_count + report.pending_count + report.unanswered_count;
  const visibleQuestions = report.questions.filter((q) => {
    if (filterMode === "completed") return q.processing_status === "completed";
    if (filterMode === "attention") return q.processing_status !== "completed";
    return true;
  });

  const handleJumpToQuestion = (orderIndex: number) => {
    const scrollToEl = () => {
      const el = document.getElementById(`report-q-${orderIndex}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    };

    const isHiddenByFilter = !visibleQuestions.some((q) => q.order_index === orderIndex);
    if (isHiddenByFilter) {
      setFilterMode("all");
      setTimeout(scrollToEl, 60);
    } else {
      scrollToEl();
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1F1E1D] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-[#EAE4D9] px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href={isLecturer ? `/lecturer/projects/${report.project_id}` : "/dashboard"}
            scroll={false}
            onClick={() =>
              markBackRestoreTarget(
                isLecturer ? `/lecturer/projects/${report.project_id}` : "/dashboard"
              )
            }
            className="w-9 h-9 rounded-xl border border-[#DDD5C9] bg-white hover:bg-[#FAF7F2] flex items-center justify-center text-[#5C564E] transition-colors shrink-0"
            title={isLecturer ? "Quay lại hồ sơ sinh viên" : "Quay lại Bảng điều khiển"}
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-serif text-lg sm:text-xl text-[#1F1E1D] font-medium leading-none">
                Báo cáo Phiên #{report.session_number}
              </h1>
              <span
                className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                  report.status === "partial_failed"
                    ? "bg-rose-100 text-rose-800"
                    : report.status === "completed"
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {report.status === "partial_failed"
                  ? "Hoàn tất một phần"
                  : report.status === "completed"
                  ? "Đã hoàn thành"
                  : "Đang thực hiện"}
              </span>
            </div>
            <p className="text-xs text-[#706B63] mt-1 truncate">
              {isLecturer && report.student_name
                ? `Sinh viên: ${report.student_name} • ${report.project_title}`
                : report.project_title}
            </p>
          </div>
        </div>

        {isLecturer ? (
          <Link
            href={`/lecturer/projects/${report.project_id}`}
            scroll={false}
            onClick={() =>
              markBackRestoreTarget(`/lecturer/projects/${report.project_id}`)
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#DDD5C9] bg-white hover:bg-[#FAF7F2] text-xs font-medium text-[#1F1E1D] transition-colors shrink-0"
          >
            <User className="w-3.5 h-3.5 text-[#D97757]" />
            <span>Về hồ sơ sinh viên</span>
          </Link>
        ) : (
          <Link
            href={`/practice/${report.session_id}`}
            scroll={false}
            onClick={() =>
              markBackRestoreTarget(`/practice/${report.session_id}`)
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#DDD5C9] bg-white hover:bg-[#FAF7F2] text-xs font-medium text-[#1F1E1D] transition-colors shrink-0"
          >
            <Mic className="w-3.5 h-3.5 text-[#D97757]" />
            <span>Về phòng luyện tập</span>
          </Link>
        )}
      </header>

      {/* 2-Column Split Workspace: Left (8/12) = Per-question details | Right (4/12 sticky) = Overall Session Summary */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (8 cols on desktop, 2nd on mobile): Question-by-Question Review */}
        <section className="lg:col-span-8 order-2 lg:order-1 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-serif text-xl text-[#1F1E1D] font-normal">
              Chi tiết điểm từng câu &amp; Bản ghi âm
            </h2>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFilterMode("all")}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                  filterMode === "all"
                    ? "bg-[#1F1E1D] text-white"
                    : "bg-white border border-[#EAE4D9] text-[#5C564E] hover:bg-[#FAF7F2]"
                }`}
              >
                Tất cả ({report.total_questions})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode("completed")}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                  filterMode === "completed"
                    ? "bg-[#1F1E1D] text-white"
                    : "bg-white border border-[#EAE4D9] text-[#5C564E] hover:bg-[#FAF7F2]"
                }`}
              >
                Đã chấm ({report.completed_count})
              </button>
              {attentionCount > 0 && (
                <button
                  type="button"
                  onClick={() => setFilterMode("attention")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                    filterMode === "attention"
                      ? "bg-[#1F1E1D] text-white"
                      : "bg-white border border-[#EAE4D9] text-[#5C564E] hover:bg-[#FAF7F2]"
                  }`}
                >
                  Chưa xong ({attentionCount})
                </button>
              )}
            </div>
          </div>

          <div className="space-y-4">
            {visibleQuestions.map((q, idx) => (
              <ScrollReveal
                key={q.question_id}
                delay={Math.min(idx % 4, 3) * 45}
              >
                <QuestionReportCard
                  sessionId={report.session_id}
                  item={q}
                  readOnly={isLecturer}
                  onAudioPurged={() => fetchReport(true)}
                />
              </ScrollReveal>
            ))}
          </div>
        </section>

        {/* RIGHT COLUMN (4 cols sticky on desktop, 1st on mobile): Session Overall Summary */}
        <aside className="lg:col-span-4 order-1 lg:order-2 lg:sticky lg:top-24 bg-white rounded-3xl border border-[#EAE4D9] p-5 sm:p-6 shadow-xs space-y-5">
          {/* Overall Score & Readiness Header */}
          <div className="flex items-start gap-4">
            <div
              className={`w-20 h-20 rounded-2xl border-2 flex flex-col items-center justify-center shrink-0 ${getScoreBadgeClass(
                report.avg_overall_score
              )}`}
            >
              <span className="text-2xl sm:text-3xl font-bold font-serif leading-none">
                {report.avg_overall_score !== null && report.avg_overall_score !== undefined
                  ? report.avg_overall_score.toFixed(1)
                  : "--"}
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider mt-1 opacity-80">
                Thang 10
              </span>
            </div>

            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <Award className="w-4 h-4 text-[#D97757] shrink-0" />
                <span
                  className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${getReadinessStyle(
                    report.readiness_level
                  )}`}
                >
                  {report.readiness_label}
                </span>
              </div>
              {report.avg_content_score !== null && report.avg_content_score !== undefined && (
                <div className="text-xs text-[#706B63] space-y-0.5">
                  <p>
                    Nội dung (80%):{" "}
                    <strong className="text-[#1F1E1D]">{report.avg_content_score.toFixed(1)}</strong>
                  </p>
                  <p>
                    Phong thái (20%):{" "}
                    <strong className="text-[#1F1E1D]">
                      {report.avg_delivery_score !== null && report.avg_delivery_score !== undefined
                        ? report.avg_delivery_score.toFixed(1)
                        : "--"}
                    </strong>
                  </p>
                </div>
              )}
            </div>
          </div>

          <p className="text-xs sm:text-sm text-[#443E37] leading-relaxed">
            {report.readiness_summary}
          </p>

          {/* 2x2 Compact Metrics */}
          <div className="grid grid-cols-2 gap-2.5 pt-4 border-t border-[#F0EBE1]">
            <div className="p-3 rounded-2xl bg-[#FAF8F5] border border-[#EAE4D9]">
              <span className="text-[11px] text-[#706B63] block">Hoàn thành</span>
              <span className="text-sm font-bold font-serif text-[#1F1E1D]">
                {report.completed_count}/{report.total_questions} ({report.completion_rate_pct}%)
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-[#FAF8F5] border border-[#EAE4D9]">
              <span className="text-[11px] text-[#706B63] block">Tổng thời lượng</span>
              <span className="text-sm font-bold font-serif text-[#1F1E1D]">
                {formatDuration(report.total_duration_seconds)}
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-[#FAF8F5] border border-[#EAE4D9]">
              <span className="text-[11px] text-[#706B63] block">Ghi âm đang lưu</span>
              <span className="text-sm font-bold font-serif text-[#1F1E1D]">
                {report.active_audio_count > 0
                  ? `${report.active_audio_count} tệp`
                  : "Đã tiêu hủy hết"}
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-[#FAF8F5] border border-[#EAE4D9]">
              <span className="text-[11px] text-[#706B63] block">Lỗi / Trống</span>
              <span className="text-sm font-bold font-serif text-[#1F1E1D]">
                {report.failed_count} lỗi • {report.unanswered_count} trống
              </span>
            </div>
          </div>

          {/* Truthful Exception Alerts */}
          {report.has_failed_questions && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start gap-2 leading-relaxed">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>
                <strong>Hoàn tất một phần:</strong> Lỗi tại{" "}
                <strong>
                  {report.failed_question_orders.map((n) => `Câu #${n}`).join(", ")}
                </strong>
                . Điểm tổng chỉ tính trên các câu hợp lệ.
              </span>
            </div>
          )}

          {report.pending_count > 0 && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
              <div className="flex items-start gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Còn <strong>{report.pending_count} câu</strong> đang xử lý ngầm (
                  {report.pending_question_orders.map((n) => `#${n}`).join(", ")}).
                </span>
              </div>
              <button
                type="button"
                onClick={() => fetchReport(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white border border-amber-300 text-amber-900 text-[11px] font-medium hover:bg-amber-100/50 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Làm mới ngay</span>
              </button>
            </div>
          )}

          {/* Quick-Compare Per-Question Score Matrix */}
          <div className="pt-4 border-t border-[#F0EBE1] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#D97757] uppercase tracking-wider">
                Đối chiếu điểm từng câu
              </span>
              <span className="text-[11px] text-[#706B63]">Bấm để xem nhanh</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {report.questions.map((q) => {
                const isDone =
                  q.processing_status === "completed" &&
                  q.overall_score !== null &&
                  q.overall_score !== undefined;
                const isFailed = q.processing_status === "failed";
                const isPending =
                  q.processing_status === "queued" ||
                  q.processing_status === "transcribing" ||
                  q.processing_status === "evaluating";

                return (
                  <button
                    key={q.question_id}
                    type="button"
                    onClick={() => handleJumpToQuestion(q.order_index)}
                    title={`Nhảy tới Câu ${q.order_index}`}
                    className={`py-2 px-1 rounded-xl border text-center transition-all cursor-pointer hover:scale-[1.03] ${
                      isDone
                        ? getScoreBadgeClass(q.overall_score)
                        : isFailed
                        ? "bg-rose-50 border-rose-200 text-rose-700"
                        : isPending
                        ? "bg-amber-50 border-amber-200 text-amber-800"
                        : "bg-[#FAF8F5] border-[#EAE4D9] text-[#706B63] hover:bg-[#F2ECE1]"
                    }`}
                  >
                    <span className="block text-[10px] font-semibold opacity-75 leading-none">
                      Câu {q.order_index}
                    </span>
                    <span className="block text-xs font-bold font-serif mt-1 leading-none">
                      {isDone
                        ? q.overall_score!.toFixed(1)
                        : isFailed
                        ? "Lỗi"
                        : isPending
                        ? "..."
                        : "—"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Lecturer Quick Feedback Note (Editable for Lecturer, Read-only for Student when present) */}
          {isLecturer ? (
            <div className="pt-4 border-t border-[#F0EBE1] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#D97757] uppercase tracking-wider">
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Ghi chú của Giảng viên</span>
                </span>
                {report.lecturer_note_updated_at && (
                  <span className="text-[10px] text-[#706B63]">
                    {formatShortDateTime(report.lecturer_note_updated_at)}
                  </span>
                )}
              </div>

              <textarea
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                rows={3}
                maxLength={2000}
                placeholder="Nhập nhận xét ngắn hoặc dặn dò cho sinh viên về phiên luyện tập này..."
                className="w-full rounded-2xl border border-[#DDD5C9] bg-[#FAF8F5] focus:bg-white focus:border-[#D97757] focus:outline-none p-3 text-xs sm:text-sm text-[#1F1E1D] leading-relaxed resize-y"
              />

              <div className="flex items-center justify-between gap-2">
                {report.lecturer_note ? (
                  <button
                    type="button"
                    disabled={isSavingNote}
                    onClick={() => handleSaveLecturerNote(true)}
                    className="text-xs text-[#706B63] hover:text-rose-700 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Xóa ghi chú
                  </button>
                ) : (
                  <span />
                )}

                <button
                  type="button"
                  disabled={
                    isSavingNote ||
                    noteDraft.trim() === (report.lecturer_note ?? "").trim()
                  }
                  onClick={() => handleSaveLecturerNote(false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D97757] hover:bg-[#C86B4D] text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSavingNote ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>Lưu ghi chú</span>
                </button>
              </div>
            </div>
          ) : report.lecturer_note ? (
            <div className="pt-4 border-t border-[#F0EBE1]">
              <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#D97757]/30 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#D97757] uppercase tracking-wider">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Nhận xét của Giảng viên</span>
                  </span>
                  {report.lecturer_note_updated_at && (
                    <span className="text-[10px] text-[#706B63]">
                      {formatShortDateTime(report.lecturer_note_updated_at)}
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-[#3E3832] leading-relaxed whitespace-pre-line">
                  {report.lecturer_note}
                </p>
              </div>
            </div>
          ) : null}

          {/* Privacy Action & Disclaimer */}
          <div className="pt-4 border-t border-[#F0EBE1] space-y-3">
            {!isLecturer && report.active_audio_count > 0 ? (
              <button
                type="button"
                onClick={handlePurgeAllAudio}
                disabled={isPurgingAll}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                {isPurgingAll ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>Tiêu hủy toàn bộ ghi âm ({report.active_audio_count})</span>
              </button>
            ) : report.active_audio_count === 0 && report.answered_count > 0 ? (
              <div className="flex items-center justify-center gap-1.5 text-xs text-emerald-700 bg-emerald-50 px-3 py-2 rounded-xl border border-emerald-200">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Toàn bộ file ghi âm đã tiêu hủy an toàn</span>
              </div>
            ) : null}

            <p className="text-[11px] text-[#706B63] leading-relaxed">
              {report.disclaimer}
            </p>
          </div>
        </aside>
      </main>
    </div>
  );
}

export default function SessionReportPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF8F5] flex flex-col items-center justify-center gap-3 text-[#706B63]">
          <Loader2 className="w-8 h-8 animate-spin text-[#D97757]" />
          <p className="text-sm">Đang tải báo cáo phiên luyện tập...</p>
        </div>
      }
    >
      <SessionReportContent />
    </Suspense>
  );
}

