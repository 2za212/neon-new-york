export function movementAxes(keys,stick,arrows=true){
  const held=(letter,arrow)=>Number(keys.has(letter)||(arrows&&keys.has(arrow)));
  return {x:held('KeyD','ArrowRight')-held('KeyA','ArrowLeft')+stick.x,
    z:held('KeyS','ArrowDown')-held('KeyW','ArrowUp')+stick.z};
}

// The stick owns a single pointer so the other thumb can act or turn the camera.
export function mountStick(host) {
  host.classList.add('game-stick');
  host.innerHTML = '<span class="stick-thumb" aria-hidden="true"></span>';
  const thumb = host.firstElementChild;
  const axis = {x:0, z:0};
  let pointer = null, centerX = 0, centerY = 0, radius = 1, thumbTravel = 0;
  let thumbFrame = null;

  function drawThumb() {
    thumbFrame = null;
    thumb.style.transform = `translate(${axis.x * thumbTravel}px, ${axis.z * thumbTravel}px)`;
  }

  function update(event) {
    if (event.pointerId !== pointer) return;
    const dx = (event.clientX - centerX) / radius;
    const dz = (event.clientY - centerY) / radius;
    const length = Math.hypot(dx, dz);
    const scale = Math.max(1, length);
    axis.x = length < .13 ? 0 : dx / scale;
    axis.z = length < .13 ? 0 : dz / scale;
    if (thumbFrame === null) thumbFrame = requestAnimationFrame(drawThumb);
  }
  function reset() {
    const old = pointer;
    pointer = null;
    axis.x = axis.z = 0;
    if (thumbFrame !== null) cancelAnimationFrame(thumbFrame);
    thumbFrame = null;
    window.removeEventListener('resize', reset);
    thumb.style.transform = '';
    delete host.dataset.held;
    if (old !== null && host.hasPointerCapture(old)) host.releasePointerCapture(old);
  }
  host.onpointerdown = event => {
    if (pointer !== null || event.button !== 0) return;
    event.preventDefault();
    const rect = host.getBoundingClientRect();
    if (!rect.width) return;
    centerX = rect.left + rect.width / 2;
    centerY = rect.top + rect.height / 2;
    radius = rect.width * .33;
    thumbTravel = host.clientWidth * .33;
    pointer = event.pointerId;
    host.setPointerCapture(pointer);
    window.addEventListener('resize', reset);
    host.dataset.held = '';
    update(event);
  };
  host.onpointermove = update;
  host.onpointerup = host.onpointercancel = host.onlostpointercapture = event => {
    if (event.pointerId === pointer) reset();
  };
  return {axis, reset};
}
