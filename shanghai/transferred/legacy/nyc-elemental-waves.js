import * as T from 'three';

const perElementLimit = 4;
const clamp = T.MathUtils.clamp;
const palettes = {
  water: ['#075980', '#17d4da', '#e2ffff'],
  fire: ['#aa2215', '#ff751e', '#ffef92'],
};

const unfoldDistance = .16; // Fraction of flight spent opening from the blade.
const authoredGrowthStart = .035;
export const authoredOpenEnd = .23;
const crestDepth = {water: .60, fire: .53};
const ribbonRows = 12;
const cuttingBand = .25; // First three mesh rows form the solid, hittable cutting edge.
const wakeSweep = .18; // Keep the trailing mesh attached to the inside of the moving blade.
const rangeFade = .62;
const frontFade = .18, wingFade = .26;
const zero = new T.Vector3();
const localY = new T.Vector3(0, 1, 0);
export function waveCrestDepth(element, progress) {
  return crestDepth[element] * T.MathUtils.smoothstep(progress, 0, unfoldDistance);
}

export function waveWidthAt(bladeLength, width, progress) {
  const opening = T.MathUtils.smoothstep(progress, 0, unfoldDistance);
  return T.MathUtils.lerp(bladeLength, width, opening);
}

function openingAt(profile, progress) {
  return profile.authoredTrail ? T.MathUtils.smoothstep(progress, authoredGrowthStart, authoredOpenEnd)
    : T.MathUtils.smoothstep(progress, 0, unfoldDistance);
}

function revealedStroke(profile, opening) {
  const drawn = profile.reveal ?? T.MathUtils.lerp(profile.phase ?? 1, 1, opening);
  const interval = profile.interval;
  return interval ? clamp((drawn-interval.start)/(interval.end-interval.start),0,1) : clamp(drawn,0,1);
}

// Points are in the release frame, in metres. Reveal the future part of the
// swing progressively; at release the last visible point is the live sword tip.
// Row 0 is the blade-tip trace and row 1 is the inside of the luminous band.
export function sampleWaveEdge(out, profile, u, progress, row = 0) {
  const {tips, bases, times, center = zero, scale = 1} = profile;
  const opening = openingAt(profile, progress);
  const along = clamp(u, 0, 1);
  const t = along * revealedStroke(profile, opening);
  const last = tips.length - 1;
  let i = Math.min(Math.floor(t * last), last - 1), f = t * last - i;
  if (times?.length === tips.length) {
    let low = 0, high = last;
    while (high - low > 1) {
      const mid = (low + high) >> 1;
      if (times[mid] <= t) low = mid;
      else high = mid;
    }
    i = low;
    const span = times[i + 1] - times[i];
    f = span > 0 ? clamp((t - times[i]) / span, 0, 1) : 0;
  }
  out.lerpVectors(tips[i], tips[i + 1], f);
  if (row > 0) {
    // The two socket rails describe the actual swept surface, including the cut ends.
    const width = profile.authoredTrail ? clamp(row, 0, 1)
      : .42 * clamp(row, 0, 1) * Math.sqrt(Math.max(0, Math.sin(Math.PI * along)));
    if (bases?.length === tips.length) {
      out.x += (T.MathUtils.lerp(bases[i].x, bases[i + 1].x, f) - out.x) * width;
      out.y += (T.MathUtils.lerp(bases[i].y, bases[i + 1].y, f) - out.y) * width;
      out.z += (T.MathUtils.lerp(bases[i].z, bases[i + 1].z, f) - out.z) * width;
    } else out.lerp(center, width);
  }
  // Interpolate between the recorded local point and its expanded, centred
  // flight position. At opening=0 the translation and scale cancel completely.
  return out.multiplyScalar(T.MathUtils.lerp(1, scale, opening)).addScaledVector(center, -scale * opening);
}

