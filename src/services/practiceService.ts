import { api } from "@/lib/api";

export interface QuestionResponse {
  id: number;
  session_id: number;
  order_index: number;
  question_text: string;
  difficulty: "easy" | "medium" | "hard" | string;
  topic_competency: string;
  expected_answer_outline: string;
  source_chunk_ids: number[];
  recommended_seconds: number;
  is_answered: boolean;
  answer_id?: number | null;
  answer_processing_status?:
    | "unanswered"
    | "queued"
    | "transcribing"
    | "evaluating"
    | "completed"
    | "failed"
    | string;
  created_at: string;
}

export interface PracticeSessionListItem {
  id: number;
  session_number?: number;
  project_id: number;
  mode: string;
  status: "in_progress" | "completed" | "partial_failed" | "cancelled" | string;
  knowledge_profile_version: number;
  total_questions: number;
  answered_questions: number;
  has_lecturer_note?: boolean;
  started_at: string;
  ended_at?: string | null;
}

export interface PracticeSessionDetail {
  id: number;
  session_number?: number;
  project_id: number;
  mode: string;
  status: "in_progress" | "completed" | "partial_failed" | "cancelled" | string;
  knowledge_profile_version: number;
  started_at: string;
  ended_at?: string | null;
  questions: QuestionResponse[];
}

export interface QuestionProgressItem {
  question_id: number;
  order_index: number;
  answer_id?: number | null;
  processing_status:
    | "unanswered"
    | "queued"
    | "transcribing"
    | "evaluating"
    | "completed"
    | "failed"
    | string;
  overall_score?: number | null;
  error_message?: string | null;
}

export interface PracticeSessionProgress {
  session_id: number;
  session_number: number;
  status: "in_progress" | "completed" | "partial_failed" | "cancelled" | string;
  total_questions: number;
  answered_count: number;
  unanswered_count: number;
  queued_count: number;
  processing_count: number;
  completed_count: number;
  failed_count: number;
  has_pending_jobs: boolean;
  all_answered_finished: boolean;
  questions: QuestionProgressItem[];
}

export interface AnswerSubmitResponse {
  id: number;
  question_id: number;
  audio_path?: string;
  duration_seconds?: number;
  processing_status: string;
  audio_status: string;
  created_at: string;
  message: string;
}

export interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
}

export interface SpeechMetrics {
  speaking_rate_wpm?: number;
  pace_assessment?: string;
  hesitation_pauses_count?: number;
  fluency_score?: number;
  disclaimer?: string;
  [key: string]: any;
}

export interface AnswerDetailResponse {
  id: number;
  question_id: number;
  audio_mime_type: string;
  duration_seconds?: number;
  transcript?: string;
  transcript_segments?: TranscriptSegment[];
  processing_status: "queued" | "transcribing" | "evaluating" | "completed" | "failed" | string;
  audio_status: "active" | "purged" | string;
  audio_url?: string;
  error_fields?: {
    speech_metrics?: SpeechMetrics;
    [key: string]: any;
  };
  created_at: string;
  updated_at: string;
}

export interface RubricCriterionScores {
  technical_accuracy?: number;
  completeness?: number;
  reasoning_defense?: number;
  speech_pace?: number;
  fluency?: number;
  [key: string]: any;
}

export interface EvaluationFeedback {
  strengths?: string[];
  weaknesses?: string[];
  suggestions?: string[];
  model_answer?: string;
  [key: string]: any;
}

export interface EvaluationEvidence {
  cited_chunk_ids?: number[];
  matched_keywords?: string[];
  grounding_notes?: string;
  [key: string]: any;
}

export interface ModelMetadata {
  model?: string;
  evaluation_latency_seconds?: number;
  disclaimer?: string;
  is_fallback?: boolean;
  [key: string]: any;
}

export interface AnswerEvaluationResponse {
  id: number;
  answer_id: number;
  overall_score: number;
  content_score: number;
  delivery_score?: number;
  criterion_scores: RubricCriterionScores;
  feedback: EvaluationFeedback;
  evidence: EvaluationEvidence;
  model_metadata: ModelMetadata;
  created_at: string;
}

