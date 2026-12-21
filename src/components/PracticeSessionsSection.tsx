"use client";

import React, { useCallback, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Mic,
  Sparkles,
  Play,
  CheckCircle2,
  ArrowRight,
  Loader2,
  Calendar,
  Layers,
  HelpCircle,
  AlertCircle,
  MessageSquare,
  Presentation,
  FileText,
} from "lucide-react";
import { toast } from "sonner";
import {
  practiceService,
  PracticeSessionListItem,
  ProjectProgressCurveResponse,
  QuestionGenerationJob,
} from "@/services/practiceService";
import { documentService, DocumentItem } from "@/services/documentService";
import LearningProgressChart from "@/components/practice/LearningProgressChart";
import ScrollReveal from "@/components/ScrollReveal";
import { getCachedData, setCachedData } from "@/lib/pageStateCache";
import { formatVnDateTime } from "@/lib/dateUtils";
import { ApiError, ApiErrorDetail } from "@/lib/api";

interface PracticeSessionsSectionProps {
  projectId: number;
  hasDocuments: boolean;
  documentsCount?: number;
}

function extractActiveSlideDocs(documents: DocumentItem[]): DocumentItem[] {
  const activeSlideFiles = documents.filter((d) => {
    if (d.is_archived) return false;
    const lower = d.original_filename.toLowerCase();
    return (
      lower.endsWith(".pptx") ||
      lower.endsWith(".pdf")
    );
  });
  activeSlideFiles.sort((a, b) => {
    const aPpt = a.original_filename.toLowerCase().endsWith(".pdf") ? 1 : 0;
    const bPpt = b.original_filename.toLowerCase().endsWith(".pdf") ? 1 : 0;
    const aReady = a.processing_status === "ready" ? 0 : 1;
    const bReady = b.processing_status === "ready" ? 0 : 1;
    return aReady - bReady || aPpt - bPpt;
  });
  return activeSlideFiles;
}

