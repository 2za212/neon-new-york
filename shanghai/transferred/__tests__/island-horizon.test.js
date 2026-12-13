import {expect,it} from 'vitest';
import * as T from 'three';
import {createIslandHorizon} from '../legacy/enemy-system/island-horizon.js';

it('batches the weathered peaks and the entire gate within the previous scenery budget',()=>{
  const root=new T.Group();
  const horizon=createIslandHorizon(new T.Scene(),root,()=>null);
  const layer=root.getObjectByName('云外山门 · 悬峰与楼阁');
  expect(layer.isInstancedMesh).toBe(true);
  expect(layer.count).toBeLessThanOrEqual(7807);
  expect(layer.geometry.getAttribute('color').count).toEqual(layer.geometry.getAttribute('position').count);
  expect(layer.instanceColor.array.every(Number.isFinite)).toBe(true);
  const matrix=new T.Matrix4();
  let smallest=Infinity;
  for(let i=0;i<layer.count;++i){
    layer.getMatrixAt(i,matrix);
    smallest=Math.min(smallest,matrix.determinant());
  }
  expect(smallest).toBeGreaterThan(0);
  const version=layer.instanceMatrix.version;
  const drops=root.getObjectByName('飞瀑流光');
  horizon.draw(1,null,true,0);
  const before=drops.instanceMatrix.array.slice();
  horizon.draw(3,null,true,0);
  expect(drops.instanceMatrix.array).toEqual(before);
  horizon.draw(3,null,false,0);
  expect(drops.instanceMatrix.array).not.toEqual(before);
  expect(layer.instanceMatrix.version).toBe(version);
  horizon.dispose();
});
