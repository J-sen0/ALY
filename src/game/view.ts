// Phaser 地图场景与 DOM 控制层之间的接口类型
import type { FrictionId } from './level1';

export interface MapView {
  route: 'A' | 'B';
  resolved: FrictionId[];
  current: FrictionId | null;
  skipped: FrictionId[];
  finished: boolean;
}

export interface MoveWaypoint {
  x: number;
  y: number;
}

export interface MoveRequest {
  /** 至少两个点；第 0 个点为起点 */
  waypoints: MoveWaypoint[];
  /** 途经某个航点时停留并提示（用于 F4-B 回头经过已处理 F3） */
  hold?: {
    waypointIndex: number;
    /** 回调提示（Toast 使用完整文案） */
    note: string;
    /** 地图气泡短文案（缺省时使用 note） */
    bubble?: string;
    durationMs?: number;
  };
  /** 是否在到达终点后触发到达反馈 */
  arrival?: boolean;
}
