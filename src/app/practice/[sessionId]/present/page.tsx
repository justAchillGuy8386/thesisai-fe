"use client";

import React, { useEffect, useState, useRef, useCallback, Suspense } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Loader2,
  AlertCircle,
  Presentation,
  Mic,
  Square,
  RotateCcw,
  Clock,
  CheckCircle2,
  Volume2,
  FileText,
} from "lucide-react";
import { toast } from "sonner";
import {
  practiceService,
  PracticeSessionDetail,
  PresentationTimingMetrics,
  SlideEventInput,
  SlideTranscriptItem,
} from "@/services/practiceService";
import { useVoiceRecorder } from "@/hooks/useVoiceRecorder";
import { useUnloadWarning } from "@/hooks/useUnloadWarning";
import BackLink from "@/components/BackLink";

const PRESENTATION_AUDIO_BITRATE = 48000; // 48 kbps Opus (~7.2 MB for 20 min)

const PRESENTATION_STATUS_LABELS: Record<string, string> = {
  queued: "Đang chờ lượt xử lý AI (tuần tự hóa trên máy 16GB RAM)...",
  transcribing: "Đang gỡ băng giọng nói bằng Whisper và ghép lời nói vào từng slide...",
  evaluating: "Đang hoàn tất phân tích bài thuyết trình...",
};

