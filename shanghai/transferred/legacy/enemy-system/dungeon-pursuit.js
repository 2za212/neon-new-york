const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

// A swept circular footprint against a floor-aligned box. Keep the rounded
// corners walkable, matching moveArenaEnemy's body check when sliding past cover.
function segmentClear(a,b,radius,boxes){
  const dx=b.x-a.x,dz=b.z-a.z,lengthSq=dx*dx+dz*dz;
  for(const {min,max} of boxes){
    if(Math.max(a.x,b.x)<min.x-radius||Math.min(a.x,b.x)>max.x+radius||
       Math.max(a.z,b.z)<min.z-radius||Math.min(a.z,b.z)>max.z+radius)continue;
    const overlaps=Math.max(a.x,b.x)>=min.x&&Math.min(a.x,b.x)<=max.x&&
      Math.max(a.z,b.z)>=min.z&&Math.min(a.z,b.z)<=max.z;
    // After the X/Z overlap test only the segment normal can separate them.
    if(overlaps&&Math.abs(dx*(2*a.z-min.z-max.z)-dz*(2*a.x-min.x-max.x))<=
      Math.abs(dx)*(max.z-min.z)+Math.abs(dz)*(max.x-min.x))return false;
    for(const p of [a,b]){
      const x=Math.max(min.x-p.x,0,p.x-max.x),z=Math.max(min.z-p.z,0,p.z-max.z);
      if(x*x+z*z<radius*radius)return false;
    }
    if(!lengthSq)continue;
    for(const x of [min.x,max.x])for(const z of [min.z,max.z]){
      const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/lengthSq));
      const ox=x-a.x-t*dx,oz=z-a.z-t*dz;
      if(ox*ox+oz*oz<radius*radius)return false;
    }
  }
  return true;
}

// Build a small visibility graph only when a room's floor obstruction changes.
// Shortest routes run along cover corners; the last leg needs sight rather
// than body clearance because the player can fit into narrower gaps.
export function createDungeonPursuit({bounds,colliders}){
  const graphs=new Map(),plans=new WeakMap();
  function graphFor(radius,height){
    const key=radius+'/'+height;
    let graph=graphs.get(key);
    if(graph&&graph.solids.length===colliders.length&&graph.solids.every((box,i)=>box===colliders[i]))return graph;
    const boxes=colliders.filter(b=>b.min.y<height&&b.max.y>.06),points=[];
    const pad=radius+.10;
    for(const box of boxes){
      for(const x of [box.min.x-pad,box.max.x+pad])for(const z of [box.min.z-pad,box.max.z+pad]){
        const p={x,y:0,z};
        if(x>=bounds.minX+radius&&x<=bounds.maxX-radius&&z>=bounds.minZ+radius&&z<=bounds.maxZ-radius&&
          segmentClear(p,p,radius,boxes))points.push(p);
      }
    }
    const links=points.map(()=>[]);
    for(let i=0;i<points.length;i++)for(let j=0;j<i;j++)if(segmentClear(points[i],points[j],radius,boxes)){
      const length=distance(points[i],points[j]);
      links[i].push([j,length]);links[j].push([i,length]);
    }
    graph={boxes,points,links,solids:colliders.slice()};
    graphs.set(key,graph);return graph;
  }
  function route(graph,from,goal,radius){
    const {points,boxes,links}=graph;
    const costs=points.map(p=>segmentClear(from,p,radius,boxes)?distance(from,p):Infinity);
    const visited=new Set(),previous=points.map(()=>-1);
    let best=Infinity,end=-1;
    while(true){
      let nearest=-1,cost=best;
      for(let i=0;i<costs.length;i++)if(!visited.has(i)&&costs[i]<cost){nearest=i;cost=costs[i];}
      if(nearest<0)break;
      visited.add(nearest);
      const p=points[nearest],total=cost+distance(p,goal);
      if(total<best&&segmentClear(p,goal,.035,boxes)){end=nearest;best=total;}
      for(const [i,span] of links[nearest]){
        if(cost+span<costs[i]){costs[i]=cost+span;previous[i]=nearest;}
      }
    }
    const path=[];
    for(let i=end;i>=0;i=previous[i])path.push(points[i]);
    return path.reverse();
  }
  return (agent,goal,radius)=>{
    const graph=graphFor(radius,agent.definition?.bodyHeight??1.8),from=agent.position;
    if(segmentClear(from,goal,radius,graph.boxes))return goal;
    let plan=plans.get(agent);
    if(!plan||plan.graph!==graph||distance(plan.goal,goal)>.45||
       (plan.path.length&&!segmentClear(from,plan.path[0],radius,graph.boxes))||
       (!plan.path.length&&distance(from,plan.origin)>.45)){
      plan={graph,origin:{...from},goal:{...goal},path:route(graph,from,goal,radius)};
      plans.set(agent,plan);
    }
    while(plan.path.length&&distance(from,plan.path[0])<.035)plan.path.shift();
    return plan.path[0];
  };
}
