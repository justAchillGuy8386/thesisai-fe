"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { TrendingUp, TrendingDown, Minus, AlertCircle } from "lucide-react";
import {
  ProjectProgressCurveResponse,
  ProgressCurvePoint,
} from "@/services/practiceService";

interface LearningProgressChartProps {
  curve: ProjectProgressCurveResponse | null;
}

export default function LearningProgressChart({
  curve,
}: LearningProgressChartProps) {
  const router = useRouter();
  const [hoveredId, setHoveredId] = useState<number | null>(null);

  const evaluatedPoints = useMemo<ProgressCurvePoint[]>(() => {
    if (!curve?.points) return [];
    return curve.points.filter(
      (p) => p.avg_overall_score !== null && p.avg_overall_score !== undefined
    );
  }, [curve]);

  if (!curve || curve.evaluated_sessions < 1 || evaluatedPoints.length === 0) {
    return null;
  }

  // Chart geometry (responsive SVG viewBox)
  const width = 640;
  const height = 192;
  const padLeft = 36;
  const padRight = 24;
  const padTop = 24;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xFor = (idx: number, total: number) => {
    if (total <= 1) return padLeft + plotW / 2;
    return padLeft + (idx / (total - 1)) * plotW;
  };

  const yFor = (score: number) => {
    const clamped = Math.max(0, Math.min(10, score));
    return padTop + ((10 - clamped) / 10) * plotH;
  };

  const overallCoords = evaluatedPoints.map((p, idx) => ({
    point: p,
    x: xFor(idx, evaluatedPoints.length),
    y: yFor(p.avg_overall_score ?? 0),
    yContent:
      p.avg_content_score !== null && p.avg_content_score !== undefined
        ? yFor(p.avg_content_score)
        : null,
  }));

  const overallLinePath =
    overallCoords.length >= 2
      ? overallCoords
          .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
          .join(" ")
      : "";

  const overallAreaPath =
    overallCoords.length >= 2
      ? `${overallLinePath} L ${overallCoords[overallCoords.length - 1].x.toFixed(1)} ${(
          padTop + plotH
        ).toFixed(1)} L ${overallCoords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : "";

  const contentCoords = overallCoords.filter((c) => c.yContent !== null);
  const contentLinePath =
    contentCoords.length >= 2
      ? contentCoords
          .map(
            (c, i) =>
              `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${(c.yContent as number).toFixed(1)}`
          )
          .join(" ")
      : "";

  const activePoint =
    evaluatedPoints.find((p) => p.session_id === hoveredId) ??
    evaluatedPoints[evaluatedPoints.length - 1];

  const formatShortDate = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
      });
    } catch {
      return "";
    }
  };

  const delta = curve.score_delta;
  const deltaPositive = delta !== null && delta !== undefined && delta > 0;
  const deltaNegative = delta !== null && delta !== undefined && delta < 0;

  // Thin X-axis labels cleanly if many evaluated sessions exist
  const labelStep =
    evaluatedPoints.length > 10 ? Math.ceil(evaluatedPoints.length / 8) : 1;

  const yTicks = [0, 2.5, 5, 7.5, 10];

  return (
    <div className="mb-6 rounded-2xl border border-[#EAE4D9] bg-[#FAF8F5] p-5">
      {/* Header + 3 compact KPI pills */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#EAE4D9]/80">
        <div>
          <h4 className="font-serif text-lg text-[#1F1E1D] font-normal leading-snug">
            Đường cong tiến bộ qua các phiên
          </h4>
          <p className="text-xs text-[#706B63] mt-0.5">
            {curve.evaluated_sessions} phiên có điểm đánh giá • Bấm vào từng điểm để mở báo cáo chi tiết
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="px-3.5 py-2 rounded-xl bg-white border border-[#EAE4D9] min-w-[92px]">
            <p className="text-[10px] uppercase tracking-wider text-[#706B63]">
              Gần nhất
            </p>
            <p className="text-sm font-semibold text-[#1F1E1D] mt-0.5">
              {curve.latest_score !== null && curve.latest_score !== undefined
                ? `${curve.latest_score.toFixed(1)}/10`
                : "—"}
            </p>
          </div>

          <div className="px-3.5 py-2 rounded-xl bg-white border border-[#EAE4D9] min-w-[92px]">
            <p className="text-[10px] uppercase tracking-wider text-[#706B63]">
              Cao nhất
            </p>
            <p className="text-sm font-semibold text-[#D97757] mt-0.5">
              {curve.best_score !== null && curve.best_score !== undefined
                ? `${curve.best_score.toFixed(1)}/10`
                : "—"}
            </p>
          </div>

          <div className="px-3.5 py-2 rounded-xl bg-white border border-[#EAE4D9] min-w-[112px]">
            <p className="text-[10px] uppercase tracking-wider text-[#706B63]">
              So với phiên trước
            </p>
            <p
              className={`text-sm font-semibold mt-0.5 inline-flex items-center gap-1 ${
                deltaPositive
                  ? "text-emerald-700"
                  : deltaNegative
                  ? "text-rose-700"
                  : "text-[#5C564E]"
              }`}
            >
              {delta === null || delta === undefined ? (
                <span>—</span>
              ) : (
                <>
                  {deltaPositive ? (
                    <TrendingUp className="w-3.5 h-3.5" />
                  ) : deltaNegative ? (
                    <TrendingDown className="w-3.5 h-3.5" />
                  ) : (
                    <Minus className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {deltaPositive ? "+" : ""}
                    {delta.toFixed(1)}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Lightweight Responsive SVG Chart */}
      <div className="pt-4">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto overflow-visible select-none"
          role="img"
          aria-label="Biểu đồ tiến bộ điểm số qua các phiên luyện tập"
        >
          <defs>
            <linearGradient id="thesisaiScoreArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#D97757" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#D97757" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Horizontal Y gridlines */}
          {yTicks.map((tick) => {
            const y = yFor(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke={tick === 0 ? "#DDD5C9" : "#ECE6DC"}
                  strokeDasharray={tick === 0 ? undefined : "3 4"}
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fill="#8C847A"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Soft fill under overall score line */}
          {overallAreaPath && (
            <path d={overallAreaPath} fill="url(#thesisaiScoreArea)" />
          )}

          {/* Content score dashed trajectory */}
          {contentLinePath && (
            <path
              d={contentLinePath}
              fill="none"
              stroke="#5C564E"
              strokeOpacity="0.55"
              strokeWidth="1.75"
              strokeDasharray="4 4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Overall score solid trajectory */}
          {overallLinePath && (
            <path
              d={overallLinePath}
              fill="none"
              stroke="#D97757"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Content score mini dots */}
          {contentCoords.map((c) => (
            <circle
              key={`c-${c.point.session_id}`}
              cx={c.x}
              cy={c.yContent as number}
              r="2.8"
              fill="#5C564E"
              fillOpacity="0.7"
            />
          ))}

          {/* Interactive Overall score nodes + labels */}
          {overallCoords.map((c, idx) => {
            const isSelected = activePoint?.session_id === c.point.session_id;
            const showXLabel =
              idx === 0 ||
              idx === overallCoords.length - 1 ||
              idx % labelStep === 0;

            return (
              <g
                key={c.point.session_id}
                className="cursor-pointer outline-none"
                role="button"
                tabIndex={0}
                aria-label={`Phiên #${c.point.session_number}, điểm tổng ${c.point.avg_overall_score?.toFixed(1)} trên 10. Bấm để xem báo cáo`}
                onMouseEnter={() => setHoveredId(c.point.session_id)}
                onMouseLeave={() => setHoveredId(null)}
                onFocus={() => setHoveredId(c.point.session_id)}
                onBlur={() => setHoveredId(null)}
                onClick={() =>
                  router.push(`/practice/${c.point.session_id}/report`)
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    router.push(`/practice/${c.point.session_id}/report`);
                  }
                }}
              >
                {/* Invisible hit area for effortless clicking */}
                <circle cx={c.x} cy={c.y} r="14" fill="transparent" />

                {/* Subtle vertical focus guide */}
                {isSelected && (
                  <line
                    x1={c.x}
                    y1={c.y}
                    x2={c.x}
                    y2={padTop + plotH}
                    stroke="#D97757"
                    strokeOpacity="0.3"
                    strokeDasharray="2 3"
                    strokeWidth="1"
                  />
                )}

                {/* Node dot */}
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isSelected ? 6 : 4.5}
                  fill={isSelected ? "#D97757" : "#FFFFFF"}
                  stroke="#D97757"
                  strokeWidth="2.5"
                />

                {/* Score value above node */}
                <text
                  x={c.x}
                  y={c.y - 10}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight={isSelected ? "700" : "600"}
                  fill={isSelected ? "#C86B4D" : "#443E37"}
                >
                  {c.point.avg_overall_score?.toFixed(1)}
                </text>

                {/* X-axis session label */}
                {showXLabel && (
                  <text
                    x={c.x}
                    y={height - 10}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight={isSelected ? "600" : "400"}
                    fill={isSelected ? "#1F1E1D" : "#706B63"}
                  >
                    #{c.point.session_number}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {/* Compact Legend & Selected Point Details */}
        <div className="mt-2 pt-3 border-t border-[#EAE4D9]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#706B63]">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0.5 bg-[#D97757] rounded-full inline-block" />
              <span>Điểm tổng</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 border-t-2 border-dashed border-[#5C564E]/65 inline-block" />
              <span>Nội dung (80%)</span>
            </span>
          </div>

          {activePoint && (
            <div className="flex items-center gap-2 flex-wrap text-[#443E37]">
              <span className="font-semibold text-[#1F1E1D]">
                Phiên #{activePoint.session_number}
              </span>
              {activePoint.started_at && (
                <span className="text-[#8C847A]">
                  ({formatShortDate(activePoint.started_at)})
                </span>
              )}
              <span>•</span>
              <span>
                Tổng{" "}
                <strong className="text-[#D97757]">
                  {activePoint.avg_overall_score?.toFixed(1)}
                </strong>
              </span>
              {activePoint.avg_content_score !== null &&
                activePoint.avg_content_score !== undefined && (
                  <span>
                    • Nội dung {activePoint.avg_content_score.toFixed(1)}
                  </span>
                )}
              {activePoint.avg_delivery_score !== null &&
                activePoint.avg_delivery_score !== undefined && (
                  <span>
                    • Phong thái {activePoint.avg_delivery_score.toFixed(1)}
                  </span>
                )}
              <span className="text-[#8C847A]">
                ({activePoint.completed_questions}/{activePoint.total_questions} câu)
              </span>
              {activePoint.failed_questions > 0 && (
                <span className="inline-flex items-center gap-1 text-rose-700 font-medium">
                  <AlertCircle className="w-3 h-3" />
                  {activePoint.failed_questions} lỗi
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

