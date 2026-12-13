import * as T from 'three';

const clipKey = role => role?.replace(/^rapier-skill-/, 'skill-').replace(/^slash-/, 'attack-');
const vertex = 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}';
const trailVertex = `attribute float fade; varying vec2 vUv; varying float vFade;
void main(){vUv=uv;vFade=fade;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0);}`;

// The equipped sword.glb is authored along local -Y. These points are the
// front of its crossguard and its tip; the wider UE particle sockets extend
// past the metal and continue to be used by the authored particle trail.
const guardY = -.082, tipY = -1.08546066;
const traceSegments = 32;
const trailLife = .65;
const waterFinisherTrailLife = .05; // Source clip seconds; the entire spin is only .116 s.
const socketPosition = socket => new T.Vector3(socket.positionCm[0],socket.positionCm[2],socket.positionCm[1]).multiplyScalar(.01);

export function createBladeSweepSampler(actor, sword, clip, events = [], {sockets = {}, releaseTimes = []} = {}) {
  // Combat processes release markers before the visible mixer advances. Sample
  // the fitted rig's sword ancestry in isolation at the marker, even if several
  // animation frames were crossed in one update.
  const ancestors = [];
  for (let node = sword; node !== actor; node = node.parent) {
    if (!node) throw new Error('The equipped blade must be attached to the actor.');
    ancestors.push(node);
  }
  const frame = new T.Object3D(), byBone = new Map();
  let blade = frame;
  for (const source of ancestors.reverse()) {
    const joint = new T.Object3D();
    joint.position.copy(source.position);
    joint.quaternion.copy(source.quaternion);
    joint.scale.copy(source.scale);
    if (source.isBone) byBone.set(source.name, joint);
    blade.add(joint);
    blade = joint;
  }
  const channels = [];
  for (const track of clip.tracks) {
    const {nodeName, propertyName} = T.PropertyBinding.parseTrackName(track.name);
    const joint = byBone.get(nodeName);
    if (joint && ['position', 'quaternion', 'scale'].includes(propertyName))
      channels.push({target: joint[propertyName], keys: track.createInterpolant()});
  }
  const up = new T.Vector3(0, 1, 0), rotation = new T.Quaternion(), actorWorld = new T.Matrix4();
  function socketAnchor(name) {
    const socket = sockets[name], joint = socket && byBone.get(socket.bone);
    return joint ? {position:socketPosition(socket), joint} : null;
  }
  function sample(time, anchors) {
    for (const {target, keys} of channels) target.fromArray(keys.evaluate(time));
    blade.updateWorldMatrix(true, false);
    const edge = {
      base: new T.Vector3(0, guardY, 0).applyMatrix4(blade.matrixWorld),
      tip: new T.Vector3(0, tipY, 0).applyMatrix4(blade.matrixWorld),
    };
    if (anchors?.base && anchors.tip) {
      edge.trailBase = anchors.base.position.clone().applyMatrix4(anchors.base.joint.matrixWorld);
      edge.trailTip = anchors.tip.position.clone().applyMatrix4(anchors.tip.joint.matrixWorld);
    }
    return edge;
  }
  // Cache each authored swing in actor space. Adjacent cuts have separate
  // notify windows; the weapon's return motion never becomes a projectile.
  const trails = new Map();
  const keyTimes = new Set(channels.flatMap(({keys}) => Array.from(keys.parameterPositions)));
  for (const event of events) {
    const notify = event.notify_state_class, start = event.time, end = event.endTime;
    if (notify?.class !== 'AnimNotifyState_Trail' || !(end > start)) continue;
    const anchors = {base:socketAnchor(notify.first_socket_name), tip:socketAnchor(notify.second_socket_name)};
    const times = Array.from({length: traceSegments + 1}, (_, i) => start + (end - start) * i / traceSegments);
    times[times.length - 1] = end;
    // The handoff is a knot in both strips, even when it falls between animation frames.
    for (const t of releaseTimes) if (t > start && t < end && !times.includes(t)) times.push(t);
    // Keep direction changes at animation keys. A small, fixed grid otherwise
    // rounds the hooked ends of a quick turn of the wrist.
    for (const t of keyTimes)
      if (t > start && t < end && times.every(existing => Math.abs(t-existing) > 1e-6)) times.push(t);
    times.sort((a,b) => a-b);
    const edges = times.map(t => ({time:t, ...sample(t,anchors)}));
    const castTime = releaseTimes.find(t => t >= start && t <= end);
    const castEdge = edges.find(edge => edge.time === castTime);
    trails.set(event, {start,end,anchors,edges,castEdge});
  }
  const windows = [...trails.values()];
  function sweepAt(time, heading, feet) {
    if (!Number.isFinite(time) || time < 0 || time > clip.duration || !Number.isFinite(heading) || !feet) return null;
    actorWorld.compose(feet, rotation.setFromAxisAngle(up, heading), actor.scale);
    if (actor.parent) {
      actor.parent.updateWorldMatrix(true, false);
      actorWorld.premultiply(actor.parent.matrixWorld);
    }
    const trail = windows.find(({start, end}) => time >= start && time <= end);
    const {base, tip, trailBase, trailTip} = sample(time, trail?.anchors);
    const previous = sample(Math.max(0, time - 1 / 60));
    const sweep = {base: base.clone().applyMatrix4(actorWorld), tip: tip.clone().applyMatrix4(actorWorld),
      previousBase: previous.base.applyMatrix4(actorWorld), previousTip: previous.tip.applyMatrix4(actorWorld)};
    if (!trail) return sweep;
    const phase = (time - trail.start) / (trail.end - trail.start);
    let edges = trail.edges;
    if (!edges.some(edge => edge.time === time)) {
      edges = [...edges,{time,base,tip,trailBase,trailTip}].sort((a,b) => a.time-b.time);
    }
    sweep.tracePhase = phase;
    sweep.traceTimes = edges.map(edge => (edge.time - trail.start) / (trail.end - trail.start));
    const worldPoints = key => edges.map(edge => edge[key].clone().applyMatrix4(actorWorld));
    sweep.traceBases = worldPoints('base');
    sweep.trace = worldPoints('tip');
    if (trailTip) {
      sweep.trailBases = worldPoints('trailBase');
      sweep.trailTips = worldPoints('trailTip');
      // This single strike landmark anchors the larger energy arc throughout the cast.
      sweep.trailPivot = (trail.castEdge?.trailTip ?? trailTip).clone().applyMatrix4(actorWorld);
      sweep.trailStart = trail.start;
      sweep.trailEnd = trail.end;
      sweep.trailDuration = trail.end - trail.start;
    }
    return sweep;
  }
  sweepAt.sectionsFor = event => {
    const trail = trails.get(event);
    return trail?.edges[0].trailTip ? trail.edges : null;
  };
  sweepAt.startFor = marker => windows.find(({start,end}) => marker >= start && marker <= end)?.start;
  return sweepAt;
}

