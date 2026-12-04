export type ShanghaiEncounter = {
  id: 'school' | 'ferry';
  signal: AbortSignal;
  finish(result: {outcome: 'won' | 'lost' | 'withdrawn'; score?: [number, number]; notes?: Record<string, number | boolean>}): void;
};
export function startGame(sim:ReturnType<typeof import('./session.ts').installShanghai>,render:Awaited<ReturnType<typeof import('./native-render.ts').nativeRender>>,options?:{startEncounter?(encounter:ShanghaiEncounter):void | (()=>void)}):{inspect():Record<string,unknown>;dispose():void};
