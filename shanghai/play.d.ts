export type ShanghaiEncounter = {
  id: 'school' | 'ferry';
  signal: AbortSignal;
  finish(result: {outcome: 'won' | 'lost' | 'withdrawn'; score?: [number, number]; notes?: Record<string, number | boolean>}): void;
};
export type ShanghaiTransferredController = {
  readonly active: boolean;
  readonly weapon?: null | 'rapier';
  enter(mode: string): Promise<boolean>;
  leave(): unknown;
  tick(dt: number): void;
  getState(): {weapon?: null | 'rapier'; [key: string]: unknown};
  setPaused?(paused: boolean): void;
  setWeapon?(weapon: null | 'rapier'): boolean | Promise<boolean>;
  streetTick?(state: {
    dt: number; position: number[]; heading: number; visible: boolean; grounded: boolean; nativePose: boolean;
    lean: number; bow: number; mode: string; action: string | null;
    motion: {role: string; restart: boolean; rate: number; seek: number; serial: number};
    motionSerial: number; verticalSpeed: number; velocityX: number; velocityZ: number;
    speed: number; moveX: number; moveZ: number; yaw: number; pitch: number;
    cultivation: boolean; city: boolean; cameraPosition?: number[]; cameraQuaternion?: number[]; cameraFov?: number;
  }): void;
};
export function startGame(sim:ReturnType<typeof import('./session.ts').installShanghai>,render:Awaited<ReturnType<typeof import('./native-render.ts').nativeRender>>,options:{graphics:ReturnType<typeof import('./graphics-profile.ts').createGraphicsProfile>;startEncounter?(encounter:ShanghaiEncounter):void | (()=>void); transferred?: ShanghaiTransferredController}):{enterTransferred(mode: string): Promise<boolean>; leaveTransferred(): boolean; inspect():Record<string,unknown>;dispose():void};