function formatMs(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function formatSecondsText(sec: number): string {
  const rounded = Math.round(sec);
  if (rounded < 60) return `${rounded}s`;
  const m = Math.floor(rounded / 60);
  const s = rounded % 60;
  return s === 0 ? `${m} phút` : `${m}p ${s}s`;
}

interface PendingSubmission {
  blob: Blob;
  events: SlideEventInput[];
  durationSeconds: number;
  localAudioUrl: string;
}

function PresentationRoomContent() {
  const params = useParams();
  const sessionId = Number(params?.sessionId);

  const [session, setSession] = useState<PracticeSessionDetail | null>(null);
  const [currentSlideIndex, setCurrentSlideIndex] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [slideUrls, setSlideUrls] = useState<Record<number, string>>({});

  // Continuous recording & slide event tracking (12.2)
  const recorder = useVoiceRecorder();
  const slideEventsRef = useRef<SlideEventInput[]>([]);
  const [recordedEventCount, setRecordedEventCount] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pendingSubmission, setPendingSubmission] = useState<PendingSubmission | null>(null);
  const [timingMetrics, setTimingMetrics] = useState<PresentationTimingMetrics | null>(null);
  const [processingStatus, setProcessingStatus] = useState<string>("ready_to_record");
  const [processingError, setProcessingError] = useState<string | null>(null);
  const [slideTranscripts, setSlideTranscripts] = useState<SlideTranscriptItem[] | null>(null);
  const [isRetryingProcessing, setIsRetryingProcessing] = useState<boolean>(false);
  const [playbackAudioUrl, setPlaybackAudioUrl] = useState<string | null>(null);

  const slideUrlsRef = useRef<Record<number, string>>({});
  const inFlightRef = useRef<Set<number>>(new Set());
  const playbackUrlRef = useRef<string | null>(null);
  const pendingUrlRef = useRef<string | null>(null);

  const slides = session?.presentation?.slides ?? [];
  const totalSlides = session?.presentation?.total_slides ?? slides.length;
  const currentSlide =
    slides.find((s) => s.slide_index === currentSlideIndex) ?? slides[0] ?? null;

  useEffect(() => {
    if (!sessionId || isNaN(sessionId)) return;
    let cancelled = false;

    const loadSession = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const detail = await practiceService.getPracticeSessionDetail(sessionId);
        if (cancelled) return;
        if (!detail.presentation || detail.presentation.slides.length === 0) {
          setError("Phiên luyện tập này chưa có bộ slide trình chiếu.");
          return;
        }
        setSession(detail);
        setCurrentSlideIndex(detail.presentation.slides[0].slide_index);
        setProcessingStatus(detail.presentation.processing_status || "ready_to_record");
        setProcessingError(detail.presentation.error_message ?? null);
        if (detail.presentation.timing_metrics) {
          setTimingMetrics(detail.presentation.timing_metrics);
        }
        if (detail.presentation.slide_transcripts) {
          setSlideTranscripts(detail.presentation.slide_transcripts);
        }
        if (detail.presentation.audio_status === "active") {
          try {
            const url = await practiceService.fetchPresentationAudioUrl(sessionId);
            if (!cancelled) {
              if (playbackUrlRef.current) URL.revokeObjectURL(playbackUrlRef.current);
              playbackUrlRef.current = url;
              setPlaybackAudioUrl(url);
            } else {
              URL.revokeObjectURL(url);
            }
          } catch {
            // Non-blocking: timing metrics still render even if audio fetch fails
          }
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Không thể tải phòng thuyết trình."
          );
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void loadSession();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  // Load current slide and preload adjacent slides for instant navigation
  useEffect(() => {
    if (!session || !sessionId || totalSlides === 0) return;
    let cancelled = false;

    const loadSlide = async (idx: number) => {
      if (idx < 1 || idx > totalSlides || slideUrlsRef.current[idx] || inFlightRef.current.has(idx)) {
        return;
      }
      inFlightRef.current.add(idx);
      try {
        const url = await practiceService.fetchSlideImageUrl(sessionId, idx);
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        slideUrlsRef.current[idx] = url;
        setSlideUrls((prev) => ({ ...prev, [idx]: url }));
      } catch {
        // Handled cleanly by image loading placeholder
      } finally {
        inFlightRef.current.delete(idx);
      }
    };

    void loadSlide(currentSlideIndex);
    void loadSlide(currentSlideIndex + 1);
    void loadSlide(currentSlideIndex - 1);

    return () => {
      cancelled = true;
    };
  }, [session, sessionId, currentSlideIndex, totalSlides]);

  // Poll backend truthfully while Mode B background pipeline (Whisper STT / alignment) is running
  useEffect(() => {
    const isActiveJob =
      processingStatus === "queued" ||
      processingStatus === "transcribing" ||
      processingStatus === "evaluating";
    if (!sessionId || !isActiveJob) return;

    let cancelled = false;
    const poll = async () => {
      try {
        const detail = await practiceService.getPracticeSessionDetail(sessionId);
        if (cancelled || !detail.presentation) return;
        const pres = detail.presentation;
        setProcessingStatus(pres.processing_status || "ready_to_record");
        setProcessingError(pres.error_message ?? null);
        if (pres.timing_metrics) {
          setTimingMetrics(pres.timing_metrics);
        }
        if (pres.slide_transcripts) {
          setSlideTranscripts(pres.slide_transcripts);
        }
        if (pres.processing_status === "completed") {
          toast.success("Đã gỡ băng và ghép lời nói theo từng slide hoàn tất!");
        }
      } catch {
        // Silent retry on next tick
      }
    };

    const timer = setInterval(() => {
      void poll();
    }, 3000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [sessionId, processingStatus]);

  useUnloadWarning(recorder.isRecording || isSubmitting || pendingSubmission !== null);

  // Clean up object URLs on unmount
  useEffect(() => {
    const map = slideUrlsRef.current;
    return () => {
      Object.values(map).forEach((url) => URL.revokeObjectURL(url));
      if (playbackUrlRef.current) URL.revokeObjectURL(playbackUrlRef.current);
      if (pendingUrlRef.current) URL.revokeObjectURL(pendingUrlRef.current);
    };
  }, []);

  const navigateToSlide = useCallback(
    (targetIdx: number) => {
      const clamped = Math.max(1, Math.min(totalSlides || 1, targetIdx));
      if (clamped === currentSlideIndex) return;
      setCurrentSlideIndex(clamped);

      if (recorder.isRecording) {
        const elapsedMs = recorder.getElapsedMs();
        slideEventsRef.current.push({
          slide_index: clamped,
          elapsed_ms: elapsedMs,
          event_type: "slide_change",
        });
        setRecordedEventCount(slideEventsRef.current.length);
      }
    },
    [currentSlideIndex, totalSlides, recorder]
  );

  const goPrev = useCallback(() => {
    navigateToSlide(currentSlideIndex - 1);
  }, [navigateToSlide, currentSlideIndex]);

  const goNext = useCallback(() => {
    navigateToSlide(currentSlideIndex + 1);
  }, [navigateToSlide, currentSlideIndex]);

  // Keyboard arrow navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goNext();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goPrev, goNext]);

  const uploadSubmission = useCallback(
    async (blob: Blob, events: SlideEventInput[], durationSec: number) => {
      setIsSubmitting(true);
      setSubmitError(null);
      const toastId = toast.loading("Đang tải bản thu thuyết trình lên máy chủ...");
      try {
        const res = await practiceService.submitPresentationRecording(
          sessionId,
          blob,
          events,
          durationSec
        );
        toast.dismiss(toastId);
        setTimingMetrics(res.timing_metrics);
        setProcessingStatus(res.processing_status || "queued");
        setProcessingError(null);
        setSlideTranscripts(null);

        // Keep local audio playback immediate without an extra download round-trip
        if (playbackUrlRef.current) URL.revokeObjectURL(playbackUrlRef.current);
        const freshUrl = URL.createObjectURL(blob);
        playbackUrlRef.current = freshUrl;
        setPlaybackAudioUrl(freshUrl);

        if (pendingUrlRef.current) {
          URL.revokeObjectURL(pendingUrlRef.current);
          pendingUrlRef.current = null;
        }
        setPendingSubmission(null);
        toast.success(
          `Đã lưu bản thu (${formatSecondsText(res.duration_seconds)}, ${res.events_saved} mốc slide)!`
        );
      } catch (err: unknown) {
        toast.dismiss(toastId);
        const msg =
          err instanceof Error
            ? err.message
            : "Tải bản thu thất bại. Bản ghi vẫn được giữ an toàn để bạn gửi lại.";
        setSubmitError(msg);
        toast.error(msg);

        // Preserve recording in browser memory so student can retry upload without re-recording
        if (!pendingUrlRef.current) {
          pendingUrlRef.current = URL.createObjectURL(blob);
        }
        setPendingSubmission({
          blob,
          events,
          durationSeconds: durationSec,
          localAudioUrl: pendingUrlRef.current,
        });
      } finally {
        setIsSubmitting(false);
      }
    },
    [sessionId]
  );

  const handleStartPresentation = async () => {
    const isCurrentlyProcessingBg =
      processingStatus === "queued" ||
      processingStatus === "transcribing" ||
      processingStatus === "evaluating";
    if (isSubmitting || isCurrentlyProcessingBg) {
      toast.info(
        "Bản thu trước đó đang được xử lý nền. Vui lòng đợi hoàn tất trước khi thu lại."
      );
      return;
    }

    setSubmitError(null);
    if (pendingUrlRef.current) {
      URL.revokeObjectURL(pendingUrlRef.current);
      pendingUrlRef.current = null;
    }
    setPendingSubmission(null);
    slideEventsRef.current = [];
    setRecordedEventCount(0);

    const started = await recorder.startRecording({
      audioBitsPerSecond: PRESENTATION_AUDIO_BITRATE,
    });
    if (!started) return;

    // Immediately anchor t=0 at the slide currently displayed when MediaRecorder truly starts
    slideEventsRef.current = [
      {
        slide_index: currentSlideIndex,
        elapsed_ms: 0,
        event_type: "slide_change",
      },
    ];
    setRecordedEventCount(1);
    toast.info(`Đã bắt đầu thu âm tại Slide ${currentSlideIndex}.`);
  };

  const handleFinishPresentation = async () => {
    const finalElapsedMs = recorder.getElapsedMs();
    const durationSec = Math.max(1, Number((finalElapsedMs / 1000).toFixed(2)));
    const eventsSnapshot =
      slideEventsRef.current.length > 0
        ? [...slideEventsRef.current]
        : [{ slide_index: currentSlideIndex, elapsed_ms: 0, event_type: "slide_change" }];

    // Wait for MediaRecorder.onstop to flush all audio chunks before uploading
    const finalBlob = await recorder.stopRecordingAsync();
    if (!finalBlob || finalBlob.size < 100) {
      const msg = "Không thu được dữ liệu âm thanh hợp lệ. Vui lòng thử thu lại.";
      setSubmitError(msg);
      toast.error(msg);
      return;
    }

    await uploadSubmission(finalBlob, eventsSnapshot, durationSec);
  };

  const handleRetryUpload = async () => {
    const isCurrentlyProcessingBg =
      processingStatus === "queued" ||
      processingStatus === "transcribing" ||
      processingStatus === "evaluating";
    if (!pendingSubmission || isSubmitting || isCurrentlyProcessingBg) return;
    await uploadSubmission(
      pendingSubmission.blob,
      pendingSubmission.events,
      pendingSubmission.durationSeconds
    );
  };

  const handleRetryProcessing = async () => {
    const isCurrentlyProcessingBg =
      processingStatus === "queued" ||
      processingStatus === "transcribing" ||
      processingStatus === "evaluating";
    if (isRetryingProcessing || isCurrentlyProcessingBg) return;
    setIsRetryingProcessing(true);
    setProcessingError(null);
    try {
      const res = await practiceService.retryPresentationProcessing(sessionId);
      setProcessingStatus(res.processing_status || "queued");
      toast.info(res.message);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Không thể chạy lại xử lý nền.";
      setProcessingError(msg);
      toast.error(msg);
    } finally {
      setIsRetryingProcessing(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex flex-col items-center justify-center gap-3 text-[#706B63]">
        <Loader2 className="w-7 h-7 animate-spin text-[#D97757]" />
        <p className="text-sm">Đang tải bộ slide thuyết trình...</p>
      </div>
    );
  }

  if (error || !session || !session.presentation) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-3xl border border-[#EAE4D9] p-8 text-center shadow-xs">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <h2 className="font-serif text-xl text-[#1F1E1D] mb-2">
            Không thể mở phòng thuyết trình
          </h2>
          <p className="text-sm text-[#706B63] mb-6">
            {error || "Dữ liệu bộ slide không khả dụng."}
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

  const activeImageUrl = slideUrls[currentSlideIndex];
  const isProcessingBg =
    processingStatus === "queued" ||
    processingStatus === "transcribing" ||
    processingStatus === "evaluating";
  const currentSlideTranscript =
    slideTranscripts?.find((st) => st.slide_index === currentSlideIndex) ?? null;

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex flex-col">
      {/* Minimalist Top Bar */}
      <header className="bg-white border-b border-[#EAE4D9] px-4 sm:px-8 py-3 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <BackLink
              href="/dashboard"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#EAE4D9] text-xs sm:text-sm text-[#5C564E] hover:bg-[#FAF7F2] shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Bảng điều khiển</span>
            </BackLink>
            <div className="flex items-center gap-2 min-w-0">
              <Presentation className="w-4 h-4 text-[#D97757] shrink-0" />
              <h1 className="text-sm sm:text-base font-medium text-[#1F1E1D] truncate">
                Phiên #{session.session_number ?? session.id} ·{" "}
                {session.presentation.document_filename}
              </h1>
            </div>
          </div>

          {/* Right Controls: Live Recording Status + Slide Counter */}
          <div className="flex items-center gap-2.5 shrink-0">
            {recorder.isRecording ? (
              <>
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm font-medium tabular-nums">
                  <span className="w-2 h-2 rounded-full bg-rose-600 animate-pulse" />
                  <span>{recorder.formatDuration(recorder.duration)}</span>
                  <span className="w-10 h-1.5 bg-rose-200 rounded-full overflow-hidden hidden sm:inline-block">
                    <span
                      className="block h-full bg-rose-500 transition-all duration-75"
                      style={{ width: `${Math.max(8, Math.round(recorder.audioLevel * 100))}%` }}
                    />
                  </span>
                </div>
                <button
                  onClick={() => void handleFinishPresentation()}
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Kết thúc & gửi bài</span>
                </button>
              </>
            ) : (
              <button
                onClick={() => void handleStartPresentation()}
                disabled={isSubmitting || isProcessingBg}
                title={
                  isProcessingBg
                    ? "Bản thu trước đang được xử lý, vui lòng đợi hoàn tất trước khi thu lại."
                    : undefined
                }
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#D97757] hover:bg-[#C86B4D] text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang gửi...</span>
                  </>
                ) : isProcessingBg ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang xử lý bản thu...</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5" />
                    <span>{timingMetrics ? "Thu lại buổi thuyết trình" : "Bắt đầu thuyết trình"}</span>
                  </>
                )}
              </button>
            )}

            <span className="px-3 py-1.5 rounded-full bg-[#1F1E1D] text-white text-xs sm:text-sm font-medium tabular-nums">
              {currentSlideIndex} / {totalSlides}
            </span>
          </div>
        </div>
      </header>

      {/* Main Slide Stage */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-5 flex flex-col items-center gap-4">
        {/* Mic error or Retry Upload Banner (keeps recording safe on upload failure!) */}
        {(recorder.error || submitError) && (
          <div className="w-full p-4 rounded-2xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs sm:text-sm text-rose-800">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{recorder.error || submitError}</span>
            </div>
            {pendingSubmission && (
              <button
                onClick={() => void handleRetryUpload()}
                disabled={isSubmitting || isProcessingBg}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium cursor-pointer shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Gửi lại bản thu ({(pendingSubmission.blob.size / (1024 * 1024)).toFixed(1)} MB)</span>
              </button>
            )}
          </div>
        )}

        {/* 16:9 Slide Canvas */}
        <div className="w-full aspect-video max-h-[68vh] bg-white rounded-3xl border border-[#EAE4D9] shadow-sm overflow-hidden flex items-center justify-center relative">
          {currentSlide && !currentSlide.has_text && (
            <span className="absolute top-3 right-3 z-10 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs bg-white/90 backdrop-blur-xs border border-[#E0D9CE] text-[#5C564E]">
              <ImageIcon className="w-3.5 h-3.5 text-[#D97757]" />
              <span>Slide hình ảnh / sơ đồ</span>
            </span>
          )}
          {activeImageUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={activeImageUrl}
              alt={`Slide ${currentSlideIndex}`}
              className="w-full h-full object-contain bg-white select-none"
            />
          ) : (
            <div className="flex flex-col items-center gap-2 text-[#706B63]">
              <Loader2 className="w-7 h-7 animate-spin text-[#D97757]" />
              <span className="text-xs">Đang hiển thị slide {currentSlideIndex}...</span>
            </div>
          )}
        </div>

        {/* Navigation Bar */}
        <div className="w-full flex flex-col sm:flex-row items-center justify-between gap-4 bg-white rounded-2xl border border-[#EAE4D9] px-4 py-3 shadow-2xs">
          <button
            onClick={goPrev}
            disabled={currentSlideIndex <= 1}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl border border-[#DDD5C9] bg-[#FAF8F5] hover:bg-[#F3ECE1] text-sm font-medium text-[#1F1E1D] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed w-full sm:w-auto"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Slide trước</span>
          </button>

          <div className="flex flex-col items-center gap-1.5">
            <div className="flex items-center justify-center gap-1.5 flex-wrap max-w-2xl">
              {slides.map((s) => {
                const isActive = s.slide_index === currentSlideIndex;
                return (
                  <button
                    key={s.slide_index}
                    onClick={() => navigateToSlide(s.slide_index)}
                    title={
                      s.title
                        ? `Slide ${s.slide_index}: ${s.title}`
                        : s.has_text
                        ? `Slide ${s.slide_index}`
                        : `Slide ${s.slide_index} (chỉ có hình ảnh/sơ đồ)`
                    }
                    className={`min-w-8 h-8 px-2 rounded-lg text-xs font-medium transition-all cursor-pointer tabular-nums ${
                      isActive
                        ? "bg-[#D97757] text-white shadow-2xs"
                        : "bg-[#FAF8F5] text-[#5C564E] border border-[#EAE4D9] hover:border-[#D97757]"
                    }`}
                  >
                    {s.slide_index}
                  </button>
                );
              })}
            </div>
            {recorder.isRecording && (
              <span className="text-[11px] text-[#706B63]">
                Đã ghi {recordedEventCount} mốc chuyển slide · Dùng phím ← / → để chuyển nhanh
              </span>
            )}
          </div>

          <button
            onClick={goNext}
            disabled={currentSlideIndex >= totalSlides}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#D97757] hover:bg-[#C86B4D] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed w-full sm:w-auto"
          >
            <span>Slide sau</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Instant Timing Summary & Audio Playback (rendered immediately after submission!) */}
        {timingMetrics && (
          <section className="w-full bg-white rounded-3xl border border-[#EAE4D9] p-5 sm:p-6 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#F0EBE1]">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <div>
                  <h2 className="font-serif text-lg text-[#1F1E1D]">
                    Thống kê thời gian thuyết trình
                  </h2>
                  <p className="text-xs text-[#706B63]">
                    Tổng {formatSecondsText(timingMetrics.total_duration_seconds)} ·{" "}
                    {timingMetrics.visited_slides_count}/{timingMetrics.total_slides} slide đã trình bày ·{" "}
                    {timingMetrics.total_visits} lượt hiển thị
                    {timingMetrics.skipped_slides.length > 0
                      ? ` · Bỏ qua slide ${timingMetrics.skipped_slides.join(", ")}`
                      : ""}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                {playbackAudioUrl && (
                  <div className="flex items-center gap-2 bg-[#FAF8F5] border border-[#EAE4D9] rounded-xl px-3 py-1.5">
                    <Volume2 className="w-4 h-4 text-[#D97757] shrink-0" />
                    <audio controls src={playbackAudioUrl} className="h-8 max-w-[240px]" />
                  </div>
                )}
                <Link
                  href={`/practice/${sessionId}/present/report`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D97757] hover:bg-[#C86B4D] text-white text-xs sm:text-sm font-medium transition-colors shrink-0"
                >
                  <span>Xem báo cáo chi tiết</span>
                  <ChevronRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {/* Per-slide aggregated timing */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {timingMetrics.per_slide.map((item) => (
                <button
                  key={item.slide_index}
                  onClick={() => navigateToSlide(item.slide_index)}
                  className={`text-left p-3 rounded-2xl border transition-colors cursor-pointer ${
                    item.skipped
                      ? "bg-stone-50 border-stone-200 text-stone-500"
                      : "bg-[#FAF8F5] border-[#EAE4D9] hover:border-[#D97757]"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-medium mb-1">
                    <span className="text-[#1F1E1D]">Slide {item.slide_index}</span>
                    {item.revisit_count > 0 && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                        {item.visit_count} lượt
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 text-sm font-semibold text-[#D97757] tabular-nums">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{item.skipped ? "Bỏ qua" : formatSecondsText(item.total_duration_seconds)}</span>
                  </div>
                </button>
              ))}
            </div>

            {/* Chronological visits log (preserves every revisit separately) */}
            {timingMetrics.visits.length > 0 && (
              <div className="pt-2">
                <p className="text-xs font-medium text-[#5C564E] mb-2">
                  Diễn tiến các lượt trình chiếu:
                </p>
                <div className="flex flex-wrap gap-2">
                  {timingMetrics.visits.map((v) => (
                    <span
                      key={v.visit_index}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs bg-[#FAF7F2] border border-[#E0D9CE] text-[#5C564E] tabular-nums"
                    >
                      <strong className="text-[#1F1E1D]">Lượt {v.visit_index}:</strong>
                      <span>Slide {v.slide_index}</span>
                      <span className="text-[#706B63]">
                        ({formatMs(v.start_ms)}–{formatMs(v.end_ms)} · {formatSecondsText(v.duration_seconds)})
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Honest Background STT / Alignment Status or Per-Slide Transcript */}
            {isProcessingBg && (
              <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200 flex items-center gap-2.5 text-xs sm:text-sm text-amber-900">
                <Loader2 className="w-4 h-4 animate-spin text-amber-700 shrink-0" />
                <span>
                  {PRESENTATION_STATUS_LABELS[processingStatus] ||
                    "Đang xử lý bài thuyết trình..."}
                </span>
              </div>
            )}

            {processingStatus === "failed" && (
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2 text-xs sm:text-sm text-rose-800">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>
                    Xử lý gỡ băng/phân tích gặp lỗi: {processingError || "Lỗi không xác định"}. Bản thu đã được giữ an toàn trên máy chủ.
                  </span>
                </div>
                <button
                  onClick={() => void handleRetryProcessing()}
                  disabled={isRetryingProcessing || isProcessingBg}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium cursor-pointer shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{isRetryingProcessing ? "Đang xếp hàng..." : "Chạy lại xử lý"}</span>
                </button>
              </div>
            )}

            {currentSlideTranscript && (
              <div className="pt-3 border-t border-[#F0EBE1] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-[#1F1E1D]">
                    <FileText className="w-4 h-4 text-[#D97757]" />
                    <span>
                      Lời thuyết trình đã ghép cho Slide {currentSlideTranscript.slide_index}
                    </span>
                  </div>
                  <span className="text-xs text-[#706B63] tabular-nums">
                    {currentSlideTranscript.word_count} từ
                  </span>
                </div>

                {currentSlideTranscript.skipped ? (
                  <p className="text-xs text-[#706B63] italic">
                    Slide này không được trình chiếu trong buổi thuyết trình.
                  </p>
                ) : currentSlideTranscript.visits.length === 0 || !currentSlideTranscript.full_text ? (
                  <p className="text-xs text-[#706B63] italic">
                    Không ghi nhận lời nói rõ ràng trong khoảng thời gian hiển thị Slide{" "}
                    {currentSlideTranscript.slide_index}.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {currentSlideTranscript.visits.map((v) => (
                      <div
                        key={v.visit_index}
                        className="p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#EAE4D9] text-xs sm:text-sm text-[#3A3733] leading-relaxed"
                      >
                        <div className="text-[11px] font-medium text-[#706B63] mb-1 tabular-nums">
                          Lượt {v.visit_index} ({formatMs(v.start_ms)}–{formatMs(v.end_ms)})
                        </div>
                        <p>{v.text || "(Không có lời nói trong lượt này)"}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

export default function PresentationPracticePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-[#D97757]" />
        </div>
      }
    >
      <PresentationRoomContent />
    </Suspense>
  );
}