export default function PracticeSessionsSection({
  projectId,
  hasDocuments,
  documentsCount,
}: PracticeSessionsSectionProps) {
  const router = useRouter();
  const initialCache = projectId
    ? getCachedData<{
        sessions: PracticeSessionListItem[];
        progressCurve: ProjectProgressCurveResponse | null;
        slideDocs: DocumentItem[];
      }>(`practice_sessions:${projectId}`)
    : null;

  const [sessions, setSessions] = useState<PracticeSessionListItem[]>(
    () => initialCache?.sessions ?? []
  );
  const [slideDocs, setSlideDocs] = useState<DocumentItem[]>(
    () => initialCache?.slideDocs ?? []
  );
  const [selectedSlideDocId, setSelectedSlideDocId] = useState<number | null>(
    () => initialCache?.slideDocs?.[0]?.id ?? null
  );
  const [isSlidePickerOpen, setIsSlidePickerOpen] = useState(false);
  const [isCreatingSlideSession, setIsCreatingSlideSession] = useState(false);
  const [progressCurve, setProgressCurve] =
    useState<ProjectProgressCurveResponse | null>(
      () => initialCache?.progressCurve ?? null
    );
  const [loadedProjectId, setLoadedProjectId] = useState<number | null>(
    () => (initialCache ? projectId : null)
  );
  const [generationJob, setGenerationJob] = useState<QuestionGenerationJob | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [createErrorState, setCreateErrorState] = useState<{
    projectId: number;
    message: string;
    canResume: boolean;
    stopReason: string;
  } | null>(null);

  const activeJob =
    generationJob &&
    generationJob.project_id === projectId &&
    (generationJob.status === "queued" || generationJob.status === "running")
      ? generationJob
      : null;
  const activeJobId = activeJob?.id ?? null;
  const isCreating = isStarting || activeJob !== null;

  const activeError =
    createErrorState && createErrorState.projectId === projectId
      ? createErrorState
      : null;
  const isEvidenceExhausted =
    activeError?.stopReason === "no_available_evidence" ||
    activeError?.stopReason === "insufficient_document_substance";

  const isLoading = Boolean(projectId) && loadedProjectId !== projectId;

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;

    const loadData = async () => {
      try {
        const [sessionsRes, curveRes, docsRes] = await Promise.allSettled([
          practiceService.listPracticeSessions(projectId),
          practiceService.getProjectProgressCurve(projectId),
          documentService.getDocuments(projectId),
        ]);

        if (cancelled) return;

        const nextSessions =
          sessionsRes.status === "fulfilled" ? sessionsRes.value : [];
        const nextCurve =
          curveRes.status === "fulfilled" ? curveRes.value : null;
        const nextSlideDocs =
          docsRes.status === "fulfilled"
            ? extractActiveSlideDocs(docsRes.value.documents)
            : [];

        setSessions(nextSessions);
        setProgressCurve(nextCurve);
        setSlideDocs(nextSlideDocs);
        setSelectedSlideDocId((prev) =>
          prev && nextSlideDocs.some((d) => d.id === prev)
            ? prev
            : nextSlideDocs[0]?.id ?? null
        );
        setCachedData(`practice_sessions:${projectId}`, {
          sessions: nextSessions,
          progressCurve: nextCurve,
          slideDocs: nextSlideDocs,
        });
      } finally {
        if (!cancelled) {
          setLoadedProjectId(projectId);
        }
      }
    };

    void loadData();

    return () => {
      cancelled = true;
    };
  }, [projectId, documentsCount]);

  const showGenerationError = useCallback(
    (detail: ApiErrorDetail | null | undefined, fallback: string) => {
      const message = detail?.message ?? fallback;
      setCreateErrorState({
        projectId,
        message,
        canResume: detail?.can_resume === true && (detail.verified ?? 0) > 0,
        stopReason: detail?.stop_reason ?? detail?.code ?? "",
      });
      return message;
    },
    [projectId]
  );

  // Pick up a generation started earlier, for example before the page was reloaded
  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    practiceService
      .getLatestQuestionGeneration(projectId)
      .then((job) => {
        if (cancelled || !job) return;
        setGenerationJob(job);
        if (job.status === "failed") {
          showGenerationError(job.error, "Lần sinh câu hỏi gần nhất không thành công.");
        }
      })
      .catch((err: unknown) => {
        console.warn("Could not read the question generation status:", err);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, showGenerationError]);

  // Follow the running generation until it ends
  useEffect(() => {
    if (activeJobId === null) return;
    let cancelled = false;
    const timer = setInterval(async () => {
      try {
        const job = await practiceService.getLatestQuestionGeneration(projectId);
        if (cancelled || !job) return;
        setGenerationJob(job);
        if (job.status === "succeeded" && job.session_id) {
          toast.success(`Đã tạo xong phiên luyện tập với ${job.target_questions} câu hỏi bảo vệ!`);
          router.push(`/practice/${job.session_id}`);
        } else if (job.status === "failed") {
          toast.error(showGenerationError(job.error, "Không thể tạo bộ câu hỏi."));
        }
      } catch (err: unknown) {
        // The generation goes on without this page, so a lost request is not a failure.
        console.warn("Question generation polling failed, trying again:", err);
      }
    }, 3000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [activeJobId, projectId, router, showGenerationError]);

  const handleCreateSession = async () => {
    if (!hasDocuments) {
      toast.warning(
        "Vui lòng tải lên tài liệu đồ án trước khi bắt đầu luyện tập để hội đồng AI có căn cứ sinh câu hỏi!"
      );
      return;
    }

    setIsStarting(true);
    setCreateErrorState(null);
    try {
      setGenerationJob(await practiceService.startQuestionGeneration(projectId));
    } catch (err: unknown) {
      const detail =
        err instanceof ApiError &&
        err.detail &&
        typeof err.detail === "object" &&
        !Array.isArray(err.detail)
          ? (err.detail as ApiErrorDetail)
          : undefined;
      toast.error(
        showGenerationError(
          detail,
          err instanceof Error ? err.message : "Không thể tạo phiên luyện tập."
        )
      );
    } finally {
      setIsStarting(false);
    }
  };

  const handleStartPresentationSession = async (docIdOverride?: number) => {
    const targetDocId = docIdOverride ?? selectedSlideDocId ?? slideDocs[0]?.id;
    if (!targetDocId) {
      toast.warning(
        "Vui lòng tải lên tệp slide (.pptx hoặc .pdf) trong mục Tài liệu để bắt đầu thuyết trình."
      );
      return;
    }

    setIsCreatingSlideSession(true);
    setCreateErrorState(null);
    const toastId = toast.loading("Đang chuẩn bị bộ slide trình chiếu...");
    try {
      const newSession = await practiceService.createPracticeSession(
        projectId,
        "full_presentation",
        12,
        targetDocId
      );
      toast.dismiss(toastId);
      const slideCount = newSession.presentation?.total_slides ?? 0;
      toast.success(
        `Đã mở phòng thuyết trình phiên #${newSession.session_number ?? newSession.id} (${slideCount} slide)!`
      );
      setIsSlidePickerOpen(false);
      router.push(`/practice/${newSession.id}/present`);
    } catch (err: unknown) {
      toast.dismiss(toastId);
      const message =
        err instanceof Error ? err.message : "Không thể khởi tạo phiên thuyết trình slide.";
      setCreateErrorState({
        projectId,
        message,
        canResume: false,
        stopReason: "presentation_create_failed",
      });
      toast.error(message);
    } finally {
      setIsCreatingSlideSession(false);
    }
  };

  const handleSlideModeClick = async () => {
    let latestSlides = slideDocs;
    try {
      const docsRes = await documentService.getDocuments(projectId);
      latestSlides = extractActiveSlideDocs(docsRes.documents);
      setSlideDocs(latestSlides);
      setSelectedSlideDocId((prev) =>
        prev && latestSlides.some((d) => d.id === prev)
          ? prev
          : latestSlides[0]?.id ?? null
      );
    } catch {
      // Fall back to already loaded slideDocs if network check fails
    }

    if (latestSlides.length === 0) {
      toast.warning(
        "Chưa có tệp slide (.pptx hoặc .pdf) trong đề tài. Hãy tải tệp slide lên trước."
      );
      return;
    }
    if (latestSlides.length === 1) {
      void handleStartPresentationSession(latestSlides[0].id);
      return;
    }
    setIsSlidePickerOpen((prev) => !prev);
  };

  const formatDate = (dateStr: string) => formatVnDateTime(dateStr);

  return (
    <div className="bg-white rounded-3xl border border-[#EAE4D9] p-6 sm:p-8 shadow-xs">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#F0EBE1]">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-[#D97757] uppercase tracking-wider mb-1">
            <Mic className="w-4 h-4" />
            <span>Phòng luyện tập bảo vệ</span>
          </div>
          <h3 className="font-serif text-2xl text-[#1F1E1D] font-normal">
            Lịch sử & phiên luyện tập phản biện
          </h3>
          <p className="text-xs sm:text-sm text-[#706B63] mt-1">
            Bộ câu hỏi phân tầng (Dễ, Trung bình, Khó) kèm dàn ý và căn cứ trích dẫn từ tài liệu đồ án.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap self-start sm:self-auto">
          <button
            onClick={handleSlideModeClick}
            disabled={isCreatingSlideSession}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#FAF7F2] hover:bg-[#F3ECE1] border border-[#DDD5C9] text-[#1F1E1D] text-xs sm:text-sm font-medium transition-all cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {isCreatingSlideSession ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-[#D97757]" />
                <span>Đang mở slide...</span>
              </>
            ) : (
              <>
                <Presentation className="w-4 h-4 text-[#D97757]" />
                <span>Thuyết trình slide</span>
              </>
            )}
          </button>

          <button
            onClick={handleCreateSession}
            disabled={isCreating || isCreatingSlideSession}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-[#D97757] hover:bg-[#C86B4D] active:scale-[0.99] text-white text-xs sm:text-sm font-medium transition-all shadow-xs cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {isCreating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Đang biên soạn câu hỏi...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Bắt đầu phiên vấn đáp</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Compact slide deck picker when project has multiple PPTX/PDF files */}
      {isSlidePickerOpen && slideDocs.length > 1 && (
        <div className="mt-4 p-4 rounded-2xl bg-[#FAF8F5] border border-[#EAE4D9] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <FileText className="w-4 h-4 text-[#D97757] shrink-0" />
            <select
              value={selectedSlideDocId ?? ""}
              onChange={(e) => setSelectedSlideDocId(Number(e.target.value))}
              className="w-full sm:max-w-md text-xs sm:text-sm bg-white border border-[#DDD5C9] rounded-xl px-3 py-2 text-[#1F1E1D] focus:outline-none focus:border-[#D97757]"
            >
              {slideDocs.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.original_filename} (v{doc.version})
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setIsSlidePickerOpen(false)}
              className="px-3.5 py-2 rounded-xl text-xs font-medium text-[#706B63] hover:bg-[#EFE9DF] cursor-pointer"
            >
              Đóng
            </button>
            <button
              onClick={() => void handleStartPresentationSession()}
              disabled={isCreatingSlideSession || !selectedSlideDocId}
              className="px-4 py-2 rounded-xl bg-[#D97757] hover:bg-[#C86B4D] text-white text-xs font-medium cursor-pointer disabled:opacity-60"
            >
              Mở phòng thuyết trình
            </button>
          </div>
        </div>
      )}

      {/* Content */}
      <div className="pt-6">
        {activeJob && (
          <div className="mb-5 p-4 rounded-2xl bg-amber-50/70 border border-amber-200/80 flex items-start gap-2.5 text-xs sm:text-sm text-amber-900">
            <Loader2 className="w-4 h-4 animate-spin shrink-0 mt-0.5" />
            <span>
              {activeJob.status === "queued"
                ? "Yêu cầu sinh câu hỏi đang chờ tới lượt."
                : `Đang đọc tài liệu và biên soạn ${activeJob.target_questions} câu hỏi.`}{" "}
              Việc này có thể mất vài phút. Bạn có thể tải lại hoặc rời trang, kết quả vẫn được giữ.
            </span>
          </div>
        )}
        {activeError && !activeJob && (
          <div className="mb-5 p-4 rounded-2xl bg-rose-50/70 border border-rose-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs sm:text-sm text-rose-800">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{activeError.message}</span>
            </div>
            {!isEvidenceExhausted && (
              <button
                onClick={handleCreateSession}
                disabled={isCreating}
                className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
              >
                {activeError.canResume ? "Sinh bổ sung" : "Thử lại"}
              </button>
            )}
          </div>
        )}
        {isLoading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-[#706B63]">
            <Loader2 className="w-6 h-6 animate-spin text-[#D97757]" />
            <p className="text-xs sm:text-sm">Đang tải lịch sử phiên luyện tập...</p>
          </div>
        ) : sessions.length === 0 ? (
          <div className="py-12 text-center max-w-md mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-[#FAF7F2] border border-[#DDD5C9] flex items-center justify-center mx-auto mb-3 text-[#D97757]">
              <HelpCircle className="w-6 h-6" />
            </div>
            <h4 className="font-serif text-lg text-[#1F1E1D] mb-1 font-normal">
              Chưa có phiên luyện tập nào
            </h4>
            <p className="text-xs sm:text-sm text-[#706B63] mb-5 leading-relaxed">
              Bấm nút &ldquo;Bắt đầu phiên vấn đáp&rdquo; để AI phân tích tài liệu và sinh bộ 12 câu hỏi phản biện bảo vệ đồ án của bạn.
            </p>
            <button
              onClick={handleCreateSession}
              disabled={isCreating}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[#DDD5C9] text-xs font-medium text-[#1F1E1D] hover:bg-[#FAF7F2] transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#D97757]" />
              <span>Khởi tạo ngay</span>
            </button>
          </div>
        ) : (
          <>
            <LearningProgressChart curve={progressCurve} />
            <div className="space-y-3">
            {sessions.map((s, idx) => {
              const isPresentation = s.mode === "full_presentation";
              const isPartialFailed = s.status === "partial_failed";
              const isCompleted = s.status === "completed";
              const isFinished = isCompleted || isPartialFailed;
              const progressPct =
                s.total_questions > 0
                  ? Math.round((s.answered_questions / s.total_questions) * 100)
                  : 0;

              return (
                <ScrollReveal key={s.id} delay={Math.min(idx % 5, 4) * 45}>
                <div
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl border border-[#EAE4D9] bg-[#FAF8F5] hover:bg-white hover:border-[#D97757]/40 transition-colors duration-200"
                >
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                        isPartialFailed
                          ? "bg-rose-50 text-rose-700 border border-rose-200"
                          : isCompleted
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-amber-50 text-amber-700 border border-amber-200"
                      }`}
                    >
                      {isPartialFailed ? (
                        <AlertCircle className="w-5 h-5" />
                      ) : isCompleted ? (
                        <CheckCircle2 className="w-5 h-5" />
                      ) : (
                        <Play className="w-4 h-4 ml-0.5" />
                      )}
                    </div>

                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-sm sm:text-base text-[#1F1E1D]">
                          Phiên #{s.session_number ?? s.id}
                        </span>
                        <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#EFE9DF] text-[#5C564E] font-medium">
                          {s.mode === "question_answer"
                            ? "Vấn đáp phản xạ (Mode A)"
                            : "Thuyết trình slide (Mode B)"}
                        </span>
                        <span
                          className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                            isPartialFailed
                              ? "bg-rose-100 text-rose-800"
                              : isCompleted
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {isPartialFailed
                            ? "Hoàn tất một phần"
                            : isCompleted
                            ? "Đã hoàn thành"
                            : "Đang thực hiện"}
                        </span>
                        {s.has_lecturer_note && (
                          <span className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-[#D97757]/10 text-[#C86B4D] font-medium">
                            <MessageSquare className="w-3 h-3" />
                            <span>Có nhận xét GV</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-4 mt-2 text-xs text-[#706B63] flex-wrap">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" />
                          {formatDate(s.started_at)}
                        </span>
                        {isPresentation ? (
                          <>
                            <span className="inline-flex items-center gap-1.5">
                              <Presentation className="w-3.5 h-3.5" />
                              {s.total_slides ?? 0} slide
                            </span>
                            {s.document_filename && (
                              <span className="truncate max-w-[260px]">
                                {s.document_filename}
                              </span>
                            )}
                          </>
                        ) : (
                          <>
                            <span className="inline-flex items-center gap-1.5">
                              <Layers className="w-3.5 h-3.5" />
                              {s.total_questions} câu hỏi
                            </span>
                            <span>
                              Tiến độ: {s.answered_questions}/{s.total_questions} câu ({progressPct}%)
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end sm:shrink-0">
                    <button
                      onClick={() => {
                        if (isPresentation) {
                          const hasRecording =
                            Boolean(s.presentation_status) &&
                            s.presentation_status !== "ready_to_record";
                          router.push(
                            hasRecording
                              ? `/practice/${s.id}/present/report`
                              : `/practice/${s.id}/present`
                          );
                          return;
                        }
                        router.push(
                          isFinished ? `/practice/${s.id}/report` : `/practice/${s.id}`
                        );
                      }}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white border border-[#DDD5C9] hover:bg-[#FAF7F2] hover:border-[#D97757] text-[#1F1E1D] text-xs sm:text-sm font-medium transition-all cursor-pointer group shadow-2xs"
                    >
                      <span>
                        {isPresentation
                          ? s.presentation_status &&
                            s.presentation_status !== "ready_to_record"
                            ? "Xem báo cáo thuyết trình"
                            : "Mở phòng thuyết trình"
                          : isFinished
                          ? "Xem lại kết quả"
                          : "Vào phòng luyện tập"}
                      </span>
                      <ArrowRight className="w-4 h-4 text-[#D97757] group-hover:translate-x-0.5 transition-transform" />
                    </button>
                  </div>
                </div>
                </ScrollReveal>
              );
            })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