// Cascade cannot execute in Three.js. These renderers use the exported UE
// meshes/textures and notify/socket data, with the same blue trail palette.
export function createSwordEffects({parent, bones, data, textures = {}, slashGeometry, bladeSweeps}) {
  const group = new T.Group();
  group.name = 'UE Rapier notify effects';
  group.userData.excludeFromAO = true;
  parent.add(group);
  const stats = {role: null, time: 0, active: 0, spawned: 0, sources: []};
  parent.userData.swordEffects = stats;
  const sockets = data.sockets['/Game/VoxelCharacter/SKM_Reference_UniformVoxel'];
  const anchors = new Map();
  for (const [name, socket] of Object.entries(sockets)) {
    const bone = bones.get(socket.bone);
    if (!bone) continue;
    const anchor = new T.Object3D();
    anchor.name = `Rapier FX ${name}`;
    const q = socket.quaternion;
    anchor.position.copy(socketPosition(socket));
    anchor.quaternion.set(-q[0], -q[2], -q[1], q[3]);
    anchor.scale.set(socket.scale[0], socket.scale[2], socket.scale[1]);
    bone.add(anchor);anchors.set(name, anchor);
  }
  const elementColor=(trail)=>{
    if(stats.role==='rapier-skill-2')return new T.Color(...(trail?[1.3,.31,.045]:[1.65,.54,.075]));
    if(stats.role==='rapier-skill-1')return new T.Color(...(trail?[.11,.75,.93]:[.30,1.25,1.5]));
    return new T.Color(...(trail?[.21,.68,.77]:[.32,1.15,1.5]));
  };
  function islandTint(){
    for(let node=parent;node;node=node.parent){
      if(node.userData.islandFeedback)return stats.role==='rapier-skill-1'?1:stats.role==='rapier-skill-2'?2:0;
    }
    return 0;
  }
  const material = (map, trail = false) => new T.ShaderMaterial({
    uniforms: {glyph:{value:islandTint()},map: {value: map}, wave: {value: textures.wave}, tint:{value:elementColor(trail)}, age: {value: 0}, opacity: {value: 1}},
    vertexShader: trail ? trailVertex : vertex,
    fragmentShader: trail
      ? `uniform sampler2D map;uniform vec3 tint; varying vec2 vUv; varying float vFade;
         void main(){float mask=texture2D(map,vUv).r;gl_FragColor=vec4(tint,mask*vFade*.75);}`
      : `uniform sampler2D map;uniform sampler2D wave;uniform vec3 tint;uniform float age;uniform float opacity;varying vec2 vUv;
         void main(){float shape=texture2D(map,vUv).r;float flow=texture2D(wave,vUv-vec2(age*.5,0.)).r;
         float mask=shape*mix(.45,1.,flow);gl_FragColor=vec4(tint,mask*opacity*.42);}`,
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    toneMapped: false,
  });
  let events = [], fired = new Set(), active = [], waterFinisherTrail;
  const inverse = new T.Matrix4(), world = new T.Matrix4(), offset = new T.Matrix4();
  const previousActorWorld = new T.Matrix4(), worldPoint = new T.Vector3();
  let previousTime;
  const position = new T.Vector3(), quaternion = new T.Quaternion(), scale = new T.Vector3(1, 1, 1);

  function remove(effect) {
    group.remove(effect.mesh);
    if (effect.ownGeometry) effect.mesh.geometry.dispose();
    effect.mesh.material.dispose();
  }
  function clear() {
    active.forEach(remove);active=[];events=[];fired.clear();waterFinisherTrail=undefined;
    stats.role=null;stats.active=0;previousTime=undefined;
  }
  function begin(role) {
    clear();
    const clip=clipKey(role);
    events=data.clips[clip]?.events??[];
    // The root-mounted circle is a spell accent. Normal cuts follow the blade sockets.
    if(clip?.startsWith('attack-')) events=events.filter(event=>event.name!=='P_Slash01');
    stats.role=role;stats.time=0;
    if (role==='rapier-skill-1') waterFinisherTrail=events.findLast(event=>event.notify_state_class?.class==='AnimNotifyState_Trail');
  }
  function anchorMatrix(notify) {
    const anchor=anchors.get(notify.socket_name)||bones.get('root');
    const p=notify.location_offset??[0,0,0], r=(notify.rotation_offset??[0,0,0]).map(v=>v*Math.PI/360);
    const [sp,sy,sr]=r.map(Math.sin), [cp,cy,cr]=r.map(Math.cos);
    // UE Rotator -> quaternion, then UE centimetres/Z-up -> glTF metres/Y-up.
    const x=cr*sp*sy-sr*cp*cy, y=-cr*sp*cy-sr*cp*sy, z=cr*cp*sy-sr*sp*cy;
    quaternion.set(-x,-z,-y,cr*cp*cy+sr*sp*sy);
    position.set(p[0]*.01,p[2]*.01,p[1]*.01);
    offset.compose(position,quaternion,scale);
    return world.copy(anchor.matrixWorld).multiply(offset);
  }
  function spawn(event) {
    const notify = event.notify_state_class ?? event.notify;
    if (!notify?.ps_template) return;
    const source = notify.ps_template.path;
    let effect;
    if (notify.class === 'AnimNotifyState_Trail') {
      const sections = bladeSweeps?.get(stats.role)?.sectionsFor(event);
      const capacity = Math.max(64, (sections?.length ?? 0) + 1);
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(capacity * 6 * 3), 3).setUsage(T.DynamicDrawUsage));
      geometry.setAttribute('uv', new T.BufferAttribute(new Float32Array(capacity * 6 * 2), 2).setUsage(T.DynamicDrawUsage));
      geometry.setAttribute('fade', new T.BufferAttribute(new Float32Array(capacity * 6), 1).setUsage(T.DynamicDrawUsage));
      geometry.setDrawRange(0, 0);
      const mesh = new T.Mesh(geometry, material(textures.trail, true));
      const shortTrail=event===waterFinisherTrail;
      effect = {mesh, ownGeometry: true, history: [], event, sections, capacity, cursor:0, shortTrail,
        first: anchors.get(notify.first_socket_name), second: anchors.get(notify.second_socket_name),
        life:shortTrail ? waterFinisherTrailLife : trailLife};
    } else if (event.name === 'P_Slash01' && slashGeometry) {
      const mesh = new T.Mesh(slashGeometry, material(textures.slash));
      mesh.matrix.copy(inverse.copy(group.matrixWorld).invert().multiply(anchorMatrix(notify)));
      mesh.matrixAutoUpdate = false;
      // The source circle_slash mesh emitter uses a constant size of two.
      mesh.matrix.scale(new T.Vector3(2, 2, 2));
      effect = {mesh, event, life: .4};
    } else if (event.name.startsWith('Sparks_')) {
      const count = event.name === 'Sparks_P' ? 16 : 10;
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage));
      const mesh = new T.Points(geometry, new T.PointsMaterial({map: textures.spark, color: stats.role==='rapier-skill-2'?'#ff9a44':'#76dfff', size: .055,
        transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false}));
      // Keep the emitted points in world space even when the character moves.
      mesh.userData.nativeWorldSpace=true;
      mesh.onBeforeRender = () => { mesh.matrixWorld.identity(); };
      const matrix = anchorMatrix(notify).clone(), origin = new T.Vector3().setFromMatrixPosition(matrix);
      const velocities = Array.from({length: count}, (_, i) => {
        const angle = i * 2.399963, radius = .65 + (i % 4) * .25;
        return new T.Vector3(Math.cos(angle) * radius, .35 + i % 3 * .35, Math.sin(angle) * radius).transformDirection(matrix).multiplyScalar(radius);
      });
      effect = {mesh, ownGeometry: true, event, life: .4, origin, velocities};
    }
    if (!effect) return;
    effect.mesh.name = event.name;effect.mesh.frustumCulled = false;
    group.add(effect.mesh);active.push(effect);stats.spawned++;
    if (!stats.sources.includes(source)) stats.sources.push(source);
  }
  function update(dt, time) {
    stats.time = time;
    if (!stats.role) return;
    parent.updateWorldMatrix(true, true);
    events.forEach((event, index) => {
      if (!fired.has(index) && time >= event.time) {fired.add(index);spawn(event);}
    });
    active = active.filter(effect => {
      const age = time - effect.event.time;
      if (age > effect.event.duration + effect.life) {remove(effect);return false;}
      if (effect.history) {
        let live;
        if (effect.sections) {
          // Fill every crossed authored section, including the notify boundaries.
          // A fast upward cut can span over a metre between two displayed frames.
          while (effect.cursor < effect.sections.length && effect.sections[effect.cursor].time <= time) {
            const section = effect.sections[effect.cursor++];
            const fraction = previousTime !== undefined && time > previousTime
              ? T.MathUtils.clamp((section.time-previousTime)/(time-previousTime),0,1) : 1;
            const worldAt = p => p.clone().applyMatrix4(previousActorWorld)
              .lerp(worldPoint.copy(p).applyMatrix4(parent.matrixWorld), fraction);
            effect.history.push({a:worldAt(section.trailBase), b:worldAt(section.trailTip), time:section.time});
          }
          // Show the live tip between two baked sections, without leaving a
          // frame-rate-dependent vertex in the final outline.
          if (time < effect.event.endTime && effect.history.at(-1)?.time !== time)
            live = {a:effect.first.getWorldPosition(new T.Vector3()),b:effect.second.getWorldPosition(new T.Vector3()),time};
        } else if (time <= effect.event.endTime && effect.first && effect.second) {
          effect.history.push({a:effect.first.getWorldPosition(new T.Vector3()), b:effect.second.getWorldPosition(new T.Vector3()),time});
        }
        effect.history = effect.history.filter(sample => time - sample.time <= effect.life).slice(-effect.capacity);
        const history = live ? [...effect.history, live] : effect.history;
        const geometry = effect.mesh.geometry, ps = geometry.attributes.position, uv = geometry.attributes.uv, fade = geometry.attributes.fade;
        let count = 0;
        for (let i = 1; i < history.length; i++) {
          const old = history[i - 1], next = history[i];
          for (const [sample, tip] of [[old,0],[old,1],[next,0],[old,1],[next,1],[next,0]]) {
            const strength=Math.max(0,1-(time-sample.time)/effect.life);
            let p = tip ? sample.b : sample.a;
            // The finisher leaves a brief streak near the sword tip as it spins.
            // Older sections narrow as well as fading, so they cannot form a disc.
            if (effect.shortTrail && !tip) p=worldPoint.lerpVectors(sample.b,sample.a,.70*strength);
            ps.setXYZ(count,p.x,p.y,p.z);uv.setXY(count,(time-sample.time)/effect.life,tip);
            fade.setX(count,strength);count++;
          }
        }
        geometry.setDrawRange(0,count);ps.needsUpdate=uv.needsUpdate=fade.needsUpdate=true;
      } else if (effect.velocities) {
        const ps = effect.mesh.geometry.attributes.position;
        effect.velocities.forEach((v,i)=>ps.setXYZ(i,effect.origin.x+v.x*age,effect.origin.y+v.y*age-age*age*.6,effect.origin.z+v.z*age));
        ps.needsUpdate=true;effect.mesh.material.opacity=Math.max(0,1-age/effect.life);
      } else {
        effect.mesh.material.uniforms.age.value=age;
        effect.mesh.material.uniforms.opacity.value=Math.max(0,1-age/effect.life);
      }
      return true;
    });
    previousActorWorld.copy(parent.matrixWorld);
    previousTime = time;
    stats.active = active.length;
  }
  const bladeTip=new T.Vector3();
  function getBladePosition(out){
    const heel=anchors.get('Trail_Start'),tip=anchors.get('Trail_End');
    if(!heel||!tip)return null;
    heel.getWorldPosition(out);tip.getWorldPosition(bladeTip);
    return out.lerp(bladeTip,.5);
  }
  return {group, begin, clear, update, getBladePosition};
}
