# MedAI — Production starter (GitHub Pages + Cloudflare Workers)

Bản nâng cấp giữ giao diện HTML hiện tại, chuyển Gemini API Key sang Cloudflare Worker. **Không đưa API Key vào `frontend/config.js`, GitHub repository hoặc trình duyệt.**

## Kiến trúc

- `frontend/`: website tĩnh, deploy lên GitHub Pages.
- `backend/`: Cloudflare Worker làm API proxy, gọi Gemini bằng secret `GEMINI_API_KEY`.
- Lịch sử chat vẫn ở localStorage của trình duyệt; ảnh đính kèm chỉ nằm trong bộ nhớ phiên và không được lưu vào lịch sử.

## 1. Cấu hình backend (Cloudflare Workers)

Yêu cầu: Node.js LTS và tài khoản Cloudflare. Cài Wrangler:

```bash
npm install -g wrangler
wrangler login
```

Tạo Gemini API Key trong Google AI Studio. Trong thư mục `backend/`, lưu key dưới dạng secret (không dùng `wrangler.toml` để lưu key):

```bash
wrangler secret put GEMINI_API_KEY
```

Dán key khi Wrangler yêu cầu. Kiểm tra `wrangler.toml` và thay `https://YOUR-USERNAME.github.io` bằng origin GitHub Pages thực tế. Nếu website ở URL dạng `https://username.github.io/ten-repo/`, origin vẫn chỉ là `https://username.github.io` (không có path).

Có thể đổi model bằng cách sửa `GEMINI_MODEL` trong `[vars]` thành model đang được bật cho API key/tài khoản Google AI Studio của bạn.

Deploy Worker:

```bash
cd backend
npx wrangler@latest deploy
```

Sau deploy, ghi lại URL dạng `https://medai-api.<subdomain>.workers.dev`.

## 2. Cấu hình frontend

Mở `frontend/config.js`, thay URL placeholder:

```js
window.MEDAI_CONFIG = {
  apiBaseUrl: "https://medai-api.YOUR-SUBDOMAIN.workers.dev"
};
```

Đây là URL công khai, không phải bí mật. Không đặt Gemini API Key ở đây.

## 3. Deploy GitHub Pages

1. Tạo repository GitHub mới (hoặc dùng repository hiện tại).
2. Đưa toàn bộ nội dung thư mục `frontend/` vào thư mục publish của repository. Nếu dùng GitHub Actions, workflow bên dưới deploy thư mục `frontend`.
3. Trong repository, mở **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. Push lên nhánh `main`.
5. Mở URL GitHub Pages và xem trạng thái máy chủ ở thanh bên MedAI.

Workflow có sẵn ở `.github/workflows/deploy-pages.yml`. Nếu repo đang chứa cả thư mục `frontend/` và `backend/`, workflow chỉ publish `frontend/`.

## 4. Kiểm tra sau deploy

- Mở `https://<worker-url>/api/health`: cần trả về `{"status":"ok","service":"medai-api"}`.
- Truy cập website GitHub Pages, trạng thái backend cần chuyển xanh.
- Gửi một câu hỏi thử, kiểm tra tab Network chỉ thấy request đến Worker; không có Gemini API Key trong request hoặc source frontend.
- Thử tải ảnh JPG/PNG/WEBP dưới 5 MB.
- Thử ảnh sai định dạng hoặc trên 5 MB: frontend phải từ chối.
- Kiểm tra giới hạn tốc độ và lỗi khi Gemini hết quota.

## 5. Bảo mật và giới hạn cần biết

- CORS chỉ giới hạn trình duyệt theo origin; **CORS không phải xác thực và không ngăn được client ngoài trình duyệt gọi API**. Rate limit theo IP là lớp giảm lạm dụng cơ bản, có tính xấp xỉ theo từng Cloudflare location và có thể gom nhiều người dùng chung mạng vào một hạn mức. Trước khi quảng bá rộng, nên bổ sung Cloudflare Turnstile hoặc lớp xác thực phù hợp, cảnh báo chi phí/quota và theo dõi usage.
- Worker không lưu nội dung hội thoại vào database/log. Nội dung và ảnh được gửi đến Google Gemini để xử lý; hãy công khai điều này trong chính sách quyền riêng tư và chỉ thu thập dữ liệu tối thiểu.
- Lịch sử chat được lưu cục bộ trên trình duyệt. Không dùng thiết bị dùng chung cho thông tin nhạy cảm; có thể xóa lịch sử bằng chức năng trong app.
- Đây là nền tảng kỹ thuật khởi đầu, **chưa phải thiết bị y tế hoặc phần mềm chẩn đoán được chứng nhận**. Cần rà soát pháp lý, quyền riêng tư, bảo mật và đánh giá lâm sàng trước khi cung cấp dịch vụ y tế thương mại.
- CDN Tailwind/Lucide/Marked/DOMPurify và Google Fonts cần internet. Với phát hành production quy mô lớn, nên pin phiên bản, tự host asset hoặc dùng build pipeline có kiểm soát.

## 6. Cấu trúc

```text
MedAI-production/
├── frontend/
│   ├── index.html
│   └── config.js
├── backend/
│   ├── src/index.js
│   └── wrangler.toml
└── .github/workflows/deploy-pages.yml
```
