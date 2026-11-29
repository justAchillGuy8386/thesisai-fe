"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Volume2, AlertCircle } from "lucide-react";
import { API_BASE_URL } from "@/lib/api";

interface AuthenticatedAudioPlayerProps {
  audioUrl: string;
  className?: string;
}

/**
 * Fetches protected audio streams using the user's JWT Bearer token
 * and exposes a local Blob ObjectURL to the native HTML5 <audio> element.
 */
export function AuthenticatedAudioPlayer({
  audioUrl,
  className = "",
}: AuthenticatedAudioPlayerProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!audioUrl) return;

    const controller = new AbortController();
    let activeObjectUrl: string | null = null;

    const fetchAudio = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const originBase = API_BASE_URL.replace(/\/api\/?$/, "");
        const resolvedUrl = audioUrl.startsWith("http")
          ? audioUrl
          : `${originBase}${audioUrl.startsWith("/") ? "" : "/"}${audioUrl}`;

        const token =
          typeof window !== "undefined" ? localStorage.getItem("thesisai_token") : null;
        const headers: Record<string, string> = token
          ? { Authorization: `Bearer ${token}` }
          : {};

        const res = await fetch(resolvedUrl, {
          headers,
          signal: controller.signal,
        });

        if (!res.ok) {
          throw new Error(
            res.status === 410
              ? "Tệp âm thanh đã được tiêu hủy."
              : "Không thể tải tệp âm thanh."
          );
        }

        const blob = await res.blob();
        activeObjectUrl = URL.createObjectURL(blob);
        setBlobUrl(activeObjectUrl);
      } catch (err: any) {
        if (err?.name !== "AbortError") {
          setError(err?.message || "Không thể phát tệp âm thanh.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    fetchAudio();

    return () => {
      controller.abort();
      if (activeObjectUrl) {
        URL.revokeObjectURL(activeObjectUrl);
      }
    };
  }, [audioUrl]);

  if (isLoading) {
    return (
      <div
        className={`flex items-center gap-2 text-xs text-[#706B63] py-2 px-3 rounded-xl bg-white border border-[#EAE4D9] ${className}`}
      >
        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D97757]" />
        <span>Đang tải bản ghi âm...</span>
      </div>
    );
  }

  if (error || !blobUrl) {
    return (
      <div
        className={`flex items-center gap-2 text-xs text-rose-700 py-2 px-3 rounded-xl bg-rose-50/70 border border-rose-200 ${className}`}
      >
        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
        <span>{error || "Không có dữ liệu âm thanh."}</span>
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <Volume2 className="w-4 h-4 text-[#D97757] shrink-0" />
      <audio controls src={blobUrl} className="w-full h-9 accent-[#D97757]" />
    </div>
  );
}

