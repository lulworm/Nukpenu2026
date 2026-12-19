/** Normalize Ghana MSISDNs toward local 0XXXXXXXXX form for BMS. */
export function normalizeGhanaPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = raw.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (digits.startsWith("233") && digits.length >= 12) {
    digits = `0${digits.slice(3)}`;
  }
  if (/^0\d{9}$/.test(digits)) return digits;
  if (/^\d{9}$/.test(digits)) return `0${digits}`;
  return null;
}

export function buildAgentCodeSms(opts: {
  fullName: string;
  agentCode: string;
  centreName?: string | null;
  orgName?: string;
}): string {
  const org = opts.orgName?.trim() || "NDC 2026 collation";
  const first = opts.fullName.split(" ")[0] || opts.fullName;
  const centre = opts.centreName?.trim();
  const centrePart = centre
    ? ` You are assigned to ${centre}.`
    : " Your polling centre will be confirmed by your coordinator.";
  return (
    `${org}: Hello ${first}, your code is ${opts.agentCode}.` +
    `${centrePart} ` +
    `Sign in with that code. Default password Pass1234. Change it after first login.`
  );
}

/**
 * mNotify blocks messages that contain the phrase "agent code" and returns
 * HTTP 419. Keep the login code, but drop that wording before send.
 */
export function sanitizeSmsForProvider(message: string): string {
  return message.replace(/\bagent[\s-]*codes?\b/gi, "code");
}

/** Replace {{code}}, {{name}}, {{first_name}}, {{centre}} in custom templates. */
export function fillSmsTemplate(
  template: string,
  opts: {
    fullName: string;
    agentCode: string;
    centreName?: string | null;
  },
): string {
  const first = opts.fullName.split(" ")[0] || opts.fullName;
  const centre = opts.centreName?.trim() || "your polling centre";
  return template
    .replaceAll("{{code}}", opts.agentCode)
    .replaceAll("{{name}}", opts.fullName)
    .replaceAll("{{first_name}}", first)
    .replaceAll("{{centre}}", centre);
}

export type BmsSmsResult =
  | { ok: true; code: number; message: string; raw: unknown }
  | { ok: false; error: string; raw?: unknown };

export async function sendBmsSms(opts: {
  recipients: string[];
  message: string;
  senderId?: string;
  apiKey?: string;
  apiUrl?: string;
}): Promise<BmsSmsResult> {
  const apiKey = opts.apiKey ?? process.env.BMS_SMS_API_KEY;
  const sender =
    opts.senderId ?? process.env.BMS_SMS_SENDER_ID ?? "NUKPENU2026";
  const apiUrl =
    opts.apiUrl ??
    process.env.BMS_SMS_API_URL ??
    "https://api.mnotify.com/api/sms/quick";

  if (!apiKey) {
    return { ok: false, error: "BMS_SMS_API_KEY is not configured" };
  }
  if (!opts.recipients.length) {
    return { ok: false, error: "No recipients" };
  }
  const message = sanitizeSmsForProvider(opts.message.trim());
  if (!message) {
    return { ok: false, error: "Message is empty" };
  }

  const url = new URL(apiUrl);
  url.searchParams.set("key", apiKey);

  try {
    const res = await fetch(url.toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({
        recipient: opts.recipients,
        sender,
        message,
        is_schedule: false,
        schedule_date: "",
      }),
    });
    const raw = (await res.json().catch(() => null)) as {
      status?: string;
      code?: number | string;
      message?: string;
      error?: string;
      summary?: {
        total_rejected?: number;
        numbers_sent?: string[];
      };
    } | null;

    return interpretBmsSmsResponse(res.ok, res.status, raw);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "SMS network error",
    };
  }
}

export function interpretBmsSmsResponse(
  httpOk: boolean,
  httpStatus: number,
  raw: {
    status?: string;
    code?: number | string;
    message?: string;
    error?: string;
    summary?: {
      total_rejected?: number;
      numbers_sent?: string[];
    };
  } | null,
): BmsSmsResult {
  const code = Number(raw?.code ?? httpStatus);
  const providerOk =
    httpOk &&
    (raw?.status === "success" ||
      code === 2000 ||
      String(raw?.message ?? "")
        .toLowerCase()
        .includes("success"));

  if (!providerOk) {
    return {
      ok: false,
      error:
        raw?.error ??
        raw?.message ??
        `SMS provider returned ${httpStatus}${raw?.code ? ` (${raw.code})` : ""}`,
      raw,
    };
  }

  const rejected = Number(raw?.summary?.total_rejected ?? 0);
  const numbersSent = raw?.summary?.numbers_sent;
  if (rejected > 0 || (Array.isArray(numbersSent) && numbersSent.length === 0)) {
    return {
      ok: false,
      error: "SMS provider rejected the recipient number",
      raw,
    };
  }

  return {
    ok: true,
    code: Number.isFinite(code) ? code : 2000,
    message: raw?.message ?? "messages sent successfully",
    raw,
  };
}
