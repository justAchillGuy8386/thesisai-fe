# ThesisAI Frontend

Giao diện web cho **ThesisAI** — nền tảng hỗ trợ sinh viên luyện tập bảo vệ đồ án tốt nghiệp ứng dụng **AI cục bộ (Local-First)** và **tương tác giọng nói (Voice-First)**.


- **Link demo:** https://thesisai-self.vercel.app/
- **Backend repository**: [thesisai-be](https://github.com/justAchillGuy8386/thesisai-be)

---

## 1. Tính năng giao diện

- **Trang giới thiệu & Xác thực**: Trang chủ giới thiệu quy trình luyện tập, đăng nhập và đăng ký tài khoản theo vai trò (**Sinh viên** / **Giảng viên hướng dẫn**), đồng bộ phiên đăng nhập an toàn với SSR qua `useSyncExternalStore`.
- **Không gian làm việc Sinh viên (`/dashboard`)**:
  - Khởi tạo/cập nhật thông tin đề tài đồ án và chọn giảng viên hướng dẫn.
  - Quản lý tài liệu đồ án đa phiên bản (`.pdf`, `.docx`, `.pptx`), theo dõi trạng thái lập chỉ mục RAG cục bộ.
  - Xem và cập nhật **Hồ sơ tri thức đồ án** (tóm tắt, mục tiêu, phương pháp/công nghệ, điểm yếu phản biện, câu hỏi dự đoán).
  - Khởi tạo nhanh phiên luyện tập **Mode A (Phản biện hỏi đáp)** hoặc **Mode B (Thuyết trình slide toàn buổi)**, theo dõi lịch sử phiên và biểu đồ tiến bộ.
- **Phòng luyện phản biện Mode A (`/practice/[sessionId]` & `/report`)**:
  - Trình bày lần lượt 12 câu hỏi theo mức độ (Dễ / Trung bình / Khó) kèm dàn ý gợi ý có thể đóng mở và đồng hồ khuyến nghị.
  - Ghi âm giọng nói trực tiếp trên trình duyệt (Web Audio / MediaRecorder), hiển thị mức âm lượng theo thời gian thực, hỗ trợ thu lại, nộp bài không chặn chuyển câu và theo dõi trạng thái xử lý ngầm (`queued → transcribing → evaluating → completed`).
  - Báo cáo tổng kết phiên kèm điểm nội dung/phong thái (80/20), chỉ số WPM & độ trôi chảy, trình phát audio có xác thực JWT và nút tiêu hủy file âm thanh tức thì (Privacy-by-Design).
- **Phòng thuyết trình Slide Mode B (`/practice/[sessionId]/present` & `/present/report`)**:
  - Hiển thị bộ slide đã render theo đúng thứ tự (hỗ trợ phím mũi tên, nút Trước/Sau, và slide chỉ có hình ảnh).
  - Thu âm liên tục toàn buổi kết hợp ghi nhận mốc thời gian chuyển slide (kể cả khi quay lại slide cũ), giữ bản ghi nếu tải lên gặp lỗi, khóa thao tác trùng khi hệ thống đang xử lý nền.
  - Báo cáo thuyết trình 3 phần: phân bổ thời gian theo từng slide (hiển thị ngay cả khi AI đang xử lý), nhận xét đối chiếu từng slide kèm mốc nghe lại và trích dẫn đồ án, nhận xét tổng thể toàn bài + nút chạy lại không cần thu âm lại nếu đã có transcript.
- **Không gian Giảng viên hướng dẫn (`/lecturer/projects/[projectId]`)**:
  - Xem danh sách sinh viên và đồ án được phân công hướng dẫn, theo dõi biểu đồ tiến bộ, đọc báo cáo chi tiết từng phiên Mode A/B và lưu nhận xét đồng hành cho sinh viên.
- **Trải nghiệm điều hướng**: Giữ vị trí cuộn và trạng thái trang khi bấm quay lại (`ScrollPositionManager`, `pageStateCache`), hiệu ứng hiện dần khi cuộn (`ScrollReveal`), thiết kế tối giản tập trung vào nội dung học thuật.

---

## 2. Công nghệ sử dụng

| Thành phần | Công nghệ |
|---|---|
| Framework | Next.js `16.4.6` (App Router, Turbopack), React `19.3` |
| Ngôn ngữ & Styling | TypeScript `5`, Tailwind CSS `v4`, `tw-animate-css` |
| UI & Tương tác | `@base-ui/react`, `lucide-react`, `sonner` |
| Ghi âm & Phát lại | Browser `MediaRecorder` API, Web Audio API (`AnalyserNode`) |
| Kiểm tra chất lượng | ESLint `9` (`eslint-config-next`), TypeScript strict check |

---

## 3. Cấu trúc thư mục & các tuyến trang

```text
thesisai-fe/
├── public/                                      # Tài nguyên tĩnh (ảnh minh họa, icon)
├── src/
│   ├── app/
│   │   ├── page.tsx                             # Trang giới thiệu (Landing Page)
│   │   ├── login/page.tsx                       # Đăng nhập
│   │   ├── register/page.tsx                    # Đăng ký tài khoản
│   │   ├── dashboard/page.tsx                   # Không gian làm việc Sinh viên / Giảng viên
│   │   ├── practice/[sessionId]/page.tsx        # Phòng phản biện Mode A (12 câu)
│   │   ├── practice/[sessionId]/report/page.tsx # Báo cáo tổng kết Mode A
│   │   ├── practice/[sessionId]/present/page.tsx        # Phòng thuyết trình Slide Mode B
│   │   ├── practice/[sessionId]/present/report/page.tsx # Báo cáo thuyết trình Mode B
│   │   └── lecturer/projects/[projectId]/page.tsx       # Chi tiết đồ án phía Giảng viên
│   ├── components/                              # Header, BackLink, ScrollReveal, DocumentManagerModal,
│   │                                            # KnowledgeProfileSection, PracticeSessionsSection,
│   │                                            # VoiceRecorderSection, EvaluationResultCard, ...
│   ├── context/                                 # AuthContext.tsx
│   ├── hooks/                                   # useVoiceRecorder.ts
│   ├── lib/                                     # api.ts (ApiClient, ApiError), pageStateCache.ts
│   └── services/                                # projectService, documentService,
│                                                # knowledgeProfileService, practiceService, lecturerService
├── .env.example
├── next.config.ts
└── package.json
```

---

## 4. Cài đặt và chạy cục bộ

### Yêu cầu trước khi chạy
- Node.js **20+** và `npm`
- Máy chủ backend [thesisai-be](https://github.com/justAchillGuy8386/thesisai-be) đang chạy (mặc định tại `http://localhost:8000`).

### Bước 1: Cài đặt thư viện

```bash
npm install
```

### Bước 2: Cấu hình biến môi trường

Sao chép `.env.example` thành `.env.local`:

```bash
cp .env.example .env.local
```

Nội dung `.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000/api
NEXT_PUBLIC_APP_NAME="ThesisAI"
NEXT_PUBLIC_APP_DESCRIPTION="Hệ thống hỗ trợ luyện tập bảo vệ đồ án tốt nghiệp bằng AI"
```

> Khi `NEXT_PUBLIC_API_URL` trỏ tới đường dẫn `ngrok` để demo từ xa, tầng `getApiRequestHeaders()` trong [`src/lib/api.ts`](./src/lib/api.ts) tự động đính kèm header `ngrok-skip-browser-warning: true` cho các yêu cầu API, ảnh slide và luồng audio.

### Bước 3: Khởi chạy môi trường phát triển

```bash
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`.

---

## 5. Kiểm tra chất lượng & Build production

```bash
# Kiểm tra ESLint (0 lỗi, 0 cảnh báo)
npx eslint src --max-warnings 0

# Kiểm tra kiểu TypeScript
npx tsc --noEmit

# Build production
npm run build

# Chạy bản build production cục bộ
npm run start
```

---

## 6. Triển khai mẫu (Vercel + Local Backend)

1. Kết nối repository `thesisai-fe` lên **Vercel**.
2. Cấu hình biến môi trường trên Vercel:
   - `NEXT_PUBLIC_API_URL=https://<your-backend-domain>/api` (ví dụ domain HTTPS từ `ngrok` trỏ về `http://localhost:8000` trên máy chạy Ollama/Whisper).
3. Ở phía backend (`thesisai-be/.env`), thêm domain Vercel vào `CORS_ORIGINS` (hoặc `CORS_ORIGIN_REGEX`).

---

## 7. Giấy phép

Dự án được phát hành theo giấy phép **Apache License 2.0** — xem chi tiết tại file [LICENSE](./LICENSE).
