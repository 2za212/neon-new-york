// Prepare the audio device before a cue; resume it from a player's gesture.
export function cultivationAudio(){
 let ctx,muted=localStorage.getItem('shanghai.cultivation.muted')==='1';
 const voices={land:[82,.15,.062],waterLand:[260,.19,.035],wing:[215,.55,.044],charge:[105,.32,.052],thunder:[60,.38,.085],sense:[145,.48,.056],found:[930,.24,.036],step:[110,.045,.025],sword:[640,.11,.045],edge:[380,.22,.065],bolt:[1100,.1,.035],storm:[85,.35,.07],divine:[70,.45,.075],dodge:[720,.1,.025],hit:[170,.08,.045],hurt:[95,.15,.055],health:[560,.15,.04],mana:[780,.15,.04],confirm:[760,.055,.025],awake:[460,.6,.055],break:[330,.8,.06],sample:[950,.13,.035],rat:[260,.18,.03],spore:[380,.24,.03],armor:[130,.3,.045],machine:[920,.18,.035],boss:[65,.48,.06],student:[440,.16,.025]};
 function prepare(){
  if(ctx||muted)return;
  const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(Audio)try{ctx=new Audio();}catch{}
 }
 function unlock(){
  prepare();
  if(ctx?.state==='suspended')return ctx.resume().catch(()=>{});
 }
 function play(kind){if(muted||!ctx||ctx.state!=='running')return;const [hz,duration,volume]=voices[kind]||voices.confirm,t=ctx.currentTime,o=ctx.createOscillator(),gain=ctx.createGain();o.type=['bolt','machine','confirm','mana'].includes(kind)?'sine':'triangle';o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(hz*(['awake','break','health','mana'].includes(kind)?1.6:.45),t+duration);gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(volume,t+.008);gain.gain.exponentialRampToValueAtTime(.0001,t+duration);o.connect(gain);gain.connect(ctx.destination);o.start(t);o.stop(t+duration+.02);o.onended=()=>{o.disconnect();gain.disconnect();};}
 return {prepare,unlock,play,get muted(){return muted;},toggle(){muted=!muted;localStorage.setItem('shanghai.cultivation.muted',muted?'1':'0');return muted;},dispose(){ctx?.close().catch(()=>{});}};
}
