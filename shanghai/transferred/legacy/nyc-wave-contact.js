import {Box3, Vector3} from 'three';
import {sampleWaveEdge, waveCrestDepth, waveWidthAt} from './nyc-elemental-waves.js';

const sweepSegments = 48;
const fallbackSegments = 12;
const axes = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
const visibilityEpsilon = 1e-7;
const vertices = count => Array.from({length: count}, () => new Vector3());

export function createWaveContact() {
  const previous = vertices(sweepSegments + 1), current = vertices(sweepSegments + 1);
  const previousInner = vertices(sweepSegments + 1), currentInner = vertices(sweepSegments + 1);
  const stripBounds = Array.from({length: sweepSegments}, () => new Box3());
  let segments = fallbackSegments;
  let hasBand = false;
  const sweptBounds = new Box3(), body = new Box3();
  const bodyCenter = new Vector3(), ab = new Vector3(), ac = new Vector3(), ad = new Vector3();
  const ap = new Vector3(), cross = new Vector3();
  // A triangle clipped to a box and one visibility half-space has at most ten vertices.
  const polygon = vertices(10), scratch = vertices(10);
  const regions = axes.map(() => ({normal:new Vector3(), bound:0, active:false, witness:new Vector3()}));
  const halfSize = new Vector3();
  let useClearance = false, clipToRegions = false;

  function crest(points, center, orientation, progress, element, bladeLength, width, profile, row = 0) {
    const halfWidth = waveWidthAt(bladeLength, width, progress) / 2;
    const depth = waveCrestDepth(element, progress);
    for (let i = 0; i <= segments; i++) {
      const u = i / segments, vertex = points[i];
      if (profile) sampleWaveEdge(vertex, profile, u, progress, row);
      else {
        const span = 2 * u - 1;
        vertex.set(halfWidth * span, 0, -depth * span * span);
      }
      vertex.applyQuaternion(orientation).add(center);
      sweptBounds.expandByPoint(vertex);
    }
  }

  function prepare(startCenter, startQ, startProgress, endCenter, endQ, endProgress,
    element, bladeLength, fullWidth, profile, clearance) {
    sweptBounds.makeEmpty();
    useClearance = Boolean(clearance);
    if (clearance) {
      regions[0].normal.copy(clearance.aim);  regions[0].bound = clearance.front;
      regions[1].normal.copy(clearance.side); regions[1].bound = clearance.centerSide + clearance.halfWidth;
      regions[2].normal.copy(clearance.side).negate(); regions[2].bound = -clearance.centerSide + clearance.halfWidth;
    }
    hasBand = !!profile;
    segments = profile ? sweepSegments : fallbackSegments;
    crest(previous, startCenter, startQ, startProgress, element, bladeLength, fullWidth, profile);
    crest(current, endCenter, endQ, endProgress, element, bladeLength, fullWidth, profile);
    if (hasBand) {
      crest(previousInner, startCenter, startQ, startProgress, element, bladeLength, fullWidth, profile, 1);
      crest(currentInner, endCenter, endQ, endProgress, element, bladeLength, fullWidth, profile, 1);
      for (let i = 0; i < segments; i++) {
        const j = i + 1;
        stripBounds[i].makeEmpty().expandByPoint(previous[i]).expandByPoint(previous[j])
          .expandByPoint(current[i]).expandByPoint(current[j])
          .expandByPoint(previousInner[i]).expandByPoint(previousInner[j])
          .expandByPoint(currentInner[i]).expandByPoint(currentInner[j]);
      }
    }
  }

  function clipPlane(source, count, dest, normal, bound, sign) {
    let n = 0, prev = source[count - 1], a = sign * (prev.dot(normal) - bound);
    for (let i = 0; i < count; i++) {
      const next = source[i], b = sign * (next.dot(normal) - bound);
      if (a * b < 0) dest[n++].lerpVectors(prev, next, a / (a - b));
      if (b >= 0) dest[n++].copy(next);
      prev = next;
      a = b;
    }
    return n;
  }

  // A small body can lie entirely inside the moving strip on a long frame,
  // without touching any of its bounding triangles. Split each swept triangle
  // into three tetrahedra and check a visible point of the body in that case.
  function insideTetrahedron(p, a, b, c, d) {
    ab.subVectors(b, a); ac.subVectors(c, a); ad.subVectors(d, a); ap.subVectors(p, a);
    cross.crossVectors(ac, ad);
    const det = ab.dot(cross);
    if (Math.abs(det) < 1e-10) return false;
    const x = ap.dot(cross) / det, y = ab.dot(cross.crossVectors(ap, ad)) / det;
    const z = ab.dot(cross.crossVectors(ac, ap)) / det;
    return x >= -1e-7 && y >= -1e-7 && z >= -1e-7 && x+y+z <= 1.0000001;
  }

  function insidePrism(p, a, b, c, nextA, nextB, nextC) {
    return insideTetrahedron(p,a,b,c,nextA) || insideTetrahedron(p,b,c,nextA,nextB) ||
      insideTetrahedron(p,c,nextA,nextB,nextC);
  }

  function visibleBody() {
    clipToRegions = useClearance;
    if (!useClearance) return true;
    body.getSize(halfSize).multiplyScalar(.5);
    let any = false;
    for (const region of regions) {
      const {normal, bound, witness} = region;
      const depth = bodyCenter.dot(normal) - bound;
      const extent = Math.abs(normal.x)*halfSize.x + Math.abs(normal.y)*halfSize.y + Math.abs(normal.z)*halfSize.z;
      if (depth - extent > visibilityEpsilon) {
        clipToRegions = false; // Every point of the target is visible through this opening.
        return true;
      }
      region.active = depth + extent > visibilityEpsilon;
      if (!region.active) continue;
      any = true;
      witness.copy(bodyCenter);
      if (depth <= visibilityEpsilon) {
        // Halfway from the plane to the most exposed point of this box. This
        // also catches a tiny exposed corner inside a long frame's swept volume.
        const t = .5 * (1 + (visibilityEpsilon-depth)/extent);
        witness.x += Math.sign(normal.x)*halfSize.x*t;
        witness.y += Math.sign(normal.y)*halfSize.y*t;
        witness.z += Math.sign(normal.z)*halfSize.z*t;
      }
    }
    return any;
  }

  function acceptsPolygon(points, count, out, accepts) {
    out.set(0, 0, 0);
    for (let i = 0; i < count; i++) out.add(points[i]);
    out.multiplyScalar(1 / count);
    return !accepts || accepts(out);
  }

  function contactTriangle(a, b, c, out, accepts) {
    polygon[0].copy(a); polygon[1].copy(b); polygon[2].copy(c);
    let count = 3;
    for (let i = 0; i < axes.length; i++) {
      count = clipPlane(polygon, count, scratch, axes[i], body.min.getComponent(i), 1);
      if (!count) return false;
      count = clipPlane(scratch, count, polygon, axes[i], body.max.getComponent(i), -1);
      if (!count) return false;
    }
    if (!clipToRegions) return acceptsPolygon(polygon,count,out,accepts);
    // Treat the front, right wing and left wing as a union. A single centroid
    // can fall in the protected centre even when part of the same triangle hits.
    for (const region of regions) {
      if (!region.active) continue;
      const n = clipPlane(polygon,count,scratch,region.normal,region.bound+visibilityEpsilon,1);
      if (n && acceptsPolygon(scratch,n,out,accepts)) return true;
    }
    return false;
  }

  function pointFor(target, out, accepts) {
    const feet = target.actor.position, height = target.height ?? 1.75;
    const radius = Math.max(target.hitRadius ?? 0, target.radius ?? Math.min(.24, height * .2));
    body.min.set(feet.x - radius, feet.y, feet.z - radius);
    body.max.set(feet.x + radius, feet.y + height, feet.z + radius);
    if (!sweptBounds.intersectsBox(body)) return false;
    if (hasBand || useClearance) body.getCenter(bodyCenter);
    if (!visibleBody()) return false;
    const quad = (a, b, c, d) =>
      contactTriangle(a,b,c,out,accepts) || contactTriangle(c,b,d,out,accepts);
    function insideStrip(i, j, p) {
      if (!insidePrism(p,previous[i],previous[j],previousInner[i],current[i],current[j],currentInner[i]) &&
          !insidePrism(p,previousInner[i],previous[j],previousInner[j],currentInner[i],current[j],currentInner[j]))
        return false;
      out.copy(p);
      return !accepts || accepts(out);
    }
    for (let i = 0; i < segments; i++) {
      if (hasBand && !stripBounds[i].intersectsBox(body)) continue;
      const j = i + 1;
      if (quad(previous[i], previous[j], current[i], current[j])) return true;
      if (!hasBand) continue;
      // Sweep the solid band between the sampled tip and inner blade edges.
      // Staying within each strip keeps the open centre of a circular slash empty.
      if (quad(previousInner[i], previousInner[j], currentInner[i], currentInner[j]) ||
          quad(previous[i], previous[j], previousInner[i], previousInner[j]) ||
          quad(current[i], current[j], currentInner[i], currentInner[j]) ||
          quad(previous[i], previousInner[i], current[i], currentInner[i])) return true;
      if (j === segments && quad(previous[j], previousInner[j], current[j], currentInner[j])) return true;
      if (!clipToRegions) {
        if (insideStrip(i,j,bodyCenter)) return true;
      } else {
        for (const region of regions) {
          if (region.active && insideStrip(i,j,region.witness)) return true;
        }
      }
    }
    return false;
  }
  return {prepare, pointFor};
}
