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
  private getHeaders(extraHeaders: Record<string, string> = {}): Record<string, string> {
    return getApiRequestHeaders(extraHeaders);
  }

  private async throwResponseError(res: Response, fallback: string): Promise<never> {
    const errorData = await res.json().catch(() => ({}));
    const detail = (errorData as Record<string, unknown>)?.detail;
    const message = extractApiErrorMessage(detail, fallback);
    throw new ApiError(message, res.status, detail);
  }

  async post<T>(endpoint: string, data: unknown): Promise<T> {
    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: "POST",
      headers: this.getHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(data),
    });

    if (!res.ok) {
      await this.throwResponseError(res, "Đã xảy ra lỗi khi kết nối máy chủ");
    }

    return res.json();
  }

  async get<T>(endpoint: string): Promise<T> {
    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: "GET",
      headers: this.getHeaders(),
    });

    if (!res.ok) {
      await this.throwResponseError(res, "Đã xảy ra lỗi khi kết nối máy chủ");
    }

    return res.json();
  }

  async patch<T>(endpoint: string, data: unknown): Promise<T> {
    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: "PATCH",
      headers: this.getHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(data),
    });

    if (!res.ok) {
      await this.throwResponseError(res, "Đã xảy ra lỗi khi kết nối máy chủ");
    }

    return res.json();
  }

  async upload<T>(endpoint: string, formData: FormData): Promise<T> {
    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: "POST",
      headers: this.getHeaders(),
      body: formData,
    });

    if (!res.ok) {
      await this.throwResponseError(res, "Đã xảy ra lỗi khi tải lên tệp");
    }

    return res.json();
  }

  async delete<T>(endpoint: string): Promise<T> {
    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: "DELETE",
      headers: this.getHeaders(),
    });

    if (!res.ok) {
      await this.throwResponseError(res, "Đã xảy ra lỗi khi xóa dữ liệu");
    }

    return res.json();
  }
}

export const api = new ApiClient();
