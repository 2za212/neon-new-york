// Desktop orbit uses relative motion when the browser captures the mouse.
// In an embedded player that denies capture, use ordinary canvas motion.
export function createMouseLook(canvas, {listen, look, onUnlock}) {
  const doc=canvas.ownerDocument;
  let enabled=false,engaged=false,owned=false,freeCursor=false,hover=null;

  function release() {
    engaged=false;owned=false;hover=null;freeCursor=true;
    if(doc.pointerLockElement===canvas)doc.exitPointerLock();
  }
  function setEnabled(value) {
    if(enabled===value)return;
    enabled=value;
    if(!enabled)release();
    else freeCursor=false;
  }
  function engage() {
    if(!enabled || engaged)return false;
    engaged=true;freeCursor=false;hover=null;
    canvas.focus({preventScroll:true});
    try {
      // Older browsers return void. A rejected request still leaves hover orbit usable.
      canvas.requestPointerLock?.()?.catch?.(()=>{});
    } catch { /* The embedding site may restrict pointer capture. */ }
    return true;
  }
  listen(doc,'pointerlockchange',()=>{
    if(doc.pointerLockElement===canvas){
      if(!engaged || !enabled){release();return;}
      owned=true;hover=null;
    }else if(owned){
      // A browser can consume Escape itself and only deliver a lock-change event.
      release();
      if(!doc.hidden)onUnlock();
    }
  });
  listen(doc,'mousemove',event=>{
    if(enabled && engaged && doc.pointerLockElement===canvas)look(event.movementX,event.movementY);
  });
  listen(canvas,'pointermove',event=>{
    if(!enabled || freeCursor || event.pointerType!=='mouse' || doc.pointerLockElement)return;
    if(hover)look(event.clientX-hover.x,event.clientY-hover.y);
    hover={x:event.clientX,y:event.clientY};
  });
  listen(canvas,'pointerleave',()=>{hover=null;});
  listen(doc,'keydown',event=>{
    if(event.key==='Alt' && !event.repeat && engaged){
      event.preventDefault();
      release();
    }
  });
  listen(doc.defaultView,'blur',release);
  listen(doc,'visibilitychange',()=>{if(doc.hidden)release();});
  return {setEnabled,engage,release,get enabled(){return enabled;}};
}
