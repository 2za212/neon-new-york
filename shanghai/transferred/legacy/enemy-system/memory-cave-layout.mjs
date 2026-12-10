// Coordinates are in metres. Spawn cameras look along negative Z.
export const CAVE_LAYOUT={
  fork:{
    spawn:{x:0,z:22},returnSpawn:{x:0,z:-6},leftFog:{x:-14,z:-21,radius:4},
    rightGateApproach:{x:9,z:-15,radius:3.3},rightFog:{x:15,z:-23,radius:4},
  },
  trial:{
    spawn:{x:0,z:12},center:{x:0,z:1},
    ratSpawns:[{x:-7,z:1},{x:-4,z:-4},{x:3,z:-6},{x:7,z:-1},{x:5,z:4},{x:-6,z:6},{x:0,z:-8},{x:8,z:4}],
    stoneGate:{x:0,z:-14,radius:3.2},gateApproach:{x:0,z:-11.8,radius:2.7},
    lavaStart:{x:0,z:-23},lavaEnd:{x:0,z:-53},lavaY:-14,fallResetY:-5,
    shore:{x:0,z:-61,radius:8},shoreFog:{x:0,z:-71,radius:3},
    casterLedges:[{x:-7,z:-33,w:4,d:4,y:1.35},{x:7,z:-44,w:4,d:4,y:1.45}],
    shoreSpawns:[{x:-5,z:-61},{x:3,z:-66},{x:5,z:-59},{x:-3,z:-65},{x:0,z:-63}],
    platforms:[
      {x:0,z:-25,w:3.6,d:3.0,y:.12,lift:0},
      {x:-1.6,z:-28.7,w:3.3,d:2.9,y:.14,lift:0},
      {x:-2.3,z:-32.4,w:3.1,d:3.1,y:.40,lift:0},
      {x:-.6,z:-36.1,w:3.4,d:3.1,y:.18,lift:.34},
      {x:1.2,z:-39.8,w:3.0,d:3.0,y:.28,lift:0},
      {x:2.2,z:-43.5,w:3.4,d:3.0,y:.20,lift:.28},
      {x:.8,z:-47.2,w:3.1,d:2.9,y:.42,lift:0},
      {x:-.3,z:-50.9,w:3.5,d:3.2,y:.16,lift:0},
    ],
  },
  torches:{
    spawn:{x:0,z:7},center:{x:0,z:2.8},clue:{x:-7,z:2,radius:2.3},
    torches:[
      {id:'flower',name:'花',mark:'花',x:-6,z:-5},
      {id:'rain',name:'雨',mark:'雨',x:-2.2,z:-8},
      {id:'leaf',name:'叶',mark:'叶',x:2.2,z:-8},
      {id:'sprout',name:'芽',mark:'芽',x:6,z:-5},
    ],
  },
  boss:{
    center:{x:0,z:0},width:90,depth:75,
    // Set {x, z, y?, yaw?} when the landing site in the street scene is chosen.
    exitDestination:null,
    get spawn(){return {x:this.center.x,z:this.center.z+this.depth*22/75};},
    get enemySpawn(){return {x:this.center.x,z:this.center.z-this.depth*16/75};},
    get exit(){return {...this.center,radius:2.9};},
  },
};
