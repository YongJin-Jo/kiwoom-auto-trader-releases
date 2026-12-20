// 주식비서 랜딩 신청 폼 수신 Worker
// 랜딩에서 POST한 신청을 검증한 뒤 Cloudflare Email Routing(send_email)으로 운영자 메일에 전달한다.
import { EmailMessage } from "cloudflare:email";

const MAX_BODY_BYTES = 8 * 1024;
const MAX_FIELD_LENGTH = 300;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGINS || "")
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
    const originAllowed = allowed.includes(origin);
    const cors = corsHeaders(originAllowed ? origin : allowed[0] || "");

    if (request.method === "OPTIONS") {
      return new Response(null, { status: originAllowed ? 204 : 403, headers: cors });
    }

    if (request.method !== "POST") {
      return json({ success: false, message: "method_not_allowed" }, 405, cors);
    }

    // 허용된 랜딩 출처에서 온 요청만 받는다
    if (!originAllowed) {
      return json({ success: false, message: "origin_not_allowed" }, 403, cors);
    }

    // Origin 헤더는 위조할 수 있으므로 IP별 속도 제한으로 메일 폭탄을 막는다
    if (env.APPLY_LIMITER) {
      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      const { success } = await env.APPLY_LIMITER.limit({ key: ip });
      if (!success) {
        return json({ success: false, message: "too_many_requests" }, 429, cors);
      }
    }

    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) {
      return json({ success: false, message: "payload_too_large" }, 413, cors);
    }

    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      return json({ success: false, message: "invalid_json" }, 400, cors);
    }

    // 봇이 채우는 숨김 필드가 있으면 조용히 성공 처리하고 발송하지 않는다
    if (clean(data.website)) {
      return json({ success: true }, 200, cors);
    }

    const apply = {
      email: clean(data.email),
      machineId: clean(data.machine_id),
      remote: data.remote_support === true,
      phone: clean(data.phone),
      remoteNote: clean(data.remote_note),
    };

    const error = validate(apply);
    if (error) {
      return json({ success: false, message: error }, 400, cors);
    }

    try {
      await sendMail(env, apply, request);
    } catch (err) {
      console.error("send_email failed", err && err.message);
      return json({ success: false, message: "send_failed" }, 502, cors);
    }

    return json({ success: true }, 200, cors);
  },
};

function validate(apply) {
  if (apply.email && !EMAIL_RE.test(apply.email)) {
    return "invalid_email";
  }
  if (apply.remote) {
    const digits = apply.phone.replace(/\D/g, "");
    if (digits.length < 9 || digits.length > 11) {
      return "invalid_phone";
    }
  } else if (!apply.email) {
    return "email_required";
  }
  return "";
}

async function sendMail(env, apply, request) {
  const contact = apply.remote
    ? apply.phone + (apply.email ? " / " + apply.email : "")
    : apply.email;
  const subject = apply.remote
    ? "[주식비서] 원격지원 + 7일 체험 요청 - " + contact
    : "[주식비서] 7일 무료 체험 키 요청 - " + contact;

  const lines = [
    "신청 구분: " + (apply.remote ? "무료 체험 (7일) + 원격지원" : "무료 체험 (7일)"),
    "받을 이메일: " + (apply.email || "(미입력)"),
    "PC 고유번호: " + (apply.machineId || "(설치 전 미입력)"),
    "원격지원 신청: " + (apply.remote ? "신청함" : "신청 안 함"),
  ];
  if (apply.remote) {
    lines.push("연락받을 휴대폰 번호: " + apply.phone);
    lines.push("희망 통화·원격 시간: " + (apply.remoteNote || "(미입력)"));
  }
  lines.push("");
  lines.push("접수 시각(KST): " + new Date().toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }));
  lines.push("접속 국가: " + ((request.cf && request.cf.country) || "-"));

  const headers = [
    "From: 주식비서 신청 <" + env.MAIL_FROM + ">",
    "To: " + env.MAIL_TO,
    "Subject: " + encodeHeader(subject),
    "Message-ID: <" + crypto.randomUUID() + "@" + env.MAIL_FROM.split("@")[1] + ">",
    "Date: " + new Date().toUTCString(),
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
  ];
  // 신청자 이메일이 있으면 바로 답장할 수 있게 한다
  if (apply.email) {
    headers.splice(2, 0, "Reply-To: " + apply.email);
  }

  const mime = headers.join("\r\n") + "\r\n\r\n" + wrapBase64(toBase64(lines.join("\n")));
  const message = new EmailMessage(env.MAIL_FROM, env.MAIL_TO, mime);
  await env.MAILER.send(message);
}

function clean(value) {
  if (typeof value !== "string") return "";
  // 헤더 주입을 막기 위해 줄바꿈을 제거하고 길이를 제한한다
  return value.replace(/[\r\n]+/g, " ").trim().slice(0, MAX_FIELD_LENGTH);
}

function toBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function wrapBase64(b64) {
  return b64.replace(/.{1,76}/g, "$&\r\n");
}

function encodeHeader(text) {
  return "=?UTF-8?B?" + toBase64(text) + "?=";
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(body, status, headers) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
  });
}
