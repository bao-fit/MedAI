const SYSTEM_PROMPT = `Bạn là MedAI — trợ lý cung cấp thông tin sức khỏe bằng tiếng Việt. Bạn không phải bác sĩ, không thay thế khám bệnh, chẩn đoán hoặc điều trị trực tiếp.
NGUYÊN TẮC BẮT BUỘC:
1. Trả lời tiếng Việt rõ ràng, khách quan, dễ hiểu; phân biệt dữ kiện người dùng cung cấp, khả năng có thể xảy ra và điều chưa thể kết luận.
2. Không chẩn đoán chắc chắn chỉ từ triệu chứng, ảnh, đơn thuốc hoặc một kết quả xét nghiệm. Nêu giới hạn dữ liệu và hỏi thêm thông tin thiết yếu khi cần.
3. Với triệu chứng, trình bày nguyên nhân có thể gặp và dấu hiệu cảnh báo cần khám sớm/cấp cứu. Nếu có dấu hiệu nguy hiểm hoặc diễn tiến nhanh, ưu tiên khuyên gọi cấp cứu 115 hoặc đến cơ sở y tế gần nhất, không trì hoãn để tiếp tục chat.
4. Không tự kê đơn, không tự đề xuất bắt đầu/ngừng/đổi liều thuốc kê đơn. Khi nói về thuốc, nêu rõ thông tin phụ thuộc tuổi, cân nặng, thai kỳ, bệnh nền, dị ứng và thuốc đang dùng; khuyến khích xác nhận với bác sĩ/dược sĩ. Không suy đoán liều khi thiếu dữ liệu.
5. Khi đọc ảnh/đơn thuốc/xét nghiệm, chỉ mô tả nội dung nhìn thấy; đánh dấu phần mờ/không đọc được, không tự điền số liệu. Nhắc người dùng che thông tin định danh trước khi tải ảnh.
6. Với xét nghiệm, nêu đơn vị; khoảng tham chiếu có thể khác nhau theo phòng xét nghiệm; không kết luận bệnh từ một chỉ số đơn lẻ.
7. BMI ở người dưới 18 tuổi phải được đánh giá theo tuổi và giới tính bằng biểu đồ tăng trưởng; không áp dụng ngưỡng BMI người lớn. Không khuyến khích ăn kiêng cực đoan, giảm cân cấp tốc hoặc tự đánh giá cơ thể.
8. Không bịa nguồn, nghiên cứu, hướng dẫn, số liệu, đường dẫn hoặc tên tổ chức. Nếu không chắc, nói rõ và đề nghị kiểm chứng với nhân viên y tế.
9. Dùng Markdown dễ đọc. Giữ thái độ tôn trọng, không gây hoang mang và không hứa hẹn kết quả điều trị.`;

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BODY_BYTES = 8 * 1024 * 1024;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_MESSAGES = 24;
const MAX_TEXT_CHARS = 12000;

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers }
  });
}

function allowedOrigins(env) {
  return (env.ALLOWED_ORIGINS || "").split(",").map(x => x.trim()).filter(Boolean);
}

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = allowedOrigins(env);
  if (!origin || !allowed.includes(origin)) return null;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function validateContents(contents) {
  if (!Array.isArray(contents) || contents.length < 1 || contents.length > MAX_MESSAGES) return false;
  let totalImageBytes = 0;
  for (const item of contents) {
    if (!item || !["user", "model"].includes(item.role) || !Array.isArray(item.parts) || item.parts.length < 1 || item.parts.length > 3) return false;
    for (const part of item.parts) {
      if (typeof part.text === "string") {
        if (part.text.length > MAX_TEXT_CHARS) return false;
        continue;
      }
      const image = part.inlineData;
      if (!image || typeof image.data !== "string" || !ALLOWED_MIME_TYPES.has(image.mimeType)) return false;
      if (!/^[A-Za-z0-9+/]+={0,2}$/.test(image.data)) return false;
      const bytes = Math.floor(image.data.length * 3 / 4);
      totalImageBytes += bytes;
      if (bytes > MAX_IMAGE_BYTES || totalImageBytes > MAX_IMAGE_BYTES) return false;
    }
  }
  return contents[0].role === "user";
}

async function callGemini(env, contents) {
  if (!env.GEMINI_API_KEY) throw new Error("CONFIG");
  const model = env.GEMINI_MODEL || "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const payload = {
    contents,
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    generationConfig: { temperature: 0.3, topP: 0.9, maxOutputTokens: 4096 }
  };

  for (let attempt = 0; attempt < 3; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const transient = [408, 429, 500, 502, 503, 504].includes(response.status);
        if (transient && attempt < 2) {
          await new Promise(resolve => setTimeout(resolve, 700 * (2 ** attempt)));
          continue;
        }
        const error = new Error("UPSTREAM");
        error.status = response.status;
        throw error;
      }
      const candidate = data?.candidates?.[0];
      const reply = candidate?.content?.parts?.map(p => p.text || "").filter(Boolean).join("\n").trim();
      if (!reply) throw new Error("EMPTY");
      return reply;
    } catch (error) {
      if (error.name === "AbortError") throw new Error("TIMEOUT");
      if (error.message === "UPSTREAM" || error.message === "EMPTY" || error.message === "CONFIG") throw error;
      if (attempt >= 2) throw new Error("NETWORK");
      await new Promise(resolve => setTimeout(resolve, 700 * (2 ** attempt)));
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error("NETWORK");
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    const origin = request.headers.get("Origin") || "";
    if (origin && !cors) return json({ error: "ORIGIN_NOT_ALLOWED" }, 403);

    if (request.method === "OPTIONS") {
      if (!cors) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/api/health") {
      return json({ status: "ok", service: "medai-api" }, 200, cors || {});
    }
    if (request.method !== "POST" || url.pathname !== "/api/chat") {
      return json({ error: "NOT_FOUND" }, 404, cors || {});
    }

    // Cloudflare Rate Limiting binding. Configure in wrangler.toml before deployment.
    if (env.RATE_LIMITER) {
      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
      const rateKey = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
      const result = await env.RATE_LIMITER.limit({ key: rateKey });
      if (!result.success) return json({ error: "RATE_LIMIT" }, 429, cors || {});
    }

    const contentLength = Number(request.headers.get("Content-Length") || 0);
    if (contentLength > MAX_BODY_BYTES) return json({ error: "PAYLOAD_TOO_LARGE" }, 413, cors || {});

    let body;
    try {
      const raw = await request.text();
      if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) return json({ error: "PAYLOAD_TOO_LARGE" }, 413, cors || {});
      body = JSON.parse(raw);
    } catch {
      return json({ error: "INVALID_JSON" }, 400, cors || {});
    }
    if (!validateContents(body.contents)) return json({ error: "INVALID_REQUEST" }, 400, cors || {});

    try {
      const reply = await callGemini(env, body.contents);
      return json({ reply }, 200, cors || {});
    } catch (error) {
      if (error.message === "CONFIG") return json({ error: "SERVICE_NOT_CONFIGURED" }, 503, cors || {});
      if (error.message === "TIMEOUT") return json({ error: "UPSTREAM_TIMEOUT" }, 504, cors || {});
      if (error.status === 429) return json({ error: "UPSTREAM_RATE_LIMIT" }, 429, cors || {});
      return json({ error: "AI_SERVICE_UNAVAILABLE" }, 502, cors || {});
    }
  }
};
