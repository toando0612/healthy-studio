# Healthy Studio

Ứng dụng chạy local trên macOS, hỗ trợ sản xuất video ngắn về dinh dưỡng, fitness và healthy lifestyle.

> Phase 1: khung monorepo, health-check API.
> Phase 2: Media Library — import MP4/MOV (mặc định ≤ 2 GiB/file), metadata bằng FFprobe, thumbnail, preview, xóa. Chưa có video editor.

## Yêu cầu

| Công cụ | Phiên bản | Ghi chú |
|---|---|---|
| Node.js | 24 LTS | `nvm use` (đọc từ `.nvmrc`) |
| npm | ≥ 10 | đi kèm Node |
| FFmpeg + FFprobe | bất kỳ | `brew install ffmpeg`. Thiếu thì app vẫn chạy, health báo `unavailable` |

## Cài đặt

```bash
nvm use          # chuyển sang Node 24 cho terminal hiện tại
npm install
```

## Chạy

### Development

```bash
npm run dev
```

- Frontend (Vite, hot reload): http://127.0.0.1:5173
- Backend API (tsx watch): http://127.0.0.1:4000
- Vite proxy `/api/*` → `http://127.0.0.1:4000`

### Production

```bash
npm run build    # build React → apps/web/dist, build server → apps/server/dist
npm start        # Express phục vụ cả UI và API
```

Mở http://127.0.0.1:4000

### Kiểm tra kiểu

```bash
npm run typecheck   # shared + server + web, TypeScript strict
```

### Regression test

```bash
npm test
```

- Dùng Node.js built-in test runner (`node:test`) qua `tsx`, không có framework test.
- Mỗi bộ test chạy một server thật trên port ngẫu nhiên (`PORT=0`) với `STORAGE_DIR` là thư mục tạm trong `$TMPDIR`, xóa khi xong. **Không bao giờ đụng tới `storage/` thật.**
- Video mẫu (HEVC dọc kiểu iPhone, H.264, MP4 không audio, file giả) được tạo bằng FFmpeg lúc chạy test. Thiếu FFmpeg/libx265 thì các bộ test cần video sẽ được skip.
- Bao phủ: health, upload-config, import và metadata (rotation, HDR, audio), file gốc giữ nguyên từng byte, thumbnail, file không hợp lệ, path traversal, HTTP Range/416, delete, giới hạn dung lượng (413 khai báo trước và 413 giữa luồng chunked), hủy upload giữa chừng, upload 600 MiB không tăng RAM, restart persistence, metadata hỏng, thiếu FFprobe/FFmpeg, thumbnail lỗi.
- Thời gian chạy khoảng 5 giây.

## API

Mọi lỗi trả về dạng `{ "error": { "code": "...", "message": "..." } }`.

### Media

| Method | Path | Mô tả |
|---|---|---|
| `POST` | `/api/media` | Import video. Body = byte thô của file, header `X-File-Name: <encodeURIComponent(tên file)>`. Trả `201 MediaAsset` |
| `GET` | `/api/media` | `{ items: MediaAsset[] }`, mới nhất trước |
| `GET` | `/api/media/:id` | Chi tiết một video |
| `GET` | `/api/media/:id/stream` | Stream video gốc, hỗ trợ HTTP Range (`206`/`416`) |
| `GET` | `/api/media/:id/thumbnail` | Ảnh poster JPEG (404 nếu không tạo được) |
| `DELETE` | `/api/media/:id` | Xóa video + metadata (`204`) |

| `GET` | `/api/media/upload-config` | `{ maxFileBytes, allowedExtensions }`. Giới hạn upload do backend quyết định, frontend đọc từ đây |

