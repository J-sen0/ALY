// localStorage 自动存档 / 读档
import { normalizeState, type GameState } from './engine';

export const SAVE_KEY = 'yipingfangmi.level1.prototype.v1';
const SAVE_VERSION = 1;

interface SavedPayload {
  version: number;
  started: boolean;
  history: Array<{ pointId: string; choiceKey: string }>;
  advicePointId: string | null;
  muted: boolean;
  savedAt: string;
}

export function loadGame(): GameState | null {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedPayload>;
    if (!parsed || parsed.version !== SAVE_VERSION) return null;
    return normalizeState({
      started: parsed.started,
      history: parsed.history as GameState['history'],
      advicePointId: (parsed.advicePointId ?? null) as GameState['advicePointId'],
      muted: parsed.muted,
    });
  } catch {
    return null;
  }
}

export function saveGame(state: GameState): void {
  try {
    const payload: SavedPayload = {
      version: SAVE_VERSION,
      started: state.started,
      history: state.history,
      advicePointId: state.advicePointId,
      muted: state.muted,
      savedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  } catch {
    // 隐私模式或存储已满时忽略，不影响当前游玩
  }
}

export function clearGame(): void {
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch {
    // 忽略
  }
}
