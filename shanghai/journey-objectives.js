import {quest} from './cultivation-state.js';
import {FIELD_SITES,SITES} from './city-cultivation.js';
import {routeMissions} from './golden-route.js';
import {jobs} from './field-guide-rules.js';

const early={
 1:['去七街大厦天台','terrace','乘外梯上楼，走到天台的坐垫处。'],
 3:['到滨江货场报到','cargo','到卸货区找赵芷，先听她说清现场情况。'],
 4:['找一处静室打坐','home','回住处修满当前境界，再进行突破。'],
 6:['突破到炼气后期','home','修满境界后，准备通脉丹。研究站可购买。'],
 7:['登记工业岛调查','cargo','先完成码头采样教学，再选一种调查合同。'],
 8:['调查旧工业岛','island','沿外围、设施区和核心区收集样本。'],
 9:['挑战核心守兽','island','到核心区找陈岑，决定独自挑战还是请他协战。'],
 10:['准备筑基材料','lab','向许宁交回调查报告，制备筑基丹并修满境界。'],
 11:['到研究站筑基','lab','材料与修为齐备后，在监护静室与许宁确认。'],
 12:['练习新学的震灵','lab','选好境界特性，再到测试桩前实练。'],
 13:['清理东港作业区','eastport','到现场与工作人员交谈，确认清场。']
};
export function mainObjective(d,fallback){
 const q=quest(d);
 if(q===2){
  if(!d.flags.attackLesson)return {title:'去学校练剑',site:'school',action:'标记学校',detail:'进体育馆，走到木桩前出剑。'};
  if(!d.flags.dodgeLesson)return {title:'练一次撤身',site:'school',action:'标记学校',detail:'在体育馆用一次游身步。'};
  return {title:'向周岚登记随队',site:'school',action:'标记学校',detail:'到体育馆找周岚。也可以先和同学对练。'};
 }
 if(q===5)return {title:'完成入门历练',site:jobs[d.flags.accepted]?.site??'dojo',action:'标记地点',detail:'选择一项委托练手，再装配学到的绝技和心法。'};
 const step=early[q];
 if(step)return {title:step[0],site:step[1],detail:step[2],action:'标记地点'};
 const branchSite=q===15&&d.branch==='east'?(d.flags.tideEcho?'station':'nav'):null;
 const site=branchSite??routeMissions(d,q).map(id=>FIELD_SITES[id]).find(Boolean)??
  (q===31?'eastport':q>=14&&q<32?'lab':null);
 return {title:fallback,site,detail:site?'到'+SITES[site].label+'查看现场。':'',action:'标记地点'};
}