export interface CitedSourceItem {
  chunk_id: number;
  document_id: number;
  document_filename?: string | null;
  page_number?: number | null;
  section_title?: string | null;
  excerpt: string;
}

export interface ReportQuestionItem {
  question_id: number;
  order_index: number;
  question_text: string;
  difficulty: "easy" | "medium" | "hard" | string;
  topic_competency: string;
  expected_answer_outline: string;
  recommended_seconds: number;
  answer_id?: number | null;
  processing_status:
    | "unanswered"
    | "queued"
    | "transcribing"
    | "evaluating"
    | "completed"
    | "failed"
    | string;
  audio_status: "none" | "active" | "purged" | "expired" | string;
  audio_url?: string | null;
  duration_seconds?: number | null;
  transcript?: string | null;
  speech_metrics: SpeechMetrics;
  error_message?: string | null;
  overall_score?: number | null;
  content_score?: number | null;
  delivery_score?: number | null;
  criterion_scores: RubricCriterionScores;
  feedback: EvaluationFeedback;
  model_metadata: ModelMetadata;
  cited_sources: CitedSourceItem[];
}

export interface SessionReportResponse {
  session_id: number;
  session_number: number;
  project_id: number;
  project_title: string;
  project_topic?: string | null;
  student_name?: string | null;
  student_email?: string | null;
  mode: string;
  status: "in_progress" | "completed" | "partial_failed" | "cancelled" | string;
  knowledge_profile_version: number;
  started_at: string;
  ended_at?: string | null;
  lecturer_note?: string | null;
  lecturer_note_updated_at?: string | null;
  total_questions: number;
  answered_count: number;
  completed_count: number;
  failed_count: number;
  pending_count: number;
  unanswered_count: number;
  completion_rate_pct: number;
  total_duration_seconds: number;
  active_audio_count: number;
  avg_overall_score?: number | null;
  avg_content_score?: number | null;
  avg_delivery_score?: number | null;
  readiness_level: "ready" | "needs_practice" | "not_ready" | "incomplete" | string;
  readiness_label: string;
  readiness_summary: string;
  disclaimer: string;
  has_failed_questions: boolean;
  failed_question_orders: number[];
  pending_question_orders: number[];
  questions: ReportQuestionItem[];
}

export interface SessionPurgeAudioResponse {
  session_id: number;
  purged_count: number;
  already_purged_count: number;
  message: string;
}

export interface ProgressCurvePoint {
  session_id: number;
  session_number: number;
  status: string;
  mode: string;
  started_at: string;
  ended_at?: string | null;
  total_questions: number;
  completed_questions: number;
  failed_questions: number;
  avg_overall_score?: number | null;
  avg_content_score?: number | null;
  avg_delivery_score?: number | null;
}

export interface ProjectProgressCurveResponse {
  project_id: number;
  project_title: string;
  total_sessions: number;
  evaluated_sessions: number;
  best_score?: number | null;
  latest_score?: number | null;
  score_delta?: number | null;
  points: ProgressCurvePoint[];
}

