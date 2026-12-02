import { api } from "@/lib/api";

export interface LecturerProjectSummaryItem {
  project_id: number;
  title: string;
  topic?: string | null;
  status: string;
  academic_year?: string | null;

  student_id: number;
  student_name: string;
  student_email: string;

  documents_count: number;
  active_document_filename?: string | null;
  knowledge_profile_status: string;

  total_sessions: number;
  evaluated_sessions: number;
  latest_score?: number | null;
  best_score?: number | null;
  score_delta?: number | null;
  latest_session_id?: number | null;
  latest_session_number?: number | null;
  latest_session_status?: string | null;
  latest_session_at?: string | null;
  noted_sessions_count: number;
  updated_at: string;
}

export interface LecturerProjectsResponse {
  total_projects: number;
  total_sessions: number;
  evaluated_projects_count: number;
  average_latest_score?: number | null;
  projects: LecturerProjectSummaryItem[];
}

export interface LecturerNoteResponse {
  session_id: number;
  project_id: number;
  lecturer_note?: string | null;
  lecturer_note_updated_at?: string | null;
  message: string;
}

export const lecturerService = {
  async getAssignedProjects(): Promise<LecturerProjectsResponse> {
    return api.get<LecturerProjectsResponse>("/lecturer/projects");
  },

  async saveSessionNote(
    sessionId: number,
    note: string | null
  ): Promise<LecturerNoteResponse> {
    return api.patch<LecturerNoteResponse>(
      `/practice/sessions/${sessionId}/lecturer-note`,
      { note }
    );
  },
};

