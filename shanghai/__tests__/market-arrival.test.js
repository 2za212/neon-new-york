import {afterEach,expect,it,vi} from 'vitest';
import {streetArrival} from '../market-arrival.js';

afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});
function street(kind='market'){
 vi.useFakeTimers();
 const listener=new EventTarget();
 const button={hidden:true},actions={inert:false},journey={inert:false},bar={style:{}},label={};
 const classes=new Set();
 const sheet={classList:{add:name=>classes.add(name),contains:name=>classes.has(name),remove:(...names)=>names.forEach(n=>classes.delete(n))},
  querySelector:s=>s==='button'?button:s==='i'?bar:label,remove:vi.fn()};
 vi.stubGlobal('window',listener);
 vi.stubGlobal('document',{createElement:()=>sheet});
 const render={setArrivalCovered:vi.fn(),streetReadyAt:vi.fn(()=>false),detailStats:{districts:{nearReady:false},
  festival:{active:false,transportReady:false},street:{wanted:2,loaded:2}}};
 const failed=vi.fn(()=>false),retry=vi.fn();
 const ticket=streetArrival({append(){},querySelector:()=>actions},render,{kind,x:143,z:-183,journey,failed,retry});
 let id=0;
 function frame(presentation='ready',dt=16,duplicate=false){
  vi.advanceTimersByTime(dt);
  listener.dispatchEvent(Object.assign(new Event('forgeax:frame-completed'),{detail:{presentation,frameId:duplicate?id:++id}}));
 }
 return {ticket,render,actions,journey,button,sheet,failed,retry,frame,frames(n){for(let i=0;i<n;i++)frame();}};
}
it.each(['street','doorway'])('keeps the %s destination covered until its own surface and fresh frames exist',kind=>{
 const {ticket,render,frame,frames,actions,journey}=street(kind);
 render.detailStats.districts.nearReady=true;frames(8);
 expect(ticket.canPopulate).toBe(false);expect(actions.inert&&journey.inert).toBe(true);
 expect(render.streetReadyAt).toHaveBeenCalledWith(143,-183);
 render.streetReadyAt.mockReturnValue(true);
 frame();frame('ready',16,true);
 expect(ticket.canPopulate).toBe(false);
 frame('pending');frame();expect(ticket.canPopulate).toBe(false);
 frame();expect(ticket.canPopulate).toBe(true);expect(ticket.active).toBe(true);
 frame();expect(ticket.active).toBe(false);
 expect(ticket.report.status).toBe('settled');expect(actions.inert||journey.inert).toBe(false);
 expect(ticket.report.pending).toBe(1);
});
it('warms the market lenses and restarts the follow count on pending frames',()=>{
 const {ticket,render,frame,frames,actions}=street();
 render.streetReadyAt.mockReturnValue(true);
 Object.assign(render.detailStats.festival,{active:true,lanterns:2,road:12});
 frames(6);expect(ticket.preview).toBe(true);
 frame();expect(ticket.preview).toBe(false);expect(ticket.active).toBe(true);
 frames(3);frame('pending');frames(3);expect(ticket.active).toBe(true);
 frame();expect(ticket.active).toBe(false);expect(actions.inert).toBe(false);
 expect(ticket.report.status).toBe('settled');expect(ticket.report.pending).toBe(1);
});
it('can proceed early after the base and releases its listener once',()=>{
 const {ticket,render,frames,frame,actions,button,sheet}=street();
 frames(6);expect(button.hidden).toBe(true);
 render.streetReadyAt.mockReturnValue(true);
 frames(5);expect(button.hidden).toBe(false);button.onclick();frames(5);
 ticket.finish('left');frame('pending');
 expect(ticket.report.status).toBe('skipped');expect(actions.inert).toBe(false);
 expect(ticket.report.pending).toBe(0);expect(sheet.remove).toHaveBeenCalledOnce();
 expect(vi.getTimerCount()).toBe(0);
});
it('does not leave controls locked if optional shops and vehicles never arrive',()=>{
 const {ticket,render,frames,frame}=street();
 render.streetReadyAt.mockReturnValue(true);
 frames(6);frame('ready',6030);frames(4);
 expect(ticket.report.status).toBe('streaming');expect(ticket.active).toBe(false);
 expect(ticket.report.ms).toBeLessThan(6400);
});
it('retries a failed first load, exposes recovery, never times out into open sky',()=>{
 const {ticket,failed,retry,render,button,frames}=street('street');
 failed.mockReturnValue(true);
 vi.advanceTimersByTime(20000);
 expect(retry).toHaveBeenCalledOnce();expect(button.hidden).toBe(false);
 expect(ticket.report.status).toBe('retry');expect(ticket.canPopulate).toBe(false);
 failed.mockReturnValue(false);button.onclick();expect(retry).toHaveBeenCalledTimes(2);
 render.streetReadyAt.mockReturnValue(true);frames(3);
 expect(ticket.report.status).toBe('settled');expect(ticket.report.retries).toBe(2);
});
it('restores a previously disabled HUD and stops timers when travel is cancelled',()=>{
 const {ticket,failed,retry,sheet,render}=street('doorway');
 failed.mockReturnValue(true);ticket.finish('left');
 vi.advanceTimersByTime(20000);
 expect(render.setArrivalCovered.mock.calls).toEqual([[true],[false]]);
 expect(retry).not.toHaveBeenCalled();expect(sheet.remove).toHaveBeenCalledOnce();
});

it('does not turn a pending shader wait or a simulated fleet into a visible market',()=>{
 const {ticket,render,frame,frames}=street();
 render.streetReadyAt.mockReturnValue(true);
 Object.assign(render.detailStats.festival,{active:true,road:8,lanterns:0});
 frames(12);frame('pending',2000);frames(8);
 expect(ticket.preview).toBe(true);
 render.detailStats.festival.lanterns=1;
 frames(2);frame('pending');frames(4);
 expect(ticket.preview).toBe(true);
 frames(5);
 expect(ticket.report.ensembleReady).toBe(true);
 expect(ticket.report.status).toBe('settled');
 expect(render.setArrivalCovered.mock.calls).toEqual([[true],[false]]);
});

it('keeps a progressing renderer covered without a false retry at twelve seconds',()=>{
 const {ticket,render,button,frame,frames,retry}=street();
 render.streetReadyAt.mockReturnValue(true);
 render.reserveReady=false;
 frame('pending',20000);frames(12);
 expect(button.hidden).toBe(true);
 expect(retry).not.toHaveBeenCalled();
 expect(ticket.active).toBe(true);
 render.reserveReady=true;
 Object.assign(render.detailStats.festival,{active:true,road:2,lanterns:1});
 frames(11);
 expect(ticket.report.status).toBe('settled');
});
it('offers a retry for actual route failures while a floor exists',()=>{
 const {ticket,render,button,frame,retry}=street();
 render.streetReadyAt.mockReturnValue(true);
 render.reserveReady=false;render.reserveFailed=true;
 frame('pending',1020);
 expect(ticket.report.status).toBe('retry');
 expect(button.hidden).toBe(false);expect(retry).toHaveBeenCalledOnce();
 ticket.finish('left');
});
