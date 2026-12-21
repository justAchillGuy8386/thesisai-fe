export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api"
).replace(/\/+$/, "");

const IS_NGROK_API = API_BASE_URL.toLowerCase().includes("ngrok");

export function getApiRequestHeaders(
  extraHeaders: Record<string, string> = {}
): Record<string, string> {
  const headers: Record<string, string> = { ...extraHeaders };
  if (IS_NGROK_API) {
    headers["ngrok-skip-browser-warning"] = "true";
  }
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("thesisai_token");
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }
  return headers;
}

export const AUTH_EXPIRED_EVENT = "thesisai:auth-expired";

/** Signs the user out when the server rejects the token that is still in use. */
function reportExpiredAuth(res: Response, sentToken: string | null) {
  if (res.status !== 401 || !sentToken) return;
  if (localStorage.getItem("thesisai_token") !== sentToken) return;
  window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
}

/** fetch() to the backend with the user's token, for JSON and binary endpoints alike. */
export async function apiFetch(endpoint: string, init: RequestInit = {}): Promise<Response> {
  const headers = getApiRequestHeaders(init.headers as Record<string, string> | undefined);
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${endpoint}`, { ...init, headers });
  } catch {
    throw new ApiError("Không kết nối được máy chủ. Vui lòng kiểm tra mạng rồi thử lại.", 0);
  }
  reportExpiredAuth(res, headers.Authorization?.replace("Bearer ", "") ?? null);
  return res;
}

export interface User {
  id: number;
  name: string;
  email: string;
  role: "student" | "lecturer" | "admin";
  is_active: boolean;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface ApiErrorDetail {
  code?: string;
  message?: string;
  generation_id?: string;
  minimum?: number;
  verified?: number;
  tier_counts?: { easy?: number; medium?: number; hard?: number };
  missing_by_tier?: { easy?: number; medium?: number; hard?: number };
  can_resume?: boolean;
  stop_reason?: string;
}

export class ApiError extends Error {
  status: number;
  detail: ApiErrorDetail | string | unknown;

  constructor(message: string, status: number, detail?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

function extractApiErrorMessage(detail: unknown, fallback: string): string {
  if (typeof detail === "string" && detail.trim()) {
    return detail;
  }
  if (detail && typeof detail === "object") {
    if (Array.isArray(detail) && detail.length > 0) {
      const first = detail[0];
      if (first && typeof first === "object" && "msg" in first && typeof first.msg === "string") {
        return first.msg;
      }
    }
    const obj = detail as Record<string, unknown>;
    if (typeof obj.message === "string" && obj.message.trim()) {
      return obj.message;
    }
  }
  return fallback;
}

class ApiClient {
  private async throwResponseError(res: Response, fallback: string): Promise<never> {
    const errorData = await res.json().catch(() => ({}));
    const detail = (errorData as Record<string, unknown>)?.detail;
    const message = extractApiErrorMessage(detail, fallback);
    throw new ApiError(message, res.status, detail);
  }

  async post<T>(endpoint: string, data: unknown): Promise<T> {
    const res = await apiFetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    if (!res.ok) {
      await this.throwResponseError(res, "Đã xảy ra lỗi khi kết nối máy chủ");
    }

    return res.json();
  }

  async get<T>(endpoint: string): Promise<T> {
    const res = await apiFetch(endpoint);

    if (!res.ok) {
      await this.throwResponseError(res, "Đã xảy ra lỗi khi kết nối máy chủ");
    }

    return res.json();
  }

  async patch<T>(endpoint: string, data: unknown): Promise<T> {
    const res = await apiFetch(endpoint, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    if (!res.ok) {
      await this.throwResponseError(res, "Đã xảy ra lỗi khi kết nối máy chủ");
    }

    return res.json();
  }

  async upload<T>(endpoint: string, formData: FormData): Promise<T> {
    const res = await apiFetch(endpoint, {
      method: "POST",
      body: formData,
    });

    if (!res.ok) {
      await this.throwResponseError(res, "Đã xảy ra lỗi khi tải lên tệp");
    }

    return res.json();
  }

  async delete<T>(endpoint: string): Promise<T> {
    const res = await apiFetch(endpoint, { method: "DELETE" });

    if (!res.ok) {
      await this.throwResponseError(res, "Đã xảy ra lỗi khi xóa dữ liệu");
    }

    return res.json();
  }
}

export const api = new ApiClient();
