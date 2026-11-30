# MedAI release checklist

- [ ] Thay origin GitHub Pages trong `backend/wrangler.toml`.
- [ ] Cấu hình secret `GEMINI_API_KEY` bằng Wrangler.
- [ ] Xác nhận model Gemini được hỗ trợ cho API key hiện tại.
- [ ] Deploy Cloudflare Worker và kiểm tra `/api/health`.
- [ ] Thay `apiBaseUrl` trong `frontend/config.js`.
- [ ] Bật GitHub Pages bằng GitHub Actions.
- [ ] Kiểm tra chat, ảnh, lịch sử, dark mode, mobile, voice input.
- [ ] Kiểm tra không có API Key trong source, network request hoặc repository.
- [ ] Thiết lập quota/cảnh báo chi phí Google AI và Cloudflare.
- [ ] Công bố chính sách quyền riêng tư và điều khoản sử dụng phù hợp.
- [ ] Trước khi mở công khai: bổ sung Turnstile/xác thực, kiểm thử bảo mật độc lập và rà soát chuyên môn y tế.