export const practiceService = {
  /**
   * Tạo phiên luyện tập mới và tự động sinh 12 câu hỏi từ tài liệu
   */
  async createPracticeSession(
    projectId: number,
    mode: string = "question_answer",
    targetQuestions: number = 12
  ): Promise<PracticeSessionDetail> {
    return await api.post<PracticeSessionDetail>(
      `/projects/${projectId}/practice/sessions`,
      {
        mode,
        target_questions: targetQuestions,
      }
    );
  },

  /**
   * Lấy danh sách lịch sử các phiên luyện tập của đồ án
   */
  async listPracticeSessions(projectId: number): Promise<PracticeSessionListItem[]> {
    return await api.get<PracticeSessionListItem[]>(
      `/projects/${projectId}/practice/sessions`
    );
  },

  /**
   * Lấy chi tiết phiên luyện tập cụ thể kèm danh sách câu hỏi
   */
  async getPracticeSessionDetail(sessionId: number): Promise<PracticeSessionDetail> {
    return await api.get<PracticeSessionDetail>(
      `/practice/sessions/${sessionId}`
    );
  },

  /**
   * Lấy tiến trình xử lý ngầm của toàn bộ câu hỏi trong phiên
   */
  async getSessionProgress(sessionId: number): Promise<PracticeSessionProgress> {
    return await api.get<PracticeSessionProgress>(
      `/practice/sessions/${sessionId}/progress`
    );
  },

  /**
   * Cập nhật trạng thái phiên (hoàn thành hoặc hủy)
   */
  async updateSessionStatus(
    sessionId: number,
    status: "in_progress" | "completed" | "partial_failed" | "cancelled"
  ): Promise<PracticeSessionDetail> {
    return await api.patch<PracticeSessionDetail>(
      `/practice/sessions/${sessionId}/status`,
      { status }
    );
  },

  /**
   * Gửi file ghi âm câu trả lời của sinh viên lên máy chủ (phản hồi ngay < 200ms)
   */
  async submitAnswerAudio(
    sessionId: number,
    questionId: number,
    audioBlob: Blob,
    durationSeconds?: number
  ): Promise<AnswerSubmitResponse> {
    const formData = new FormData();
    const ext = audioBlob.type.includes("wav") ? "wav" : "webm";
    formData.append("file", audioBlob, `recording_${questionId}.${ext}`);
    if (durationSeconds !== undefined && !isNaN(durationSeconds)) {
      formData.append("duration_seconds", durationSeconds.toString());
    }

    return await api.upload<AnswerSubmitResponse>(
      `/sessions/${sessionId}/questions/${questionId}/answer`,
      formData
    );
  },

  /**
   * Lấy chi tiết câu trả lời, trạng thái xử lý background pipeline và transcript
   */
  async getAnswerDetail(
    sessionId: number,
    questionId: number
  ): Promise<AnswerDetailResponse> {
    return await api.get<AnswerDetailResponse>(
      `/sessions/${sessionId}/questions/${questionId}/answer`
    );
  },

  /**
   * Lấy kết quả chấm điểm Rubric đa chiều và nhận xét chi tiết
   */
  async getAnswerEvaluation(
    sessionId: number,
    questionId: number
  ): Promise<AnswerEvaluationResponse> {
    return await api.get<AnswerEvaluationResponse>(
      `/sessions/${sessionId}/questions/${questionId}/evaluation`
    );
  },

  /**
   * Yêu cầu chấm điểm lại dựa trên transcript đã có
   */
  async reevaluateAnswer(
    sessionId: number,
    questionId: number
  ): Promise<AnswerEvaluationResponse> {
    return await api.post<AnswerEvaluationResponse>(
      `/sessions/${sessionId}/questions/${questionId}/evaluation/reevaluate`,
      {}
    );
  },

  /**
   * Xóa vĩnh viễn tệp âm thanh giọng nói vì lý do riêng tư (Privacy-by-Design)
   */
  async purgeAnswerAudio(
    sessionId: number,
    questionId: number
  ): Promise<{ status: string; message: string; audio_status: string }> {
    return await api.post<{ status: string; message: string; audio_status: string }>(
      `/sessions/${sessionId}/questions/${questionId}/purge-audio`,
      {}
    );
  },

  /**
   * Lấy Báo cáo Đánh giá Tổng kết đầy đủ của phiên luyện tập (kèm trích dẫn trang/slide)
   */
  async getSessionReport(sessionId: number): Promise<SessionReportResponse> {
    return await api.get<SessionReportResponse>(
      `/practice/sessions/${sessionId}/report`
    );
  },

  /**
   * Tiêu hủy toàn bộ tệp âm thanh còn lưu trữ của cả phiên luyện tập
   */
  async purgeSessionAllAudio(sessionId: number): Promise<SessionPurgeAudioResponse> {
    return await api.post<SessionPurgeAudioResponse>(
      `/practice/sessions/${sessionId}/purge-all-audio`,
      {}
    );
  },

  /**
   * Lấy dữ liệu Biểu đồ Tiến bộ qua nhiều phiên luyện tập của đề tài
   */
  async getProjectProgressCurve(projectId: number): Promise<ProjectProgressCurveResponse> {
    return await api.get<ProjectProgressCurveResponse>(
      `/projects/${projectId}/practice/progress-curve`
    );
  },
};

