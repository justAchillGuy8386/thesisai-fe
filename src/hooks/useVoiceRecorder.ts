"use client";

import { useState, useRef, useEffect, useCallback } from "react";

export interface StartRecordingOptions {
  audioBitsPerSecond?: number;
}

export interface VoiceRecorderState {
  isRecording: boolean;
  isPaused: boolean;
  duration: number; // in seconds
  audioBlob: Blob | null;
  audioUrl: string | null;
  audioLevel: number; // 0.0 - 1.0 (for waveform visualizer)
  error: string | null;
  startRecording: (options?: StartRecordingOptions | unknown) => Promise<boolean>;
  stopRecording: () => void;
  stopRecordingAsync: () => Promise<Blob | null>;
  pauseRecording: () => void;
  resumeRecording: () => void;
  resetRecording: () => void;
  getElapsedMs: () => number;
  formatDuration: (seconds: number) => string;
}

export function useVoiceRecorder(): VoiceRecorderState {
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [duration, setDuration] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const audioBlobRef = useRef<Blob | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const stopResolverRef = useRef<((blob: Blob | null) => void) | null>(null);

  // Monotonic performance.now() timing refs (pause-aware for exact slide timestamp alignment)
  const startPerfMsRef = useRef<number | null>(null);
  const pausedAccumMsRef = useRef<number>(0);
  const pauseStartPerfMsRef = useRef<number | null>(null);

  // Clean up all active recording media handles
  const cleanupMediaResources = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== "closed") {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    setAudioLevel(0);
  }, []);

  useEffect(() => {
    return () => {
      cleanupMediaResources();
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }
    };
  }, [cleanupMediaResources]);

  // Audio level visualizer loop (reads live MediaRecorder state via ref to avoid stale closures)
  const scheduleAudioMeter = useCallback(() => {
    const tick = () => {
      const rec = mediaRecorderRef.current;
      if (!analyserRef.current || !rec || rec.state !== "recording") {
        setAudioLevel(0);
        return;
      }
      const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
      analyserRef.current.getByteFrequencyData(dataArray);

      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) {
        sum += dataArray[i];
      }
      const average = sum / dataArray.length;
      setAudioLevel(Math.min(1.0, average / 128));
      animationFrameRef.current = requestAnimationFrame(tick);
    };
    animationFrameRef.current = requestAnimationFrame(tick);
  }, []);

  const getElapsedMs = useCallback((): number => {
    if (startPerfMsRef.current === null) return 0;
    const now = performance.now();
    const activePauseMs =
      pauseStartPerfMsRef.current !== null ? now - pauseStartPerfMsRef.current : 0;
    return Math.max(0, Math.round(now - startPerfMsRef.current - pausedAccumMsRef.current - activePauseMs));
  }, []);

  const startRecording = useCallback(
    async (options?: StartRecordingOptions | unknown): Promise<boolean> => {
      const parsedOptions: StartRecordingOptions | undefined =
        options &&
        typeof options === "object" &&
        "audioBitsPerSecond" in options
          ? (options as StartRecordingOptions)
          : undefined;
      setError(null);
      cleanupMediaResources();
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
        setAudioUrl(null);
      }
      audioBlobRef.current = null;
      setAudioBlob(null);
      setDuration(0);
      audioChunksRef.current = [];
      startPerfMsRef.current = null;
      pausedAccumMsRef.current = 0;
      pauseStartPerfMsRef.current = null;

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        streamRef.current = stream;

        // Set up AudioContext for volume visualization
        try {
          const AudioContextClass =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          const ctx = new AudioContextClass();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);

          audioContextRef.current = ctx;
          analyserRef.current = analyser;
        } catch (err) {
          console.warn("AudioContext visualization not supported:", err);
        }

        // Determine optimal MIME type
        let mimeType = "audio/webm;codecs=opus";
        if (typeof MediaRecorder !== "undefined") {
          if (!MediaRecorder.isTypeSupported(mimeType)) {
            if (MediaRecorder.isTypeSupported("audio/webm")) {
              mimeType = "audio/webm";
            } else if (MediaRecorder.isTypeSupported("audio/mp4")) {
              mimeType = "audio/mp4";
            } else {
              mimeType = "";
            }
          }
        }

        const recorderOptions: MediaRecorderOptions = {};
        if (mimeType) {
          recorderOptions.mimeType = mimeType;
        }
        if (parsedOptions?.audioBitsPerSecond && parsedOptions.audioBitsPerSecond > 0) {
          recorderOptions.audioBitsPerSecond = parsedOptions.audioBitsPerSecond;
        }

        const recorder =
          Object.keys(recorderOptions).length > 0
            ? new MediaRecorder(stream, recorderOptions)
            : new MediaRecorder(stream);

        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (event: BlobEvent) => {
          if (event.data && event.data.size > 0) {
            audioChunksRef.current.push(event.data);
          }
        };

        recorder.onstop = () => {
          const finalBlob = new Blob(audioChunksRef.current, {
            type: recorder.mimeType || "audio/webm",
          });
          audioBlobRef.current = finalBlob;
          setAudioBlob(finalBlob);
          const url = URL.createObjectURL(finalBlob);
          audioUrlRef.current = url;
          setAudioUrl(url);
          cleanupMediaResources();
          setIsRecording(false);
          setIsPaused(false);

          if (stopResolverRef.current) {
            const resolve = stopResolverRef.current;
            stopResolverRef.current = null;
            resolve(finalBlob);
          }
        };

        // Collect data chunks every 1000ms & mark exact t=0 when recording genuinely starts
        recorder.start(1000);
        startPerfMsRef.current = performance.now();
        setIsRecording(true);
        setIsPaused(false);

        timerRef.current = setInterval(() => {
          setDuration((prev) => prev + 1);
        }, 1000);

        scheduleAudioMeter();
        return true;
      } catch (err: unknown) {
        console.error("Microphone access error:", err);
        const errName = err instanceof Error ? err.name : "";
        let errMsg = "Không thể truy cập Microphone.";
        if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
          errMsg = "Vui lòng cấp quyền truy cập Microphone trong trình duyệt để ghi âm.";
        } else if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
          errMsg = "Không tìm thấy thiết bị Microphone trên máy tính của bạn.";
        }
        setError(errMsg);
        cleanupMediaResources();
        return false;
      }
    },
    [cleanupMediaResources, scheduleAudioMeter]
  );

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const stopRecordingAsync = useCallback((): Promise<Blob | null> => {
    const rec = mediaRecorderRef.current;
    if (!rec || rec.state === "inactive") {
      return Promise.resolve(audioBlobRef.current);
    }
    return new Promise<Blob | null>((resolve) => {
      stopResolverRef.current = resolve;
      try {
        rec.stop();
      } catch {
        stopResolverRef.current = null;
        resolve(audioBlobRef.current);
      }
    });
  }, []);

  const pauseRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.pause();
      pauseStartPerfMsRef.current = performance.now();
      setIsPaused(true);
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  }, []);

  const resumeRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "paused") {
      if (pauseStartPerfMsRef.current !== null) {
        pausedAccumMsRef.current += performance.now() - pauseStartPerfMsRef.current;
        pauseStartPerfMsRef.current = null;
      }
      mediaRecorderRef.current.resume();
      setIsPaused(false);
      timerRef.current = setInterval(() => {
        setDuration((prev) => prev + 1);
      }, 1000);
      scheduleAudioMeter();
    }
  }, [scheduleAudioMeter]);

  const resetRecording = useCallback(() => {
    stopResolverRef.current = null;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    cleanupMediaResources();
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
      setAudioUrl(null);
    }
    audioBlobRef.current = null;
    setAudioBlob(null);
    setDuration(0);
    setIsRecording(false);
    setIsPaused(false);
    setError(null);
    audioChunksRef.current = [];
    startPerfMsRef.current = null;
    pausedAccumMsRef.current = 0;
    pauseStartPerfMsRef.current = null;
  }, [cleanupMediaResources]);

  const formatDuration = (seconds: number): string => {
    const safe = Math.max(0, Math.floor(seconds));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  return {
    isRecording,
    isPaused,
    duration,
    audioBlob,
    audioUrl,
    audioLevel,
    error,
    startRecording,
    stopRecording,
    stopRecordingAsync,
    pauseRecording,
    resumeRecording,
    resetRecording,
    getElapsedMs,
    formatDuration,
  };
}