Mã lỗi khi import: `400 MISSING_FILE_NAME`, `400 UPLOAD_ABORTED`, `413 FILE_TOO_LARGE`, `415 UNSUPPORTED_FILE_TYPE`, `422 INVALID_VIDEO`, `503 MEDIA_TOOLS_UNAVAILABLE` (thiếu FFprobe), `507 INSUFFICIENT_STORAGE` (ổ đĩa không đủ chỗ cho file + 512 MB dự phòng).

Ví dụ import bằng curl:

```bash
curl -X POST -H "X-File-Name: IMG_0412.MOV" --data-binary @IMG_0412.MOV http://127.0.0.1:4000/api/media
```

### Health

`GET /api/health`

```json
{
  "status": "ok",
  "version": "0.1.0",
  "mode": "development",
  "timestamp": "2026-12-20T05:19:29.426Z",
  "uptimeSeconds": 5,
  "ffmpeg":  { "available": true, "version": "8.0" },
  "ffprobe": { "available": true, "version": "8.0" }
}
```

FFmpeg/FFprobe được kiểm tra **một lần khi server khởi động** và cache lại, không spawn process ở mỗi request.

## Biến môi trường (tùy chọn)

| Biến | Mặc định | Mô tả |
|---|---|---|
| `PORT` | `4000` | Port của backend |
| `STORAGE_DIR` | `./storage` | Thư mục lưu video và metadata |
| `MEDIA_MAX_UPLOAD_MB` | `2048` | Giới hạn mỗi file upload, tính bằng MiB (2048 = 2 GiB). Số nguyên dương, sai định dạng thì server từ chối khởi động |
| `REQUEST_TIMEOUT_MINUTES` | `60` | Thời gian tối đa để nhận xong một request (upload file lớn). Header vẫn timeout sau 60 giây |
| `FFMPEG_PATH` | `ffmpeg` | Đường dẫn tới FFmpeg |
| `FFPROBE_PATH` | `ffprobe` | Đường dẫn tới FFprobe |

Server luôn bind vào `127.0.0.1` (chỉ truy cập được từ máy local).

Ví dụ: `MEDIA_MAX_UPLOAD_MB=4096 npm start` cho phép file tới 4 GiB.

Upload luôn được stream thẳng xuống disk: RAM của server gần như không đổi dù file lớn tới đâu (đã đo với file 2 GiB).

## Lưu trữ

```
storage/
├── tmp/<uuid>/            upload đang xử lý (tự dọn khi lỗi và khi server khởi động)
└── media/<uuid>/
    ├── original.mov       video gốc, không bao giờ bị sửa
    ├── metadata.json      MediaAsset + schemaVersion
    └── poster.jpg         thumbnail (best-effort)
```

Sao lưu = copy thư mục `storage/media`. Xóa một video trong app sẽ xóa bản copy trong `storage/`, không đụng file gốc trên máy bạn.

## Cấu trúc

```
apps/
  web/                    React + Vite + Tailwind
    src/lib/api.ts        lớp gọi API (dùng shared types, upload qua XHR để có progress)
  server/                 Express
    src/
      index.ts            entry: kiểm tra FFmpeg, listen
      app.ts              middleware, routes, serve web build (production)
      config.ts
      lib/                helper dùng chung
      middleware/
      modules/<feature>/  routes · controller · service (+ store/probe cho media)
apps/web/src/
  components/             UI dùng chung (Button, Dialog, ConfirmDialog, StateViews, icons)
  features/media/         Media Library, upload queue, preview + hooks
packages/
  shared/                 type-only contracts giữa web và server
storage/                  dữ liệu local (gitignored)
```

## Thêm một feature module ở backend

1. Tạo `apps/server/src/modules/<feature>/` với `<feature>.routes.ts`, `.controller.ts`, `.service.ts`.
2. Khai báo type request/response trong `packages/shared/src/types/<feature>.ts`, re-export ở `index.ts`.
3. Mount router trong `apps/server/src/app.ts`: `api.use('/<feature>', featureRouter)`.
4. Thêm hàm gọi API trong `apps/web/src/lib/api.ts`.
