import { describe, expect, it } from "vitest";
import { POST as demo } from "@/app/api/voice/demo/route";
import { reviewDraft } from "./voice-interpret";
import { readRecording } from "./voice-interpret-input";

function request(seconds: number, origin = "https://kinavi.example") {
  const data = new FormData();
  data.set("purpose", "agent_voice");
  data.set("durationSeconds", String(seconds));
  data.set("file", new File(["bad file".repeat(10)], "voice.webm", { type: "audio/webm" }));
  return new Request("https://kinavi.example/api/voice/demo", {
    method: "POST",
    headers: { origin },
    body: data,
  });
}

describe("voice input", () => {
  it("rejects oversize durations and invalid container headers before contacting Gemini", async () => {
    await expect(readRecording(request(601))).rejects.toThrow(/10 minutes/);
    await expect(readRecording(request(61), "demo")).rejects.toThrow(/one minute/);
    await expect(readRecording(request(60), "demo")).rejects.toThrow(/could not be read/);
  });

  it("rejects third-party demo requests and limits repeated attempts", async () => {
    expect((await demo(request(1, "https://other.example"))).status).toBe(403);
    for (let i = 0; i < 6; i++) expect((await demo(request(61))).status).toBe(400);
    expect((await demo(request(61))).status).toBe(429);
  });
});

describe("voice drafts", () => {
  it("rejects noise, silence and unintelligible recordings", () => {
    expect(() => reviewDraft("agent_voice", { speech: false, text: "Noise" }, 2)).toThrow(/clear speech/);
    expect(() => reviewDraft("agent_voice", { speech: true, text: "[inaudible]" }, 2)).toThrow(/clear speech/);
  });

  it("discards incomplete blood pressure readings without dropping the rest of a check-in", () => {
    const draft = {
      speech: true, text: "My pulse was 78.",
      measurements: { systolic: 110, heartRate: 78 },
    };
    expect(reviewDraft("nori_checkin", draft, 2)).toEqual({
      text: draft.text, measurements: { heartRate: 78 },
    });
    expect(reviewDraft("agent_voice", draft, 2)).toEqual({ text: draft.text });
  });

  it("bounds visit turns, neutralizes inferred roles and falls back to plain text for invalid timing", () => {
    const visit = {
      speech: true, summary: "A greeting", actionItems: [],
      segments: [
        { startSeconds: -0.1, endSeconds: 1, text: "Hello.", speaker: "Doctor" },
        { startSeconds: 1.2, endSeconds: 2.1, text: "Good morning.", speaker: "Speaker 2" },
      ],
    };
    expect(reviewDraft("consultation", visit, 2)).toMatchObject({
      text: "Hello. Good morning.",
      segments: [{ startSeconds: 0, speaker: "Speaker" }, { endSeconds: 2, speaker: "Speaker 2" }],
    });
    expect(reviewDraft("consultation", visit, 1)).toEqual({
      text: "Hello. Good morning.", summary: visit.summary, actionItems: [],
    });
  });
});