// At release the leading row lies exactly on the blade from guard to tip.
// The shader curls it backwards as the wave leaves the weapon.
function makeRibbon(fire) {
  const segments = fire ? 96 : 72, rows = ribbonRows, positions = [], uv = [], indices = [];
  for (let i = 0; i <= segments; i++) {
    const u = i / segments, s = 2 * u - 1;
    const envelope = Math.sqrt(Math.sin(Math.PI * u));
    for (let j = 0; j <= rows; j++) {
      const back = j / rows;
      positions.push(.5 * s, 0, -.045 * envelope * back);
      uv.push(u, back);
      if (i === segments || j === rows) continue;
      const a = i * (rows + 1) + j, b = a + rows + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  // Include the GPU-displaced trailing edge in Three's frustum test.
  geometry.boundingSphere = new T.Sphere(new T.Vector3(0, 0, -.65), 1.55);
  return geometry;
}

const vertexShader = `
  uniform float clock, spread, arcDepth, traced, authored, strokeFraction, rangeLeft, casterFront, casterSide;
  uniform vec3 flightDirection, gravityUp, rangeDirection, sideDirection;
  varying vec2 st;
  varying vec2 fromCaster;
  varying float crest, flow, remainingRange;
  void main() {
    st = uv;
    float u = uv.x, back = uv.y;
    float stroke = authored > .5 ? u*strokeFraction : u;
    float envelope = sqrt(max(0.0, sin(3.14159265*u)));
    float tail = traced > .5 ? max(0.0, (back-${cuttingBand})/(1.0-${cuttingBand})) : back;
    float wake = smoothstep(.08, 1.0, tail)*envelope*spread;
    vec3 p = position;
    vec3 side = cross(gravityUp, flightDirection);
    float span = 2.0*u - 1.0;
    if (traced < .5) p.z = mix(p.z, -arcDepth*span*span - .30*envelope*back, spread);
    else if (authored < .5) p -= flightDirection*(.30*envelope*tail*spread);
    // Constant phase moves away from the cutting edge as the game clock advances.
    #ifdef FIRE
      flow = back*8.0 - clock*15.0 + 7.5*stroke;
      float curl = sin(flow + 11.0*stroke);
      float flame = .5 + .5*sin(38.0*stroke + 1.5*sin(13.0*stroke) + .68*curl);
      crest = flame*flame;
      if (authored > .5) {
        p -= flightDirection*wake*(.11 + .38*crest);
        p += gravityUp*wake*(.015 + .095*crest);
      } else {
        p -= flightDirection*wake*(.18 + crest*(.90 + .15*sin(flow)));
        p += gravityUp*(-.09*envelope*sin(3.14159*tail)*spread + wake*tail*(.04 + crest*(.64 + .15*curl)));
      }
      p += side*wake*(.027*sin(flow) + .016*crest*curl);
    #else
      flow = back*7.5 - clock*12.0 + 5.0*stroke;
      float swell = .5 + .5*cos(22.0*stroke + 1.7*sin(9.0*stroke) + .56*sin(flow));
      crest = swell*swell;
      if (authored > .5) {
        p -= flightDirection*wake*(.08 + .23*crest);
        p += gravityUp*wake*(.022*sin(flow)-.045);
      } else {
        p -= flightDirection*wake*(.21 + crest*.53 + .08*cos(flow + 12.0*u));
        p += gravityUp*(.07*envelope*sin(3.14159*tail)*spread + wake*(.11*sin(flow) - .16));
      }
      p += side*wake*.042*sin(flow + 8.0*u);
    #endif
    float forward = dot(p,rangeDirection);
    remainingRange = rangeLeft - forward;
    fromCaster = vec2(forward - casterFront, dot(p,sideDirection) - casterSide);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0);
  }`;
const fragmentShader = `
  uniform vec3 deep, body, edge;
  uniform float opacity, authored, clock, strokeFraction, spread, casterHalfWidth;
  varying vec2 st;
  varying vec2 fromCaster;
  varying float crest, flow, remainingRange;
  void main() {
    float u=st.x, back=st.y;
    if (authored > .5) {
      // Evaluate at each shaded point, including the displaced flame and foam.
      // The two wings can light up while the returning middle is still hidden.
      float clearBody = max(smoothstep(0.0,${frontFade},fromCaster.x),
        smoothstep(0.0,${wingFade},abs(fromCaster.y)-casterHalfWidth));
      if (remainingRange<=0.0 || clearBody<=0.0) discard;
      float band = min(1.0,back/${cuttingBand});
      float tail = max(0.0,(back-${cuttingBand})/(1.0-${cuttingBand}));
      // Keep the pattern attached to each recorded section as the sword draws
      // more of the arc. Only its internal currents and trailing tips advect.
      float stroke = u*strokeFraction;
      float cap = smoothstep(0.0,.075,min(u,1.0-u));
      float depth = (band+.54*tail)/mix(.35,1.0,cap);
      float seed = 34.0*stroke + 1.8*sin(11.0*stroke);
      float alpha;
      vec3 tint;
      #ifdef FIRE
        float eddy = .5+.5*sin(seed + 3.3*depth + .88*sin(8.0*depth-clock*11.0));
        float tongue = .33+.91*eddy*eddy;
        float flame = 1.0-smoothstep(tongue-.12,tongue+.15,depth);
        float core = 1.0-smoothstep(.06,.24+.10*eddy,depth);
        float hotLine = .15+.29*eddy+.045*sin(10.0*depth-clock*14.0);
        float hot = 1.0-smoothstep(.014,.074,abs(depth-hotLine));
        tint = mix(deep,body,flame*(.48+.48*eddy));
        tint = mix(tint,vec3(1.0,.41,.035),flame*(1.0-smoothstep(.18,.6,depth)));
        tint = mix(tint,edge,max(core,.75*hot*flame));
        alpha = mix(.22,.94,flame) * (1.0-smoothstep(.78,1.26,depth-.30*eddy));
        if (tail>0.0) {
          tint = mix(body,vec3(1.0,.43,.035),crest*.6);
          alpha = (.08+.68*crest)*(1.0-smoothstep(.12,.34+.64*crest,tail))*cap*spread;
        }
      #else
        float current = 16.0*depth - clock*7.0 + 2.7*sin(12.0*stroke + depth*2.0) + 9.0*stroke;
        float ripple = .5+.5*cos(current);
        float foam = smoothstep(.90,.998,ripple)*(.27+.73*crest);
        float edgeFoam = 1.0-smoothstep(.035,.14,depth);
        tint = mix(body,deep,smoothstep(.20,1.05,depth));
        tint = mix(tint,edge,max(.92*edgeFoam,.83*foam));
        alpha = (.66+.24*ripple) * (1.0-smoothstep(.73,1.13,depth));
        if (tail>0.0) {
          tint = mix(body,edge,foam);
          alpha = (.13+.28*foam)*(1.0-smoothstep(.08,.46+.48*crest,tail))*cap*spread;
        }
      #endif
      gl_FragColor=vec4(tint,alpha*opacity*clearBody*smoothstep(0.0,${rangeFade},remainingRange));
      #include <colorspace_fragment>
      return;
    }
    float leading = 1.0-smoothstep(.11,.28,back);
    float hem = 1.0-smoothstep(.72,1.0,back);
    vec3 color = mix(body,deep,smoothstep(.2,.91,back));
    #ifdef FIRE
      float ember = .5+.5*sin(flow + 2.0*sin(19.0*u));
      float heat = smoothstep(.42,.90,crest + .25*ember - .35*back);
      float filament = smoothstep(.58,.99,sin(59.0*u + 1.6*sin(flow + 8.0*u)));
      color = mix(color,edge,.52*heat*ember + .41*filament*crest);
      float alpha = .95 - back*(.61 - .28*heat);
    #else
      float ripple = flow*2.0 + 1.40*sin(19.0*u + back*1.5) + .52*sin(38.0*u);
      float spray = .5+.5*sin(26.0*u - flow*.62);
      float foam = smoothstep(.88,.99,cos(ripple)) * (.24 + .76*spray);
      // Thin curling streams stay legible in the clear intervals between ripples.
      float stream = sin(47.0*u + 1.25*sin(17.0*u) + 1.1*sin(flow + 5.0*u));
      float glint = smoothstep(.74,.99,stream)*(.27+.73*crest)*(.72+.28*sin(flow));
      color = mix(color,edge,min(.92,.79*foam + .60*glint));
      float tail = smoothstep(.22,.85,back);
      float alpha = mix(.90, .18 + .22*crest + .22*glint + .19*foam, tail);
    #endif
    color = mix(color,edge,leading);
    gl_FragColor = vec4(color,hem*alpha*opacity);
    #include <colorspace_fragment>
  }`;

export function createElementalWaveVisuals(scene) {
  // Projectiles are usually attached to the combat effects group. Its
  // containing scene owns the island marker, including on repeat entry.
  let room=scene;
  while(room.parent&&!room.isScene)room=room.parent;
  const island=!!room.userData?.islandFeedback;
  const root = new T.Group();
  root.name = '持剑 · 元素剑气';
  root.userData.excludeFromAO = true;
  scene.add(root);
  const slots = {water: [], fire: []};
  const ribbons = {}, particleGeometry = new T.OctahedronGeometry(1, 0);
  const dummy = new T.Object3D();
  const outer = new T.Vector3(), inner = new T.Vector3(), point = new T.Vector3(), side = new T.Vector3();
  let serial = 0, disposed = false;

  function makeSlot(element) {
    const fire = element === 'fire';
    const [deep, body, edge] = palettes[element].map(hex => new T.Color(hex));
    const material = new T.ShaderMaterial({vertexShader, fragmentShader, defines: fire ? {FIRE: 1} : {},
      uniforms: {glyph:{value:0},deep: {value: deep}, body: {value: body}, edge: {value: edge},
        clock: {value: 0}, opacity: {value: 1}, spread: {value: 0}, arcDepth: {value: crestDepth[element]}, traced: {value: 0},
        flightDirection: {value: new T.Vector3(0, 0, 1)}, gravityUp: {value: localY.clone()},
        authored: {value: 0}, strokeFraction: {value: 1}, rangeLeft:{value:1}, rangeDirection:{value:new T.Vector3()},
        casterFront:{value:-1}, casterSide:{value:0}, casterHalfWidth:{value:0}, sideDirection:{value:new T.Vector3()}},
      side: T.DoubleSide, transparent: true, depthWrite: false, toneMapped: false, forceSinglePass: true});
    const ribbon = new T.Mesh(ribbons[element] ??= makeRibbon(fire), material);
    ribbon.name = fire ? '火刃与焰舌' : '水刃与泡沫';
    const flecks = new T.InstancedMesh(particleGeometry, new T.MeshBasicMaterial({
      transparent: true, depthWrite: false, toneMapped: false}), island?(fire?38:29):(fire ? 14 : 11));
    flecks.name = fire ? '飞散火星' : '飞溅水滴';
    flecks.instanceMatrix.setUsage(T.DynamicDrawUsage);
    flecks.frustumCulled = false;
    const color = new T.Color();
    for (let i = 0; i < flecks.count; i++) {
      flecks.setColorAt(i, color.copy(body).lerp(edge, (fire ? 0 : .32) + (i % 4) * .20));
    }
    const group = new T.Group();
    group.name = fire ? '火属性剑气' : '水属性剑气';
    group.visible = false;
    group.add(ribbon, flecks);
    root.add(group);
    return {group, ribbon, flecks, fire, id: 0, handle: null, age: 0, width: 1, bladeLength: 1,
      profile: null, profileGeometry: null, shapeProgress: -1, shapeReveal: -1};
  }

  function setProfile(slot, element, profile) {
    slot.profile = profile?.tips?.length >= 2 ? profile : null;
    slot.shapeProgress = -1;
    slot.shapeReveal = -1;
    const uniforms = slot.ribbon.material.uniforms;
    uniforms.traced.value = slot.profile ? 1 : 0;
    uniforms.authored.value = slot.profile?.authoredTrail ? 1 : 0;
    uniforms.strokeFraction.value = 1;
    uniforms.rangeDirection.value.copy(profile?.localAim ?? zero);
    uniforms.rangeLeft.value = profile?.rangeFromOrigin ?? 1;
    uniforms.casterFront.value = -1e4;
    uniforms.casterSide.value = 0;
    uniforms.casterHalfWidth.value = profile?.clearance?.halfWidth ?? 0;
    uniforms.sideDirection.value.copy(profile?.localSide ?? zero);
    uniforms.flightDirection.value.set(0, 0, 1);
    uniforms.gravityUp.value.copy(slot.profile?.up ?? localY);
    if (!slot.profile) {
      slot.ribbon.geometry = ribbons[element];
      return;
    }
    if (!slot.profileGeometry) {
      slot.profileGeometry = ribbons[element].clone();
      slot.profileGeometry.attributes.position.setUsage(T.DynamicDrawUsage);
    }
    slot.ribbon.geometry = slot.profileGeometry;
    // Enclose both release and flight shapes once per cast, with room for the
    // trailing spray and fire tongues displaced by the vertex shader.
    let maxRadiusSq = 0;
    for (const points of [profile.tips, profile.bases ?? []]) for (const p of points) {
      point.copy(p).sub(profile.center ?? zero).multiplyScalar(profile.scale ?? 1);
      maxRadiusSq = Math.max(maxRadiusSq, p.lengthSq(), point.lengthSq());
    }
    slot.profileGeometry.boundingSphere.center.set(0, 0, 0);
    slot.profileGeometry.boundingSphere.radius = Math.sqrt(maxRadiusSq) + 2.5;
  }

  function updateProfile(slot, flight) {
    const profile = slot.profile;
    const progress = Math.min(flight, profile.authoredTrail ? authoredOpenEnd : unfoldDistance);
    const reveal = revealedStroke(profile, openingAt(profile, progress));
    if (progress === slot.shapeProgress && reveal === slot.shapeReveal) return;
    slot.shapeProgress = progress;
    slot.shapeReveal = reveal;
    slot.ribbon.material.uniforms.strokeFraction.value = reveal;
    const {position, uv} = slot.profileGeometry.attributes;
    for (let i = 0; i < position.count; i += ribbonRows + 1) {
      const u = uv.getX(i);
      sampleWaveEdge(outer, slot.profile, u, progress);
      sampleWaveEdge(inner, slot.profile, u, progress, 1);
      for (let row = 0; row <= ribbonRows; row++) {
        const back = row / ribbonRows;
        const band = profile.authoredTrail && back > cuttingBand ?
          1 - wakeSweep * (back-cuttingBand) / (1-cuttingBand) : Math.min(1, back/cuttingBand);
        point.lerpVectors(outer, inner, band);
        position.setXYZ(i + row, point.x, point.y, point.z);
      }
    }
    position.needsUpdate = true;
    slot.profileGeometry.boundingBox = null;
  }

  function dress(slot) {
    const {ribbon, flecks, fire, age} = slot;
    const clock = age + (slot.id % 7) * .09;
    ribbon.material.uniforms.clock.value = clock;
    const spread = ribbon.material.uniforms.spread.value;
    const direction = ribbon.material.uniforms.flightDirection.value, up = ribbon.material.uniforms.gravityUp.value;
    side.crossVectors(up, direction);
    for (let i = 0; i < flecks.count; i++) {
      const s = 2 * ((i * .618034 + slot.id * .17) % 1) - 1;
      const life = (i * .381966 + age * (fire ? 2.6 : 1.8)) % 1;
      const fall = fire ? .48 * life : .38 * life - .70 * life * life;
      const size = (.014 + (i % 4) * .005) * Math.sin(Math.PI * life) * spread;
      const drift = .042 * life * Math.sin(8 * life - clock * (fire ? 21 : 14) + 6 * s);
      if (slot.profile) {
        const authored = slot.profile.authoredTrail;
        sampleWaveEdge(dummy.position, slot.profile, (s + 1) / 2, slot.shapeProgress, authored ? .68 : 1);
        const range = island?(fire?1.05:.67):authored ? (fire ? .54 : .36) : (fire ? 1.23 : 1.04);
        const vertical = island?(fire?1.87:1.22):authored ? .45 : 1;
        dummy.position.addScaledVector(side, drift * spread).addScaledVector(up, fall * spread * vertical)
          .addScaledVector(direction, -((authored ? .035 : .1) + life * range) * spread);
        point.copy(direction).multiplyScalar(-range).addScaledVector(up, vertical * (fire ? .48 : .38 - 1.4 * life));
        dummy.quaternion.setFromUnitVectors(localY, point.normalize());
      } else {
        dummy.position.set(.47 * s + drift * spread, fall * spread,
          -spread * (ribbon.material.uniforms.arcDepth.value * s * s + .1 + life * (fire ? 1.23 : 1.04)));
        dummy.rotation.set(fire ? -1.1 : -1.3 - life, 0, drift * 4);
      }
      dummy.scale.set(size / slot.group.scale.x, size * (fire ? 2.7 : 1.8), size);
      if (slot.profile?.localAim) {
        const uniforms = ribbon.material.uniforms;
        const forward = dummy.position.dot(slot.profile.localAim);
        let visibility = T.MathUtils.smoothstep(uniforms.rangeLeft.value-forward,0,rangeFade);
        if (slot.profile.clearance) {
          // Include the whole stretched droplet or spark in the protected area.
          const radius = Math.max(dummy.scale.x, dummy.scale.y, dummy.scale.z);
          const front = forward - uniforms.casterFront.value - radius;
          const side = Math.abs(dummy.position.dot(slot.profile.localSide)-uniforms.casterSide.value);
          visibility *= Math.max(T.MathUtils.smoothstep(front,0,frontFade),
            T.MathUtils.smoothstep(side-uniforms.casterHalfWidth.value-radius,0,wingFade));
        }
        dummy.scale.multiplyScalar(visibility);
      }
      dummy.updateMatrix();
      flecks.setMatrixAt(i, dummy.matrix);
    }
    flecks.instanceMatrix.needsUpdate = true;
  }

  function spawn({element, finisher=false, position, heading = 0, orientation, width, bladeLength = width, profile}) {
    if (disposed || !Object.hasOwn(slots,element) || !(width > 0)) return null;
    const list = slots[element];
    let slot = list.find(candidate => !candidate.handle);
    if (!slot && list.length < perElementLimit) {
      slot = makeSlot(element);
      list.push(slot);
    }
    if (!slot) slot = list.reduce((oldest, item) => item.id < oldest.id ? item : oldest);
    slot.id = ++serial;
    slot.ribbon.material.uniforms.glyph.value=island?(finisher?2:1):0;
    slot.handle = {slot};
    slot.age = 0;
    slot.width = width;
    slot.bladeLength = Number.isFinite(bladeLength) && bladeLength > 0 ? bladeLength : width;
    setProfile(slot, element, profile);
    if (orientation) slot.group.quaternion.copy(orientation);
    else slot.group.rotation.set(0, heading, 0);
    slot.group.visible = true;
    move(slot.handle, position, 0);
    dress(slot);
    return slot.handle;
  }

  function move(handle, position, progress, orientation, localTangent, travelled = 0) {
    const slot = handle?.slot;
    if (!slot || slot.handle !== handle) return;
    slot.group.position.copy(position);
    if (orientation) slot.group.quaternion.copy(orientation);
    const flight = clamp(progress, 0, 1);
    const profile = slot.profile;
    let opacity = Number.isFinite(profile?.rangeFromOrigin) ? 1 : 1 - T.MathUtils.smoothstep(flight, .78, 1);
    if (slot.profile?.authoredTrail) {
      // A faint core charges inside the original sword light, then separates
      // at full strength without a second bright sheet during the windup.
      const charge = .18 + .17*(profile.reveal ?? profile.phase ?? 1);
      opacity *= T.MathUtils.lerp(charge, 1, T.MathUtils.smoothstep(flight, 0, .045));
    }
    slot.group.scale.x = slot.profile ? 1 : waveWidthAt(slot.bladeLength, slot.width, flight);
    if (slot.profile) {
      if (localTangent) slot.ribbon.material.uniforms.flightDirection.value.copy(localTangent);
      if (Number.isFinite(profile.rangeFromOrigin)) slot.ribbon.material.uniforms.rangeLeft.value = profile.rangeFromOrigin-travelled;
      if (profile.clearance) {
        const {aim, side, front, centerSide} = profile.clearance;
        slot.ribbon.material.uniforms.casterFront.value = front - position.dot(aim);
        slot.ribbon.material.uniforms.casterSide.value = centerSide - position.dot(side);
      }
      updateProfile(slot, flight);
    }
    slot.ribbon.material.uniforms.spread.value = T.MathUtils.smoothstep(flight, 0, unfoldDistance);
    slot.ribbon.material.uniforms.opacity.value = opacity;
    slot.flecks.material.opacity = opacity * (slot.profile?.authoredTrail ? .78 : 1);
  }
  function release(handle) {
    const slot = handle?.slot;
    if (!slot || slot.handle !== handle) return;
    slot.group.visible = false;
    slot.profile = null;
    slot.handle = null;
  }
  function update(dt) {
    if (!(dt > 0)) return;
    for (const list of Object.values(slots)) for (const slot of list) {
      if (!slot.handle) continue;
      slot.age += dt;
      dress(slot);
    }
  }
  function clear() {
    for (const list of Object.values(slots)) for (const slot of list) release(slot.handle);
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    clear();
    root.removeFromParent();
    for (const geometry of Object.values(ribbons)) geometry.dispose();
    for (const list of Object.values(slots)) for (const slot of list) {
      slot.profileGeometry?.dispose();
      slot.ribbon.material.dispose();
      slot.flecks.material.dispose();
      slot.flecks.dispose();
    }
    particleGeometry.dispose();
  }
  return {spawn, move, release, update, clear, dispose};
}
