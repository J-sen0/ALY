// 关卡通关进度：只把「是否已通关」写入 localStorage，供关卡选择面板展示标记。
const STORAGE_KEY = 'yipingfangmi.level-progress.v1';

interface StoredProgress {
  cleared: Record<string, boolean>;
}

function readProgress(): StoredProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { cleared: {} };
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      typeof (parsed as { cleared?: unknown }).cleared !== 'object' ||
      (parsed as { cleared?: unknown }).cleared === null
    ) {
      return { cleared: {} };
    }
    const cleared: Record<string, boolean> = {};
    for (const [id, value] of Object.entries((parsed as StoredProgress).cleared)) {
      if (value === true) cleared[id] = true;
    }
    return { cleared };
  } catch {
    return { cleared: {} };
  }
}

export function isLevelCleared(levelId: string): boolean {
  return readProgress().cleared[levelId] === true;
}

export function markLevelCleared(levelId: string): void {
  try {
    const progress = readProgress();
    if (progress.cleared[levelId]) return;
    progress.cleared[levelId] = true;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // 隐私模式或存储不可用时静默降级：不影响通关流程
  }
}
