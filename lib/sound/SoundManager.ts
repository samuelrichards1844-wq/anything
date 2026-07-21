export const SOUND_MANIFEST: Record<string, string> = {
  card_deal:       "/sounds/card-deal.mp3",
  card_play:       "/sounds/card-play.mp3",
  card_draw:       "/sounds/card-draw.mp3",
  pick_penalty:    "/sounds/pick-penalty.mp3",
  turn_notify:     "/sounds/turn-notify.mp3",
  invalid_action:  "/sounds/invalid.mp3",
  win_fanfare:     "/sounds/win-fanfare.mp3",
  lose_sting:      "/sounds/lose-sting.mp3",
  last_card_alert: "/sounds/last-card.mp3",
  button_tap:      "/sounds/tap.mp3",
};

const DEBOUNCE_MS = 80;
const LS_KEY = "celeray-sound";

class SoundManager {
  private initialized = false;
  private lastPlayedAt: Record<string, number> = {};

  private isSSR(): boolean {
    return typeof window === "undefined";
  }

  private initialize(): void {
    if (this.initialized || this.isSSR()) return;
    this.initialized = true;
    for (const path of Object.values(SOUND_MANIFEST)) {
      try {
        const a = new Audio();
        a.preload = "auto";
        a.src = path;
        a.load();
        // Silently absorb 404 / network errors
        a.onerror = null;
      } catch {
        // never throw
      }
    }
  }

  isSoundEnabled(): boolean {
    if (this.isSSR()) return true;
    return localStorage.getItem(LS_KEY) !== "off";
  }

  setSoundEnabled(enabled: boolean): void {
    if (this.isSSR()) return;
    localStorage.setItem(LS_KEY, enabled ? "on" : "off");
  }

  playSound(key: string, opts?: { volume?: number }): void {
    if (this.isSSR() || !this.isSoundEnabled()) return;
    this.initialize();

    const now = Date.now();
    if ((this.lastPlayedAt[key] ?? 0) + DEBOUNCE_MS > now) return;
    this.lastPlayedAt[key] = now;

    const path = SOUND_MANIFEST[key];
    if (!path) return;

    try {
      const audio = new Audio(path);
      audio.volume = Math.max(0, Math.min(1, opts?.volume ?? 1));
      // onerror swallows 404s silently
      audio.onerror = null;
      audio.play().catch(() => {}); // swallow autoplay-blocked rejection
    } catch {
      // never throw
    }
  }
}

const soundManager = new SoundManager();
export default soundManager;
