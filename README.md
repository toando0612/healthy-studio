# Healthy Studio

Ứng dụng chạy local trên macOS, hỗ trợ sản xuất video ngắn về dinh dưỡng, fitness và healthy lifestyle.

> Phase 1: khung monorepo, health-check API, kết nối frontend–backend. Chưa có video editor.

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

## API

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
| `FFMPEG_PATH` | `ffmpeg` | Đường dẫn tới FFmpeg |
| `FFPROBE_PATH` | `ffprobe` | Đường dẫn tới FFprobe |

Server luôn bind vào `127.0.0.1` (chỉ truy cập được từ máy local).

## Cấu trúc

```
apps/
  web/                    React + Vite + Tailwind
    src/lib/api.ts        lớp gọi API (dùng shared types)
  server/                 Express
    src/
      index.ts            entry: kiểm tra FFmpeg, listen
      app.ts              middleware, routes, serve web build (production)
      config.ts
      lib/                helper dùng chung
      middleware/
      modules/<feature>/  routes · controller · service
packages/
  shared/                 type-only contracts giữa web và server
storage/                  dữ liệu local (gitignored)
```

## Thêm một feature module ở backend

1. Tạo `apps/server/src/modules/<feature>/` với `<feature>.routes.ts`, `.controller.ts`, `.service.ts`.
2. Khai báo type request/response trong `packages/shared/src/types/<feature>.ts`, re-export ở `index.ts`.
3. Mount router trong `apps/server/src/app.ts`: `api.use('/<feature>', featureRouter)`.
4. Thêm hàm gọi API trong `apps/web/src/lib/api.ts`.
