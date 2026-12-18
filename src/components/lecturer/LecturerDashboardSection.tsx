"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  GraduationCap,
  FileText,
  Mic,
  ArrowRight,
  Loader2,
  TrendingUp,
  TrendingDown,
  MessageSquare,
  AlertCircle,
  ClipboardCheck,
} from "lucide-react";
import {
  lecturerService,
  LecturerProjectsResponse,
} from "@/services/lecturerService";
import { STATUS_CONFIG, ProjectStatus } from "@/services/projectService";
import { formatVnDateShort } from "@/lib/dateUtils";
import ScrollReveal from "@/components/ScrollReveal";
import { getCachedData, setCachedData } from "@/lib/pageStateCache";

interface LecturerDashboardSectionProps {
  lecturerName: string;
}

function getScorePillClass(score: number | null | undefined): string {
  if (score === null || score === undefined) {
    return "bg-[#FAF8F5] text-[#706B63] border-[#EAE4D9]";
  }
  if (score >= 8.0) return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (score >= 6.5) return "bg-amber-50 text-amber-800 border-amber-200";
  return "bg-rose-50 text-rose-700 border-rose-200";
}

function formatDateShort(dateStr: string | null | undefined): string {
  return formatVnDateShort(dateStr);
}

export default function LecturerDashboardSection({
  lecturerName,
}: LecturerDashboardSectionProps) {
  const cacheKey = `lecturer_overview:${lecturerName}`;
  const initialCache = getCachedData<LecturerProjectsResponse>(cacheKey);

  const [data, setData] = useState<LecturerProjectsResponse | null>(
    () => initialCache
  );
  const [error, setError] = useState<string | null>(null);
  const [isLoaded, setIsLoaded] = useState<boolean>(() => Boolean(initialCache));

  useEffect(() => {
    let cancelled = false;

    const loadOverview = async () => {
      try {
        const res = await lecturerService.getAssignedProjects();
        if (!cancelled) {
          setData(res);
          setCachedData(cacheKey, res);
          setError(null);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Không thể tải danh sách sinh viên được phân công."
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoaded(true);
        }
      }
    };

    void loadOverview();
    return () => {
      cancelled = true;
    };
  }, [cacheKey]);

  if (!isLoaded) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-3 text-[#706B63]">
        <Loader2 className="w-7 h-7 animate-spin text-[#D97757]" />
        <p className="text-sm">Đang tải danh sách đồ án hướng dẫn...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-xl mx-auto my-12 bg-white rounded-3xl border border-rose-200 p-8 text-center shadow-xs">
        <AlertCircle className="w-8 h-8 text-rose-600 mx-auto mb-3" />
        <h2 className="font-serif text-xl text-[#1F1E1D] mb-2 font-normal">
          Không thể tải dữ liệu giảng viên
        </h2>
        <p className="text-sm text-[#706B63]">{error}</p>
      </div>
    );
  }

  const projects = data?.projects ?? [];

  return (
    <div className="space-y-6">
      {/* Header + 3 compact KPI pills */}
      <ScrollReveal delay={0}>
      <div className="bg-white rounded-3xl border border-[#EAE4D9] p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#D97757] mb-1.5">
              <GraduationCap className="w-4 h-4" />
              <span>Không gian giảng viên hướng dẫn</span>
            </div>
            <h1 className="font-serif text-2xl sm:text-3xl text-[#1F1E1D] font-normal">
              Sinh viên &amp; đề tài phụ trách
            </h1>
            <p className="text-sm text-[#706B63] mt-1">
              Giảng viên:{" "}
              <span className="font-medium text-[#1F1E1D]">{lecturerName}</span>
            </p>
          </div>

          {data && data.total_projects > 0 && (
            <div className="flex items-center gap-3 flex-wrap">
              <div className="px-4 py-2.5 rounded-2xl bg-[#FAF8F5] border border-[#EAE4D9] min-w-[110px]">
                <p className="text-[11px] text-[#706B63]">Đề tài hướng dẫn</p>
                <p className="text-lg font-semibold text-[#1F1E1D] mt-0.5">
                  {data.total_projects}
                </p>
              </div>
              <div className="px-4 py-2.5 rounded-2xl bg-[#FAF8F5] border border-[#EAE4D9] min-w-[110px]">
                <p className="text-[11px] text-[#706B63]">Phiên luyện tập</p>
                <p className="text-lg font-semibold text-[#1F1E1D] mt-0.5">
                  {data.total_sessions}
                </p>
              </div>
              <div className="px-4 py-2.5 rounded-2xl bg-[#FAF8F5] border border-[#EAE4D9] min-w-[125px]">
                <p className="text-[11px] text-[#706B63]">Điểm TB gần nhất</p>
                <p className="text-lg font-semibold text-[#D97757] mt-0.5">
                  {data.average_latest_score !== null &&
                  data.average_latest_score !== undefined
                    ? `${data.average_latest_score.toFixed(1)}/10`
                    : "—"}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
      </ScrollReveal>

      {/* Assigned Projects List */}
      {projects.length === 0 ? (
        <div className="bg-white rounded-3xl border border-[#EAE4D9] p-10 text-center max-w-2xl mx-auto shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-[#FAF7F2] border border-[#DDD5C9] flex items-center justify-center text-[#D97757] mx-auto mb-4">
            <GraduationCap className="w-6 h-6" />
          </div>
          <h2 className="font-serif text-xl text-[#1F1E1D] font-normal mb-2">
            Chưa có sinh viên nào được phân công
          </h2>
          <p className="text-sm text-[#706B63] leading-relaxed">
            Khi sinh viên chọn Thầy/Cô làm giảng viên hướng dẫn trong phần khởi tạo đề tài, danh sách đồ án, tài liệu và báo cáo luyện tập sẽ hiển thị tại đây.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {projects.map((p, idx) => {
            const stCfg =
              STATUS_CONFIG[p.status as ProjectStatus] ?? STATUS_CONFIG.PLANNING;
            const hasScore =
              p.latest_score !== null && p.latest_score !== undefined;
            const delta = p.score_delta;

            return (
              <ScrollReveal key={p.project_id} delay={Math.min(idx % 5, 4) * 50}>
              <div
                className="bg-white rounded-3xl border border-[#EAE4D9] hover:border-[#D97757]/50 p-5 sm:p-6 shadow-2xs transition-colors"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                  {/* Left: Student & Project Identity + Key Metrics */}
                  <div className="space-y-2.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-sm font-semibold text-[#1F1E1D]">
                        {p.student_name}
                      </span>
                      {p.student_email && (
                        <span className="text-xs text-[#706B63]">
                          {p.student_email}
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${stCfg.bg} ${stCfg.color} ${stCfg.border}`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${stCfg.dot}`}
                        />
                        {stCfg.label}
                      </span>
                      {p.academic_year && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#FAF8F5] border border-[#EAE4D9] text-[#5C564E]">
                          {p.academic_year}
                        </span>
                      )}
                    </div>

                    <h2 className="font-serif text-lg sm:text-xl text-[#1F1E1D] font-normal leading-snug">
                      {p.title}
                    </h2>

                    <div className="flex items-center gap-x-4 gap-y-1.5 flex-wrap text-xs text-[#706B63] pt-0.5">
                      <span className="inline-flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-[#D97757]" />
                        {p.active_document_filename ? (
                          <span className="truncate max-w-[240px]">
                            {p.active_document_filename} ({p.documents_count})
                          </span>
                        ) : (
                          <span>Chưa nộp tài liệu</span>
                        )}
                      </span>

                      <span className="inline-flex items-center gap-1.5">
                        <Mic className="w-3.5 h-3.5 text-[#D97757]" />
                        <span>
                          {p.total_sessions} phiên ({p.evaluated_sessions} có điểm)
                        </span>
                      </span>

                      {p.latest_session_at && (
                        <span>
                          Gần nhất: {formatDateShort(p.latest_session_at)}
                        </span>
                      )}

                      {p.noted_sessions_count > 0 && (
                        <span className="inline-flex items-center gap-1 text-[#D97757] font-medium">
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>{p.noted_sessions_count} phiên đã ghi chú</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Right: Score Badge + Focused Actions */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-3 shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-[#F0EBE1]">
                    <div
                      className={`px-3.5 py-2 rounded-2xl border text-center min-w-[96px] ${getScorePillClass(
                        p.latest_score
                      )}`}
                    >
                      <p className="text-[10px] uppercase tracking-wider opacity-80">
                        Điểm gần nhất
                      </p>
                      <div className="flex items-center justify-center gap-1 mt-0.5">
                        <span className="text-base font-bold">
                          {hasScore ? `${p.latest_score?.toFixed(1)}` : "—"}
                        </span>
                        {hasScore && (
                          <span className="text-[11px] opacity-75">/10</span>
                        )}
                        {delta !== null && delta !== undefined && delta !== 0 && (
                          <span
                            className={`inline-flex items-center text-[11px] font-semibold ml-0.5 ${
                              delta > 0 ? "text-emerald-700" : "text-rose-700"
                            }`}
                          >
                            {delta > 0 ? (
                              <TrendingUp className="w-3 h-3 mr-0.5" />
                            ) : (
                              <TrendingDown className="w-3 h-3 mr-0.5" />
                            )}
                            {delta > 0 ? "+" : ""}
                            {delta.toFixed(1)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {p.latest_session_id && (
                        <Link
                          href={`/practice/${p.latest_session_id}/report`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C9] hover:border-[#D97757] text-[#1F1E1D] text-xs font-medium transition-colors"
                        >
                          <ClipboardCheck className="w-3.5 h-3.5 text-[#D97757]" />
                          <span>Báo cáo mới nhất</span>
                        </Link>
                      )}

                      <Link
                        href={`/lecturer/projects/${p.project_id}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1F1E1D] hover:bg-[#343330] text-white text-xs font-medium transition-colors group"
                      >
                        <span>Xem chi tiết</span>
                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
              </ScrollReveal>
            );
          })}
        </div>
      )}
    </div>
  );
}

