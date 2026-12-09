"use client";

import React, { useEffect, useState, useRef, Suspense } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Clock,
  Presentation,
  Loader2,
  AlertCircle,
  RotateCcw,
  Volume2,
  Play,
  BookOpen,
  Image as ImageIcon,
  CheckCircle2,
  Sparkles,
  Trash2,
  MessageSquare,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import {
  practiceService,
  PresentationReportResponse,
} from "@/services/practiceService";
import ScrollReveal from "@/components/ScrollReveal";
import {
  getCachedData,
  markBackRestoreTarget,
  setCachedData,
} from "@/lib/pageStateCache";
import { formatVnDateTime } from "@/lib/dateUtils";

const PROCESSING_LABELS: Record<string, string> = {
  queued: "Đang xếp hàng xử lý AI (tuần tự hóa trên máy 16GB RAM)...",
  transcribing: "Đang gỡ băng giọng nói bằng Whisper và ghép lời nói vào từng slide...",
  evaluating: "Đang đối chiếu nội dung từng slide với tài liệu đồ án và tổng hợp nhận xét toàn bài...",
};

const ALIGNMENT_BADGE: Record<
  string,
  { label: string; cls: string }
> = {
  aligned: {
    label: "Bám sát slide",
    cls: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  partial: {
    label: "Khớp một phần",
    cls: "bg-amber-50 text-amber-800 border-amber-200",
  },
  off_slide: {
    label: "Lệch trọng tâm",
    cls: "bg-rose-50 text-rose-800 border-rose-200",
  },
  limited_evidence: {
    label: "Thiếu bằng chứng hình ảnh",
    cls: "bg-sky-50 text-sky-800 border-sky-200",
  },
  skipped: {
    label: "Đã bỏ qua",
    cls: "bg-stone-100 text-stone-600 border-stone-200",
  },
  no_speech: {
    label: "Chưa có lời nói",
    cls: "bg-stone-100 text-stone-600 border-stone-200",
  },
};

function formatMs(ms?: number | null): string {
  if (ms === null || ms === undefined) return "0:00";
  const sec = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(sec / 60)}:${(sec % 60).toString().padStart(2, "0")}`;
}

function formatSeconds(sec: number): string {
  const rounded = Math.max(0, Math.round(sec));
  if (rounded < 60) return `${rounded}s`;
  const m = Math.floor(rounded / 60);
  const s = rounded % 60;
  return s === 0 ? `${m} phút` : `${m}p ${s}s`;
}

function PresentationReportContent() {
  const params = useParams();
  const sessionId = Number(params?.sessionId);
  const { user } = useAuth();
  const cacheKey =
    sessionId && !isNaN(sessionId) ? `present_report:${sessionId}` : "";
  const initialCache = cacheKey
    ? getCachedData<PresentationReportResponse>(cacheKey)
    : null;

  const [report, setReport] = useState<PresentationReportResponse | null>(
    () => initialCache
  );
  const [isLoading, setIsLoading] = useState<boolean>(() => !initialCache);
  const [error, setError] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const [isPurging, setIsPurging] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (!sessionId || isNaN(sessionId)) return;
    let cancelled = false;

    const load = async () => {
      if (!getCachedData<PresentationReportResponse>(`present_report:${sessionId}`)) {
        setIsLoading(true);
      }
      setError(null);
      try {
        const data = await practiceService.getPresentationReport(sessionId);
        if (cancelled) return;
        setReport(data);
        setCachedData(`present_report:${sessionId}`, data);

        if (data.presentation.audio_status === "active") {
          try {
            const url = await practiceService.fetchPresentationAudioUrl(sessionId);
            if (!cancelled) {
              if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
              audioUrlRef.current = url;
              setAudioUrl(url);
            } else {
              URL.revokeObjectURL(url);
            }
          } catch {
            // Non-blocking: timing & evaluation report still displays without audio
          }
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Không thể tải báo cáo thuyết trình."
          );
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  useEffect(() => {
    return () => {
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }
    };
  }, []);

  // Poll automatically while Whisper / Ollama evaluation is running in background
  const procStatus = report?.presentation.processing_status ?? "";
  const isAiProcessing =
    procStatus === "queued" ||
    procStatus === "transcribing" ||
    procStatus === "evaluating";

  useEffect(() => {
    if (!sessionId || !isAiProcessing) return;
    let cancelled = false;
    const timer = setInterval(async () => {
      try {
        const fresh = await practiceService.getPresentationReport(sessionId);
        if (!cancelled) {
          setReport(fresh);
          setCachedData(`present_report:${sessionId}`, fresh);
          if (fresh.presentation.processing_status === "completed") {
            toast.success("Đã hoàn tất báo cáo đánh giá buổi thuyết trình!");
          }
        }
      } catch {
        // Silent retry on next interval
      }
    }, 3000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [sessionId, isAiProcessing]);

  const seekAudioTo = (ms?: number | null) => {
    if (!audioRef.current || ms === null || ms === undefined) return;
    audioRef.current.currentTime = Math.max(0, ms / 1000);
    void audioRef.current.play().catch(() => {});
  };

  const handleRetry = async () => {
    setIsRetrying(true);
    try {
      const res = await practiceService.retryPresentationProcessing(sessionId);
      toast.info(res.message);
      const fresh = await practiceService.getPresentationReport(sessionId);
      setReport(fresh);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Không thể chạy lại đánh giá.");
    } finally {
      setIsRetrying(false);
    }
  };

  const handlePurgeAudio = async () => {
    setIsPurging(true);
    try {
      const res = await practiceService.purgeSessionAllAudio(sessionId);
      toast.success(res.message);
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }
      setAudioUrl(null);
      const fresh = await practiceService.getPresentationReport(sessionId);
      setReport(fresh);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Không thể tiêu hủy tệp ghi âm.");
    } finally {
      setIsPurging(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex flex-col items-center justify-center gap-3 text-[#706B63]">
        <Loader2 className="w-7 h-7 animate-spin text-[#D97757]" />
        <p className="text-sm">Đang tải báo cáo thuyết trình...</p>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-3xl border border-[#EAE4D9] p-8 text-center shadow-xs">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <h2 className="font-serif text-xl text-[#1F1E1D] mb-2">
            Không thể mở báo cáo
          </h2>
          <p className="text-sm text-[#706B63] mb-6">
            {error || "Không tìm thấy dữ liệu báo cáo thuyết trình."}
          </p>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D97757] text-white text-sm font-medium hover:bg-[#C86B4D]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại bảng điều khiển</span>
          </Link>
        </div>
      </div>
    );
  }

  const pres = report.presentation;
  const timing = pres.timing_metrics;
  const evaluation = pres.evaluation;
  const holistic = evaluation?.holistic;
  const transcriptBySlide = new Map(
    (pres.slide_transcripts ?? []).map((st) => [st.slide_index, st])
  );
  const isLecturer = user?.role === "lecturer" || user?.role === "admin";
  const backHref = isLecturer
    ? `/lecturer/projects/${report.project_id}`
    : "/dashboard";

  return (
    <div className="min-h-screen bg-[#FAF8F5] pb-14">
      {/* Header */}
      <header className="bg-white border-b border-[#EAE4D9] px-4 sm:px-8 py-4 sticky top-0 z-20">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href={backHref}
              scroll={false}
              onClick={() => markBackRestoreTarget(backHref)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#EAE4D9] text-xs sm:text-sm text-[#5C564E] hover:bg-[#FAF7F2] shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{isLecturer ? "Hồ sơ đồ án" : "Bảng điều khiển"}</span>
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#D97757] uppercase tracking-wider">
                <Presentation className="w-3.5 h-3.5" />
                <span>Báo cáo thuyết trình · Phiên #{report.session_number}</span>
              </div>
              <h1 className="font-serif text-lg sm:text-xl text-[#1F1E1D] truncate">
                {pres.document_filename}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <Link
              href={`/practice/${report.session_id}/present`}
              scroll={false}
              onClick={() =>
                markBackRestoreTarget(`/practice/${report.session_id}/present`)
              }
              className="px-3.5 py-2 rounded-xl border border-[#DDD5C9] bg-[#FAF8F5] hover:bg-[#F3ECE1] text-xs font-medium text-[#1F1E1D]"
            >
              Mở phòng slide
            </Link>
            {!isLecturer && pres.audio_status === "active" && (
              <button
                onClick={() => void handlePurgeAudio()}
                disabled={isPurging}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-medium cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isPurging ? "Đang xóa..." : "Tiêu hủy file ghi âm"}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-8 pt-6 space-y-6">
        {/* Compact Sticky Audio Player for jumping straight to any slide timestamp */}
        {audioUrl ? (
          <div className="bg-white rounded-2xl border border-[#EAE4D9] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs sticky top-[76px] z-10">
            <div className="flex items-center gap-2.5 text-xs text-[#5C564E]">
              <Volume2 className="w-4 h-4 text-[#D97757] shrink-0" />
              <span>Bản thu toàn buổi · Bấm mốc thời gian ở từng slide để nghe lại đúng đoạn</span>
            </div>
            <audio ref={audioRef} controls src={audioUrl} className="h-9 w-full sm:w-80" />
          </div>
        ) : pres.audio_status === "purged" ? (
          <div className="p-3.5 rounded-2xl bg-stone-50 border border-stone-200 text-xs text-stone-600">
            Tệp âm thanh đã được tiêu hủy theo chính sách quyền riêng tư; toàn bộ thống kê thời gian, bản gỡ băng và nhận xét vẫn được bảo lưu đầy đủ.
          </div>
        ) : null}

        {/* Honest AI Processing / Failure Banner */}
        {isAiProcessing && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-center gap-3 text-xs sm:text-sm text-amber-900">
            <Loader2 className="w-4 h-4 animate-spin text-amber-700 shrink-0" />
            <span>
              {PROCESSING_LABELS[procStatus] || "Đang xử lý báo cáo AI..."}{" "}
              (Phần thống kê thời gian bên dưới đã sẵn sàng để xem ngay.)
            </span>
          </div>
        )}

        {procStatus === "failed" && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs sm:text-sm text-rose-800">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>
                Đánh giá AI gặp lỗi: {pres.error_message || "Lỗi không xác định"}.{" "}
                {pres.transcript
                  ? "Bản gỡ băng đã được lưu — bấm Chạy lại chỉ gọi bước đánh giá, không chạy lại Whisper."
                  : "Tệp ghi âm vẫn được giữ an toàn trên máy chủ."}
              </span>
            </div>
            <button
              onClick={() => void handleRetry()}
              disabled={isRetrying}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium cursor-pointer shrink-0 disabled:opacity-60"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isRetrying ? "Đang xếp hàng..." : "Chạy lại xử lý"}</span>
            </button>
          </div>
        )}

        {/* ================================================================ */}
        {/* PHẦN 1: THỜI GIAN (Hiển thị ngay cả khi AI đang xử lý)            */}
        {/* ================================================================ */}
        <ScrollReveal delay={0}>
        <section className="bg-white rounded-3xl border border-[#EAE4D9] p-6 shadow-xs space-y-5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-[#D97757]" />
              <h2 className="font-serif text-xl text-[#1F1E1D]">
                1. Phân bổ thời gian thuyết trình
              </h2>
            </div>
            <span className="text-xs text-[#706B63]">
              Thực hiện lúc {formatVnDateTime(report.started_at)}
            </span>
          </div>

          {!timing ? (
            <p className="text-sm text-[#706B63]">
              Phiên thuyết trình này chưa nộp bản ghi âm.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#EAE4D9]">
                  <span className="text-xs text-[#706B63] block">Tổng thời lượng</span>
                  <span className="font-serif text-2xl text-[#1F1E1D] tabular-nums">
                    {formatSeconds(timing.total_duration_seconds)}
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#EAE4D9]">
                  <span className="text-xs text-[#706B63] block">Slide đã trình bày</span>
                  <span className="font-serif text-2xl text-[#1F1E1D] tabular-nums">
                    {timing.visited_slides_count}/{timing.total_slides}
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#EAE4D9]">
                  <span className="text-xs text-[#706B63] block">Số lượt hiển thị</span>
                  <span className="font-serif text-2xl text-[#1F1E1D] tabular-nums">
                    {timing.total_visits}
                  </span>
                  {timing.revisited_slides.length > 0 && (
                    <span className="text-[11px] text-amber-800 block mt-0.5">
                      Quay lại: Slide {timing.revisited_slides.join(", ")}
                    </span>
                  )}
                </div>
                <div className="p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#EAE4D9]">
                  <span className="text-xs text-[#706B63] block">Slide bỏ qua</span>
                  <span className="font-serif text-2xl text-[#1F1E1D] tabular-nums">
                    {timing.skipped_slides.length}
                  </span>
                  {timing.skipped_slides.length > 0 && (
                    <span className="text-[11px] text-rose-700 block mt-0.5">
                      Slide {timing.skipped_slides.join(", ")}
                    </span>
                  )}
                </div>
              </div>

              {/* Per-slide timing bars */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                {timing.per_slide.map((s) => (
                  <div
                    key={s.slide_index}
                    className={`p-3 rounded-2xl border ${
                      s.skipped
                        ? "bg-stone-50 border-stone-200 text-stone-500"
                        : "bg-[#FAF8F5] border-[#EAE4D9]"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-medium mb-1">
                      <span className="text-[#1F1E1D]">Slide {s.slide_index}</span>
                      {s.revisit_count > 0 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                          {s.visit_count} lượt
                        </span>
                      )}
                    </div>
                    <span className="text-sm font-semibold text-[#D97757] tabular-nums">
                      {s.skipped ? "Bỏ qua" : formatSeconds(s.total_duration_seconds)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Chronological visits with audio jump */}
              {timing.visits.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-[#5C564E] mb-2">
                    Diễn tiến từng lượt trình chiếu:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {timing.visits.map((v) => (
                      <button
                        key={v.visit_index}
                        type="button"
                        onClick={() => seekAudioTo(v.start_ms)}
                        disabled={!audioUrl}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs bg-[#FAF7F2] border border-[#E0D9CE] text-[#5C564E] hover:border-[#D97757] disabled:cursor-default cursor-pointer tabular-nums"
                      >
                        <strong className="text-[#1F1E1D]">Lượt {v.visit_index}:</strong>
                        <span>Slide {v.slide_index}</span>
                        <span className="text-[#706B63]">
                          ({formatMs(v.start_ms)}–{formatMs(v.end_ms)})
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
        </ScrollReveal>

        {/* ================================================================ */}
        {/* PHẦN 2: ĐÁNH GIÁ TOÀN BÀI (Bố cục, Chuyển ý, Kết quả, 2-3 cải thiện) */}
        {/* ================================================================ */}
        {holistic && (
          <ScrollReveal delay={60}>
          <section className="bg-white rounded-3xl border border-[#EAE4D9] p-6 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#F0EBE1]">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#D97757]" />
                <div>
                  <h2 className="font-serif text-xl text-[#1F1E1D]">
                    2. Đánh giá tổng thể toàn bài
                  </h2>
                  {pres.speech_metrics?.speaking_rate_wpm !== undefined && (
                    <p className="text-xs text-[#706B63] mt-0.5">
                      Nhịp nói trung bình:{" "}
                      <strong>{Math.round(pres.speech_metrics.speaking_rate_wpm)} từ/phút</strong>
                      {pres.speech_metrics.hesitation_pauses_count !== undefined
                        ? ` · ${pres.speech_metrics.hesitation_pauses_count} khoảng ngập ngừng`
                        : ""}
                    </p>
                  )}
                </div>
              </div>

              <div className="px-4 py-2 rounded-2xl bg-[#FAF7F2] border border-[#E0D9CE] text-center self-start sm:self-auto">
                <span className="block text-xs text-[#706B63]">Điểm ước tính</span>
                <span className="font-serif text-2xl font-bold text-[#D97757] tabular-nums">
                  {holistic.overall_score.toFixed(1)}/10
                </span>
              </div>
            </div>

            <p className="text-sm text-[#3A3733] leading-relaxed">
              {holistic.overall_summary}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#EAE4D9] space-y-1.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#D97757]">
                  Bố cục & Thời lượng
                </h3>
                <p className="text-xs sm:text-sm text-[#3A3733] leading-relaxed">
                  {holistic.structure_feedback}
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#EAE4D9] space-y-1.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#D97757]">
                  Chuyển ý giữa các slide
                </h3>
                <p className="text-xs sm:text-sm text-[#3A3733] leading-relaxed">
                  {holistic.transition_feedback}
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#EAE4D9] space-y-1.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#D97757]">
                  Giải thích kết quả
                </h3>
                <p className="text-xs sm:text-sm text-[#3A3733] leading-relaxed">
                  {holistic.results_explanation_feedback}
                </p>
              </div>
            </div>

            {holistic.improvements.length > 0 && (
              <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200/80 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-900">
                  <CheckCircle2 className="w-4 h-4 text-amber-700" />
                  <span>Ưu tiên cải thiện trước buổi bảo vệ thật</span>
                </div>
                <ul className="space-y-1.5 text-xs sm:text-sm text-amber-950 list-disc pl-5">
                  {holistic.improvements.map((imp, i) => (
                    <li key={i} className="leading-relaxed">
                      {imp}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
          </ScrollReveal>
        )}

        {/* ================================================================ */}
        {/* PHẦN 3: NỘI DUNG ĐỐI CHIẾU TỪNG SLIDE (Kèm số slide & mốc audio)  */}
        {/* ================================================================ */}
        {evaluation && evaluation.slide_feedback.length > 0 && (
          <section className="space-y-3.5">
            <div className="flex items-center gap-2 px-1">
              <BookOpen className="w-5 h-5 text-[#D97757]" />
              <h2 className="font-serif text-xl text-[#1F1E1D]">
                3. Đối chiếu nội dung chi tiết từng slide
              </h2>
            </div>

            {evaluation.slide_feedback.map((sf, idx) => {
              const badge =
                ALIGNMENT_BADGE[sf.alignment_status] || ALIGNMENT_BADGE.partial;
              const slideTrans = transcriptBySlide.get(sf.slide_index);

              return (
                <ScrollReveal
                  key={sf.slide_index}
                  delay={Math.min(idx % 4, 3) * 45}
                >
                <article
                  className="bg-white rounded-3xl border border-[#EAE4D9] p-5 sm:p-6 shadow-xs space-y-3.5 card-hover-lift"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-[#1F1E1D]">
                        Slide {sf.slide_index}
                      </span>
                      {sf.slide_title && (
                        <span className="text-xs sm:text-sm text-[#5C564E] truncate max-w-md">
                          · {sf.slide_title}
                        </span>
                      )}
                      <span
                        className={`text-[11px] px-2.5 py-0.5 rounded-full border font-medium ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                      <span className="text-xs text-[#706B63] tabular-nums">
                        ({sf.skipped ? "Bỏ qua" : formatSeconds(sf.duration_seconds)})
                      </span>
                    </div>

                    {sf.audio_start_ms !== null && sf.audio_start_ms !== undefined && (
                      <button
                        type="button"
                        onClick={() => seekAudioTo(sf.audio_start_ms)}
                        disabled={!audioUrl}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#DDD5C9] hover:border-[#D97757] text-xs font-medium text-[#1F1E1D] cursor-pointer disabled:opacity-50 disabled:cursor-default self-start sm:self-auto tabular-nums"
                      >
                        <Play className="w-3 h-3 text-[#D97757] fill-current" />
                        <span>
                          Nghe tại {formatMs(sf.audio_start_ms)}
                          {sf.audio_end_ms ? `–${formatMs(sf.audio_end_ms)}` : ""}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Honest note for image-only slides */}
                  {!sf.has_slide_text && sf.evidence_note && (
                    <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-200/80 flex items-start gap-2 text-xs text-sky-900">
                      <ImageIcon className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                      <span>{sf.evidence_note}</span>
                    </div>
                  )}

                  <p className="text-sm text-[#3A3733] leading-relaxed">{sf.comment}</p>

                  {sf.suggestion && (
                    <p className="text-xs sm:text-sm text-[#5C564E] bg-[#FAF8F5] border border-[#EAE4D9] rounded-xl px-3.5 py-2.5">
                      <strong className="text-[#1F1E1D]">Gợi ý:</strong> {sf.suggestion}
                    </p>
                  )}

                  {/* Related thesis report citations */}
                  {sf.thesis_citations.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-[11px] font-medium text-[#706B63]">
                        Đối chiếu tài liệu đồ án:
                      </span>
                      {sf.thesis_citations.map((c) => (
                        <span
                          key={c.chunk_id}
                          title={c.snippet}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] bg-[#FAF7F2] border border-[#E0D9CE] text-[#5C564E]"
                        >
                          <BookOpen className="w-3 h-3 text-[#D97757]" />
                          <span>
                            {c.document_filename}
                            {c.page_number ? ` · Trang ${c.page_number}` : ""}
                          </span>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Collapsible aligned spoken transcript */}
                  {slideTrans && slideTrans.full_text && (
                    <details className="pt-1">
                      <summary className="text-xs text-[#706B63] hover:text-[#1F1E1D] cursor-pointer select-none">
                        Xem bản gỡ băng lời nói tại Slide {sf.slide_index} ({slideTrans.word_count} từ)
                      </summary>
                      <div className="mt-2 space-y-1.5">
                        {slideTrans.visits.map((v) => (
                          <div
                            key={v.visit_index}
                            className="p-3 rounded-xl bg-[#FAF8F5] border border-[#EAE4D9] text-xs text-[#3A3733] leading-relaxed"
                          >
                            <span className="font-medium text-[#706B63] mr-2 tabular-nums">
                              Lượt {v.visit_index} ({formatMs(v.start_ms)}–{formatMs(v.end_ms)}):
                            </span>
                            <span>{v.text}</span>
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                </article>
                </ScrollReveal>
              );
            })}
          </section>
        )}

        {/* Lecturer Note (if present) */}
        {report.lecturer_note && (
          <ScrollReveal delay={50}>
          <section className="bg-white rounded-3xl border border-[#EAE4D9] p-5 shadow-xs space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#D97757]">
              <MessageSquare className="w-4 h-4" />
              <span>Nhận xét của Giảng viên hướng dẫn</span>
            </div>
            <p className="text-sm text-[#1F1E1D] whitespace-pre-line leading-relaxed">
              {report.lecturer_note}
            </p>
          </section>
          </ScrollReveal>
        )}

        {/* AI Disclaimer */}
        {evaluation?.disclaimer && (
          <p className="text-center text-xs text-[#706B63] pt-2">
            {evaluation.disclaimer}
          </p>
        )}
      </main>
    </div>
  );
}

export default function PresentationReportPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-[#D97757]" />
        </div>
      }
    >
      <PresentationReportContent />
    </Suspense>
  );
}

