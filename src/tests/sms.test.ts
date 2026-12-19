import { describe, expect, it } from "vitest";
import {
  buildAgentCodeSms,
  fillSmsTemplate,
  interpretBmsSmsResponse,
  normalizeGhanaPhone,
  sanitizeSmsForProvider,
} from "@/lib/sms";

describe("sms helpers", () => {
  it("normalizes Ghana phone numbers", () => {
    expect(normalizeGhanaPhone("024 426 7320")).toBe("0244267320");
    expect(normalizeGhanaPhone("+233244267320")).toBe("0244267320");
    expect(normalizeGhanaPhone("233244267320")).toBe("0244267320");
    expect(normalizeGhanaPhone("bad")).toBeNull();
  });

  it("builds an agent-code message with centre name", () => {
    const msg = buildAgentCodeSms({
      fullName: "Alex Kabujah",
      agentCode: "BA-591",
      centreName: "Achimota Presby (C001)",
      orgName: "NDC",
    });
    expect(msg).toContain("BA-591");
    expect(msg).toContain("Alex");
    expect(msg).toContain("Achimota Presby (C001)");
    expect(msg).toContain("Pass1234");
    expect(msg.toLowerCase()).not.toContain("agent code");
  });

  it("rewrites agent-code wording that the SMS provider blocks", () => {
    expect(
      sanitizeSmsForProvider(
        "Hello Alex, your agent code is PA-100. Default password Pass1234.",
      ),
    ).toBe("Hello Alex, your code is PA-100. Default password Pass1234.");
  });

  it("treats provider fraud blocks and rejected numbers as failures", () => {
    expect(
      interpretBmsSmsResponse(false, 419, {
        error:
          "Your account has been tagged as fraudulent. Call customer support.",
      }),
    ).toMatchObject({
      ok: false,
      error:
        "Your account has been tagged as fraudulent. Call customer support.",
    });
    expect(
      interpretBmsSmsResponse(true, 200, {
        status: "success",
        code: "2000",
        message: "messages sent successfully",
        summary: { total_rejected: 1, numbers_sent: [] },
      }),
    ).toMatchObject({
      ok: false,
      error: "SMS provider rejected the recipient number",
    });
  });

  it("notes when centre is not yet assigned", () => {
    const msg = buildAgentCodeSms({
      fullName: "Alex Kabujah",
      agentCode: "PA-100",
    });
    expect(msg).toContain("will be confirmed");
  });

  it("fills custom templates including centre", () => {
    const msg = fillSmsTemplate(
      "Hi {{first_name}} ({{code}}) at {{centre}} — {{name}}",
      {
        fullName: "Alex Kabujah",
        agentCode: "PA-100",
        centreName: "Labadi Anglican",
      },
    );
    expect(msg).toBe("Hi Alex (PA-100) at Labadi Anglican — Alex Kabujah");
  });
});
