import {afterEach,expect,it,vi} from 'vitest';
import {createGraphicsProfile} from '../graphics-profile.ts';

const width='data-forgeax-render-width-limit',height='data-forgeax-render-height-limit';
function setup(mobile:boolean,saved:string|null=null){
 const attributes=new Map<string,string>();
 const setAttribute=vi.fn((key:string,value:string)=>attributes.set(key,value));
 const removeAttribute=vi.fn((key:string)=>attributes.delete(key));
 const target=new EventTarget();
 const store=vi.fn();
 vi.stubGlobal('localStorage',{getItem:()=>saved,setItem:store});
 vi.stubGlobal('matchMedia',()=>({matches:mobile}));
 const canvas=Object.assign(target,{setAttribute,removeAttribute});
 return {attributes,store,target,profile:createGraphicsProfile(canvas as unknown as Element)};
}
afterEach(()=>vi.unstubAllGlobals());

it('keeps the original mobile render buffer and full presentation in Auto',()=>{
 const {attributes,profile,store}=setup(true);
 expect(profile.reduced).toBe(false);
 expect(profile.pacedStreaming).toBe(true);
 expect(profile.fullPresentation).toBe(true);
 expect(profile.label).toContain('自动（标准画质）');
 expect(attributes.get(width)).toBe('864');
 expect(attributes.get(height)).toBe('486');
 profile.cycle();
 expect(profile.reduced).toBe(false);
 expect(profile.pacedStreaming).toBe(false);
 expect(profile.fullPresentation).toBe(true);
 expect(attributes.get(width)).toBe('1280');
 expect(store).toHaveBeenCalledWith('shanghai-pearl.graphics','standard');
 profile.cycle();
 expect(profile.reduced).toBe(true);
 expect(profile.fullPresentation).toBe(false);
 expect(profile.label).toContain('流畅（降低画质）');
 expect(attributes.get(width)).toBe('720');
 profile.cycle();
 expect(profile.reduced).toBe(false);
 expect(profile.pacedStreaming).toBe(true);
 expect(profile.fullPresentation).toBe(true);
 expect(attributes.get(width)).toBe('864');
 expect(store).toHaveBeenLastCalledWith('shanghai-pearl.graphics','auto');
 profile.dispose();
 expect(attributes.size).toBe(0);
});

it('adapts resolution only in explicitly selected Flow mode',()=>{
 const {attributes,target,profile}=setup(true);
 let frameId=0,now=100;
 function present(count:number,gap:number){
  for(let i=0;i<count;i++){
   now+=gap;
   const event=new CustomEvent('forgeax:frame-completed',{detail:{presentation:'ready',frameId:++frameId}});
   Object.defineProperty(event,'timeStamp',{value:now});
   target.dispatchEvent(event);
  }
 }
 present(180,30);
 expect(attributes.get(width)).toBe('864');
 profile.cycle();
 present(180,30);
 expect(attributes.get(width)).toBe('1280');
 profile.cycle();
 present(58,30);
 expect(attributes.get(width)).toBe('608');
 present(100,12);
 expect(attributes.get(width)).toBe('608');
 present(530,12);
 expect(attributes.get(width)).toBe('720');
 profile.cycle();
 present(160,31);
 expect(attributes.get(width)).toBe('864');
 profile.dispose();
});

it('uses standard quality on desktop and honors an existing mobile preference',()=>{
 const desktop=setup(false);
 expect(desktop.profile.reduced).toBe(false);
 expect(desktop.profile.fullPresentation).toBe(true);
 expect(desktop.attributes.size).toBe(0);
 const mobile=setup(true,'standard');
 expect(mobile.profile.reduced).toBe(false);
 expect(mobile.profile.fullPresentation).toBe(true);
 expect(mobile.attributes.get(width)).toBe('1280');
});

it('scales only pixels on sustained desktop load and recovers without changing the save',()=>{
 vi.stubGlobal('innerWidth',1600);
 vi.stubGlobal('devicePixelRatio',1);
 const {attributes,target,profile,store}=setup(false);
 let frameId=0,now=100;
 function present(n:number,gap:number){
  for(let i=0;i<n;i++){
   const event=new CustomEvent('forgeax:frame-completed',{detail:{presentation:'ready',frameId:++frameId}});
   Object.defineProperty(event,'timeStamp',{value:now+=gap});
   target.dispatchEvent(event);
  }
 }
 present(55,34);
 expect(attributes.size).toBe(0);
 present(24,34);
 expect(attributes.get(width)).toBe('1376');
 expect(profile.fullPresentation).toBe(true);
 expect(store).not.toHaveBeenCalled();
 present(1100,12);
 expect(attributes.size).toBe(0);
 profile.cycle();
 present(240,34);
 expect(attributes.size).toBe(0);
 profile.dispose();
});
