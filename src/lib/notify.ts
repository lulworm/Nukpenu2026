/** Short UI beep for toast / live alerts. */
export function playNotifySound(kind: "info" | "success" | "warn" | "error" = "info") {
  if (typeof window === "undefined") return;
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const freqs = { info: 880, success: 988, warn: 660, error: 420 } as const;
    osc.type = kind === "error" ? "square" : "sine";
    osc.frequency.value = freqs[kind];
    gain.gain.value = 0.04;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
    osc.stop(ctx.currentTime + 0.24);
    void ctx.resume();
    window.setTimeout(() => void ctx.close(), 400);
  } catch {
    // Audio may be blocked until a user gesture.
  }
}
