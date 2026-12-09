"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  AlertCircle,
  AlertTriangle,
  BookOpen,
  Calendar,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Layers,
  Loader2,
  MessageSquare,
  Mic,
  Play,
  ArrowRight,
  User,
} from "lucide-react";
import { toast } from "sonner";
import Header from "@/components/Header";
import LearningProgressChart from "@/components/practice/LearningProgressChart";
import ScrollReveal from "@/components/ScrollReveal";
import { useAuth } from "@/context/AuthContext";
import {
  getCachedData,
  markBackRestoreTarget,
  setCachedData,
} from "@/lib/pageStateCache";
import {
  projectService,
  Project,
  STATUS_CONFIG,
  ProjectStatus,
} from "@/services/projectService";
import {
  documentService,
  DocumentItem,
  DOC_STATUS_MAP,
} from "@/services/documentService";
import {
  knowledgeProfileService,
  KnowledgeProfileResponse,
} from "@/services/knowledgeProfileService";
import {
  practiceService,
  PracticeSessionListItem,
  ProjectProgressCurveResponse,
} from "@/services/practiceService";
import { formatVnDateTime } from "@/lib/dateUtils";

function formatDateTime(dateStr: string): string {
  return formatVnDateTime(dateStr);
}

function LecturerProjectDetailContent() {
  const params = useParams();
  const router = useRouter();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();

  const rawId = Array.isArray(params?.projectId)
    ? params.projectId[0]
    : params?.projectId;
  const projectId = rawId ? parseInt(rawId, 10) : NaN;
  const cacheKey = Number.isFinite(projectId)
    ? `lecturer_project:${projectId}`
    : "";
  const initialCache = cacheKey
    ? getCachedData<{
        project: Project;
        documents: DocumentItem[];
        profile: KnowledgeProfileResponse | null;
        sessions: PracticeSessionListItem[];
        progressCurve: ProjectProgressCurveResponse | null;
      }>(cacheKey)
    : null;

  const [project, setProject] = useState<Project | null>(
    () => initialCache?.project ?? null
  );
  const [documents, setDocuments] = useState<DocumentItem[]>(
    () => initialCache?.documents ?? []
  );
  const [profile, setProfile] = useState<KnowledgeProfileResponse | null>(
    () => initialCache?.profile ?? null
  );
  const [sessions, setSessions] = useState<PracticeSessionListItem[]>(
    () => initialCache?.sessions ?? []
  );
  const [progressCurve, setProgressCurve] =
    useState<ProjectProgressCurveResponse | null>(
      () => initialCache?.progressCurve ?? null
    );
  const [error, setError] = useState<string | null>(null);
  const [loadedProjectId, setLoadedProjectId] = useState<number | null>(
    () => (initialCache && Number.isFinite(projectId) ? projectId : null)
  );
  const [downloadingDocId, setDownloadingDocId] = useState<number | null>(null);

  // Redirect unauthenticated or non-lecturer users
  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }
    if (user && user.role === "student") {
      router.push("/dashboard");
    }
  }, [authLoading, isAuthenticated, user, router]);

  useEffect(() => {
    if (authLoading || !isAuthenticated || !user || user.role === "student") {
      return;
    }
    if (!Number.isFinite(projectId)) return;

    let cancelled = false;

    const loadAll = async () => {
      try {
        const proj = await projectService.getProjectById(projectId);
        if (cancelled) return;
        setProject(proj);
        setError(null);

        const [docsRes, kpRes, sessRes, curveRes] = await Promise.allSettled([
          documentService.getDocuments(projectId),
          knowledgeProfileService.getKnowledgeProfile(projectId),
          practiceService.listPracticeSessions(projectId),
          practiceService.getProjectProgressCurve(projectId),
        ]);

        if (cancelled) return;

        const nextDocs =
          docsRes.status === "fulfilled" ? docsRes.value.documents : [];
        const nextProfile = kpRes.status === "fulfilled" ? kpRes.value : null;
        const nextSessions =
          sessRes.status === "fulfilled" ? sessRes.value : [];
        const nextCurve =
          curveRes.status === "fulfilled" ? curveRes.value : null;

        setDocuments(nextDocs);
        setProfile(nextProfile);
        setSessions(nextSessions);
        setProgressCurve(nextCurve);
        setCachedData(`lecturer_project:${projectId}`, {
          project: proj,
          documents: nextDocs,
          profile: nextProfile,
          sessions: nextSessions,
          progressCurve: nextCurve,
        });
      } catch (err: unknown) {
        if (!cancelled) {
          setProject(null);
          setError(
            err instanceof Error
              ? err.message
              : "Không thể truy cập đề tài sinh viên này."
          );
        }
      } finally {
        if (!cancelled) {
          setLoadedProjectId(projectId);
        }
      }
    };

    void loadAll();
    return () => {
      cancelled = true;
    };
  }, [authLoading, isAuthenticated, user, projectId]);

  const handleDocumentAction = async (
    doc: DocumentItem,
    openInNewTab: boolean
  ) => {
    setDownloadingDocId(doc.id);
    try {
      await documentService.downloadDocument(
        doc.project_id,
        doc.id,
        doc.original_filename,
        openInNewTab
      );
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Không thể mở hoặc tải tài liệu."
      );
    } finally {
      setDownloadingDocId(null);
    }
  };

  const isLoading =
    authLoading ||
    (Number.isFinite(projectId) &&
      isAuthenticated &&
      user?.role !== "student" &&
      loadedProjectId !== projectId);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F6F1E8] flex flex-col">
        <Header />
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-[#706B63]">
          <Loader2 className="w-7 h-7 animate-spin text-[#D97757]" />
          <p className="text-sm">Đang tải hồ sơ đề tài sinh viên...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !user || user.role === "student") {
    return null;
  }

  if (!Number.isFinite(projectId) || error || !project) {
    return (
      <div className="min-h-screen bg-[#F6F1E8] flex flex-col">
        <Header />
        <main className="flex-1 max-w-xl w-full mx-auto px-4 py-16 text-center">
          <div className="bg-white rounded-3xl border border-[#EAE4D9] p-8 shadow-xs">
            <AlertCircle className="w-8 h-8 text-rose-600 mx-auto mb-3" />
            <h1 className="font-serif text-2xl text-[#1F1E1D] font-normal mb-2">
              Không thể mở hồ sơ đề tài
            </h1>
            <p className="text-sm text-[#706B63] mb-6">
              {error || "Đề tài không tồn tại hoặc không thuộc quyền hướng dẫn của bạn."}
            </p>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1F1E1D] text-white text-sm font-medium hover:bg-[#343330] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Quay lại danh sách sinh viên</span>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const statusCfg =
    STATUS_CONFIG[project.status as ProjectStatus] ?? STATUS_CONFIG.PLANNING;
  const kpData =
    profile?.status === "ready" ? profile.profile_data ?? null : null;

  return (
    <div className="min-h-screen bg-[#F6F1E8] text-[#1F1E1D] flex flex-col">
      <Header />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Back Breadcrumb */}
        <div>
          <Link
            href="/dashboard"
            scroll={false}
            onClick={() => markBackRestoreTarget("/dashboard")}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#5C564E] hover:text-[#D97757] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại danh sách sinh viên hướng dẫn</span>
          </Link>
        </div>

        {/* 1. Student & Project Header */}
        <ScrollReveal delay={0}>
        <section className="bg-white rounded-3xl border border-[#EAE4D9] p-6 sm:p-8 shadow-xs">
          <div className="flex flex-wrap items-center gap-2.5 mb-3">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full border ${statusCfg.bg} ${statusCfg.color} ${statusCfg.border}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${statusCfg.dot}`} />
              {statusCfg.label}
            </span>
            {project.topic && (
              <span className="text-xs px-3 py-1 rounded-full bg-[#FAF8F5] border border-[#EAE4D9] text-[#5C564E]">
                {project.topic}
              </span>
            )}
            {project.academic_year && (
              <span className="text-xs px-3 py-1 rounded-full bg-[#FAF8F5] border border-[#EAE4D9] text-[#5C564E]">
                Niên khóa {project.academic_year}
              </span>
            )}
          </div>

          <h1 className="font-serif text-2xl sm:text-3xl text-[#1F1E1D] font-normal leading-snug">
            {project.title}
          </h1>

          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm text-[#5C564E]">
            <span className="inline-flex items-center gap-1.5">
              <User className="w-4 h-4 text-[#D97757]" />
              <span>
                Sinh viên:{" "}
                <strong className="text-[#1F1E1D]">
                  {project.student_name || `Sinh viên #${project.student_id}`}
                </strong>
              </span>
              {project.student_email && (
                <span className="text-[#706B63]">({project.student_email})</span>
              )}
            </span>
          </div>

          {project.description && (
            <p className="mt-4 pt-4 border-t border-[#F0EBE1] text-sm text-[#5C564E] leading-relaxed">
              {project.description}
            </p>
          )}
        </section>
        </ScrollReveal>

        {/* 2. Uploaded Documents (Read-only + Authenticated View/Download) */}
        <ScrollReveal delay={60}>
        <section className="bg-white rounded-3xl border border-[#EAE4D9] p-6 sm:p-8 shadow-xs">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#F0EBE1]">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#D97757] mb-1">
                <FileText className="w-4 h-4" />
                <span>Tài liệu đồ án</span>
              </div>
              <h2 className="font-serif text-xl text-[#1F1E1D] font-normal">
                Tệp sinh viên đã tải lên ({documents.length})
              </h2>
            </div>
          </div>

          {documents.length === 0 ? (
            <p className="pt-5 text-sm text-[#706B63]">
              Sinh viên chưa tải lên tài liệu nào cho đề tài này.
            </p>
          ) : (
            <div className="pt-4 space-y-2.5">
              {documents.map((doc) => {
                const st =
                  DOC_STATUS_MAP[doc.processing_status] ?? DOC_STATUS_MAP.uploaded;
                const isPdf =
                  doc.mime_type === "application/pdf" ||
                  doc.original_filename.toLowerCase().endsWith(".pdf");
                const isBusy = downloadingDocId === doc.id;

                return (
                  <div
                    key={doc.id}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border ${
                      doc.is_archived
                        ? "bg-[#FAF8F5]/60 border-[#EAE4D9]/80 opacity-80"
                        : "bg-[#FAF8F5] border-[#EAE4D9]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium text-[#1F1E1D] break-all">
                          {doc.original_filename}
                        </span>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-white border border-[#DDD5C9] text-[#5C564E]">
                          v{doc.version}
                        </span>
                        {!doc.is_archived ? (
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#D97757]/10 text-[#C86B4D]">
                            Bản hiện hành
                          </span>
                        ) : (
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#EFE9DF] text-[#706B63]">
                            Lưu trữ
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border ${st.bg} ${st.color} ${st.border}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                          {st.label}
                        </span>
                      </div>
                      <p className="text-xs text-[#706B63] mt-1">
                        {doc.file_size_formatted} • Tải lên lúc{" "}
                        {formatDateTime(doc.created_at)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isPdf && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDocumentAction(doc, true)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#DDD5C9] hover:border-[#D97757] text-xs font-medium text-[#1F1E1D] transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D97757]" />
                          ) : (
                            <ExternalLink className="w-3.5 h-3.5 text-[#D97757]" />
                          )}
                          <span>Xem PDF</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDocumentAction(doc, false)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#DDD5C9] hover:border-[#D97757] text-xs font-medium text-[#1F1E1D] transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D97757]" />
                        ) : (
                          <Download className="w-3.5 h-3.5 text-[#D97757]" />
                        )}
                        <span>Tải xuống</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
        </ScrollReveal>

        {/* 3. Compact Read-only Knowledge Profile Summary */}
        <ScrollReveal delay={60}>
        <section className="bg-white rounded-3xl border border-[#EAE4D9] p-6 sm:p-8 shadow-xs">
          <div className="pb-4 border-b border-[#F0EBE1]">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#D97757] mb-1">
              <BookOpen className="w-4 h-4" />
              <span>Hồ sơ Tri thức</span>
            </div>
            <h2 className="font-serif text-xl text-[#1F1E1D] font-normal">
              Tóm tắt nội dung &amp; Điểm cần lưu ý khi bảo vệ
            </h2>
          </div>

          {!kpData ? (
            <p className="pt-5 text-sm text-[#706B63]">
              Chưa có Hồ sơ Tri thức sẵn sàng (hệ thống tự động tổng hợp sau khi tài liệu của sinh viên được xử lý xong).
            </p>
          ) : (
            <div className="pt-5 space-y-5">
              {kpData.summary && (
                <p className="text-sm text-[#443E37] leading-relaxed bg-[#FAF8F5] border border-[#EAE4D9] rounded-2xl p-4">
                  {kpData.summary}
                </p>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-[#EAE4D9] bg-[#FAF8F5] p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#5C564E]">
                    Mục tiêu &amp; Phương pháp chính
                  </h3>
                  <ul className="space-y-1.5 text-xs sm:text-sm text-[#443E37] list-disc pl-4">
                    {(kpData.objectives ?? []).slice(0, 3).map((obj, idx) => (
                      <li key={`obj-${idx}`}>{obj}</li>
                    ))}
                    {(kpData.methodology_and_tech ?? [])
                      .slice(0, 3)
                      .map((m, idx) => (
                        <li key={`m-${idx}`}>{m}</li>
                      ))}
                  </ul>
                </div>

                <div className="rounded-2xl border border-amber-200/80 bg-amber-50/40 p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-amber-900 inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                    <span>Điểm yếu tiềm ẩn cần hỏi phản biện</span>
                  </h3>
                  {kpData.defense_weaknesses &&
                  kpData.defense_weaknesses.length > 0 ? (
                    <ul className="space-y-1.5 text-xs sm:text-sm text-[#443E37] list-disc pl-4">
                      {kpData.defense_weaknesses.map((w, idx) => (
                        <li key={`w-${idx}`}>{w}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-[#706B63]">
                      Chưa ghi nhận điểm yếu nổi bật.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
        </ScrollReveal>

        {/* 4. Progress Curve + Practice Sessions History */}
        <ScrollReveal delay={60}>
        <section className="bg-white rounded-3xl border border-[#EAE4D9] p-6 sm:p-8 shadow-xs">
          <div className="pb-5 border-b border-[#F0EBE1]">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#D97757] mb-1">
              <Mic className="w-4 h-4" />
              <span>Kết quả Luyện tập Bảo vệ</span>
            </div>
            <h2 className="font-serif text-xl text-[#1F1E1D] font-normal">
              Lịch sử phiên luyện tập &amp; Báo cáo đánh giá ({sessions.length})
            </h2>
          </div>

          <div className="pt-6">
            {sessions.length === 0 ? (
              <p className="text-sm text-[#706B63]">
                Sinh viên chưa thực hiện phiên luyện tập phản biện nào.
              </p>
            ) : (
              <>
                <LearningProgressChart curve={progressCurve} />

                <div className="space-y-3">
                  {sessions.map((s, idx) => {
                    const isPartialFailed = s.status === "partial_failed";
                    const isCompleted = s.status === "completed";
                    const progressPct =
                      s.total_questions > 0
                        ? Math.round(
                            (s.answered_questions / s.total_questions) * 100
                          )
                        : 0;

                    return (
                      <ScrollReveal key={s.id} delay={Math.min(idx % 5, 4) * 45}>
                      <div
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl border border-[#EAE4D9] bg-[#FAF8F5] hover:bg-white hover:border-[#D97757]/40 card-hover-lift"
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
                                  <span>Đã ghi chú</span>
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-4 mt-1.5 text-xs text-[#706B63] flex-wrap">
                              <span className="inline-flex items-center gap-1.5">
                                <Calendar className="w-3.5 h-3.5" />
                                {formatDateTime(s.started_at)}
                              </span>
                              {s.mode === "full_presentation" ? (
                                <span className="inline-flex items-center gap-1.5">
                                  <Layers className="w-3.5 h-3.5" />
                                  Thuyết trình Slide ({s.total_slides ?? 0} slide)
                                </span>
                              ) : (
                                <>
                                  <span className="inline-flex items-center gap-1.5">
                                    <Layers className="w-3.5 h-3.5" />
                                    {s.total_questions} câu hỏi
                                  </span>
                                  <span>
                                    Đã trả lời: {s.answered_questions}/{s.total_questions} ({progressPct}%)
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-end sm:shrink-0">
                          <Link
                            href={
                              s.mode === "full_presentation"
                                ? `/practice/${s.id}/present/report`
                                : `/practice/${s.id}/report`
                            }
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#DDD5C9] hover:border-[#D97757] text-[#1F1E1D] text-xs sm:text-sm font-medium transition-all group"
                          >
                            <span>Xem báo cáo &amp; Ghi chú</span>
                            <ArrowRight className="w-4 h-4 text-[#D97757] group-hover:translate-x-0.5 transition-transform" />
                          </Link>
                        </div>
                      </div>
                      </ScrollReveal>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </section>
        </ScrollReveal>
      </main>
    </div>
  );
}

export default function LecturerProjectDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F6F1E8] flex flex-col items-center justify-center gap-3 text-[#706B63]">
          <Loader2 className="w-7 h-7 animate-spin text-[#D97757]" />
          <p className="text-sm">Đang tải hồ sơ đề tài sinh viên...</p>
        </div>
      }
    >
      <LecturerProjectDetailContent />
    </Suspense>
  );
}

