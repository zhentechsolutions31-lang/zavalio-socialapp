// Synthesized ringtone (no binary asset required). Plays a repeating two-tone
// ring while an incoming call is ringing.

let audioContext: AudioContext | null = null;
let ringTimer: ReturnType<typeof setInterval> | null = null;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioContext) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    audioContext = new Ctor();
  }
  return audioContext;
}

function beep(
  context: AudioContext,
  start: number,
  duration: number,
  frequency: number,
): void {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = "sine";
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(0.12, start + 0.02);
  gain.gain.linearRampToValueAtTime(0, start + duration);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.03);
}

export function startRingtone(): void {
  const context = getContext();
  if (!context) return;
  if (context.state === "suspended") void context.resume();
  if (ringTimer) return;

  const ring = () => {
    if (!audioContext) return;
    const now = audioContext.currentTime;
    beep(audioContext, now, 0.4, 880);
    beep(audioContext, now + 0.5, 0.4, 660);
  };
  ring();
  ringTimer = setInterval(ring, 2000);
}

export function stopRingtone(): void {
  if (ringTimer) {
    clearInterval(ringTimer);
    ringTimer = null;
  }
}
