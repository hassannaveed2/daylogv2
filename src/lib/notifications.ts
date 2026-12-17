export type DispatchSlot = 'start_of_day' | 'day_end';

export interface PakistanTimeInfo {
  dateKey: string; // YYYY-MM-DD in GMT+5
  hour: number; // 0..23 in GMT+5
  minute: number; // 0..59 in GMT+5
  second: number; // 0..59 in GMT+5
  formattedClock: string; // e.g. "4:25 PM PKT"
  activeSlot: DispatchSlot | null;
  activeSlotLabel: string | null;
  nextDispatchLabel: string;
}

const PKT_OFFSET_MS = 5 * 60 * 60 * 1000;
export const START_OF_DAY_HOUR_PKT = 10; // 10:00 AM PKT
export const DAY_END_HOUR_PKT = 20; // 8:00 PM PKT

export function getPakistanTimeInfo(now: Date = new Date()): PakistanTimeInfo {
  const pkt = new Date(now.getTime() + PKT_OFFSET_MS);
  const year = pkt.getUTCFullYear();
  const month = String(pkt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(pkt.getUTCDate()).padStart(2, '0');
  const hour = pkt.getUTCHours();
  const minute = pkt.getUTCMinutes();
  const second = pkt.getUTCSeconds();

  const dateKey = `${year}-${month}-${day}`;
  const period = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  const formattedClock = `${hour12}:${String(minute).padStart(2, '0')} ${period} PKT`;

  let activeSlot: DispatchSlot | null = null;
  let activeSlotLabel: string | null = null;

  if (hour === START_OF_DAY_HOUR_PKT) {
    activeSlot = 'start_of_day';
    activeSlotLabel = 'Start of Day · 10:00 AM PKT';
  } else if (hour === DAY_END_HOUR_PKT) {
    activeSlot = 'day_end';
    activeSlotLabel = 'Day End · 8:00 PM PKT';
  }

  let nextDispatchLabel: string;
  if (hour < START_OF_DAY_HOUR_PKT) {
    nextDispatchLabel = 'Next alert today at 10:00 AM PKT';
  } else if (hour === START_OF_DAY_HOUR_PKT) {
    nextDispatchLabel = 'Start-of-day window active · Next at 8:00 PM PKT';
  } else if (hour < DAY_END_HOUR_PKT) {
    nextDispatchLabel = 'Next alert today at 8:00 PM PKT';
  } else if (hour === DAY_END_HOUR_PKT) {
    nextDispatchLabel = 'Day-end window active · Next tomorrow at 10:00 AM PKT';
  } else {
    nextDispatchLabel = 'Next alert tomorrow at 10:00 AM PKT';
  }

  return {
    dateKey,
    hour,
    minute,
    second,
    formattedClock,
    activeSlot,
    activeSlotLabel,
    nextDispatchLabel,
  };
}

export function getSlotStorageToken(pktDateKey: string, slot: DispatchSlot): string {
  return `${pktDateKey}:${slot}`;
}

// Singleton Web Audio API context for gentle notification chimes without external assets
let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

export function unlockNotificationAudio(): void {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  } catch {
    // Ignore audio context restrictions
  }
}

export async function playNotificationChime(): Promise<void> {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const now = ctx.currentTime;
    const notes: ReadonlyArray<{ freq: number; offset: number; duration: number }> = [
      { freq: 880, offset: 0, duration: 0.22 }, // A5
      { freq: 1174.66, offset: 0.13, duration: 0.38 }, // D6
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.offset);

      gain.gain.setValueAtTime(0.0001, now + note.offset);
      gain.gain.exponentialRampToValueAtTime(0.14, now + note.offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.offset + note.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + note.offset);
      osc.stop(now + note.offset + note.duration + 0.02);
    }
  } catch {
    // Ignore autoplay restrictions before user interaction
  }
}
