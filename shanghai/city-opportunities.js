// Three eight-hour shifts. Each post is offered once per city day in its own realm.
const shifts = [
  [
    {id:'fish-unload',site:'fish',title:'鱼行夜卸冰鲜',hours:3,
      detail:'西鱼行第一船冰鲜要赶早市。鱼行老板缺一个能守着秤、逐筐核对冰重的人。',
      action:'替鱼行守秤',pay:55},
    {id:'dock-manifest',site:'eastport',title:'东港核对异变货单',hours:2,
      detail:'查验员在追一批从七街转来的货，等见过货场异变的人来指认笼号。',
      action:'凭见习记录指认货笼',requiresField:true,supplies:{health:1,mana:1}},
    {id:'dojo-lamps',site:'dojo',title:'武馆拆解晚场招式',hours:2,
      detail:'教习把晚班最后一副感应护具留给学员。自付灯油钱，可以请他逐式纠正基础招。',
      action:'租护具练基础招',fee:25,skill:'basic',gain:9}
  ],
  [
    {id:'tower-watch',site:'nav',title:'江湾夜听船讯',hours:3,
      detail:'雾里看不见浮标。航务员要你守一班耳机，把过往船只报出的水深逐条记下来。',
      action:'接航务员的夜班',pay:85},
    {id:'island-tracks',site:'island',title:'陈岑复勘守兽足迹',hours:2,
      detail:'昨夜江水淹过设施入口。陈岑要和打过核心守兽的人重走一遍，沿爪印练出手距离。',
      action:'带守兽记录复勘',win:'boss',needWin:'先击败工业岛核心守兽',skill:'special',gain:10,pay:25},
    {id:'workshop-coil',site:'repair',title:'社区工坊绕回灵线圈',hours:1,
      detail:'制备师要赶在夜班前修好药柜。带一块碎灵材作线芯，跟他绕完这盘线圈，就能分到回灵药。',
      action:'交碎灵材绕线',scrap:1,supplies:{mana:2}}
  ],
  [
    {id:'seawall-salve',site:'sea',title:'南堤补配巡夜药箱',hours:2,
      detail:'护堤员收回的药箱进了潮气。合付一炉药底的钱，帮他重新封装，可以带走两份回血药。',
      action:'合炉封装回血药',fee:35,supplies:{health:2}},
    {id:'telecom-relay',site:'telecom',title:'浦东复核江心干扰',hours:3,
      detail:'交换塔的回波里混进了船台呼号。塔务员需要经历过江心凝晶守兽的人对照实战记录，一段一段剔除杂音。',
      action:'用江心战录复核回波',win:'g-crystal',needWin:'先击败江心凝晶守兽',pay:125},
    {id:'viaduct-drill',site:'viaduct',title:'内环交班试招',hours:2,
      detail:'末班接驳车走后，巡线员借出一段空线。你按巡检灯的明灭演练绝技，替他标定警戒距离。',
      action:'沿巡检灯演练绝技',skill:'special',gain:12,pay:35}
  ]
];

const medicine = {health:'回血药',mana:'回灵药'};
const moves = {sword:'基础剑诀',bolt:'引雷诀',edge:'贯锋',storm:'落雷'};
const shiftHours = 8;

function postsFor(stage) {
  if (!Number.isInteger(stage) || stage < 1 || stage > 9) return null;
  return shifts[Math.floor((stage-1)/3)];
}

export function practiceCount(s) {
  const posts = postsFor(s.stage);
  return posts?.filter(post => Number.isInteger(s.city?.practiceDays?.[post.id])).length ?? 0;
}

function assignment(s, post) {
  const skill = s.equipped?.[post.skill];
  const partner = post.id === 'island-tracks' && s.flags.chenHired;
  const skillGain = Math.min((post.gain ?? 0) + (partner ? 4 : 0), Math.max(0, 90 - (s.mastery?.[skill] ?? 0)));
  const rewards = [];
  if (post.pay) rewards.push(post.pay+' 信用点');
  if (post.skill && skillGain) rewards.push((moves[skill] ?? '当前招式')+'熟练度 +'+skillGain);
  for (const [item, amount] of Object.entries(post.supplies ?? {})) rewards.push(medicine[item]+' × '+amount);
  let blocked = '';
  if (post.requiresField && !s.flags.field) blocked = '先完成滨江货场见习';
  else if (post.win && !s.wins?.includes(post.win)) blocked = post.needWin;
  else if (post.fee && s.credits < post.fee) blocked = '信用点不足，还差 '+(post.fee-s.credits);
  else if (post.scrap && (s.items.scrap ?? 0) < post.scrap) blocked = '需要碎灵材 × '+post.scrap+'，可从民间清场委托取得';
  else if (post.skill && !s.learned?.includes(skill)) blocked = '请先学会并装备对应招式';
  else if (!rewards.length) blocked = '此招熟练度已满，可换一招再来';
  return {
    id:post.id, site:post.site, title:post.title, action:post.action, hours:post.hours, skillGain,
    detail:partner?'陈岑沿守兽最后一道爪印站定：“你还记得咱们上回在哪儿收手？我守旧位，你从另一边出招。”他陪你重练当时的夹击，绝技熟练度额外增加 4 点，上限 90。':post.detail,
    cost:[post.hours+' 小时',post.fee && post.fee+' 信用点',post.scrap && '碎灵材 × '+post.scrap].filter(Boolean).join('、'),
    reward:rewards.join('、') || '此招已练满', blocked
  };
}

export function cityPracticeSchedule(s) {
  const posts = postsFor(s.stage);
  if (!posts || !Number.isFinite(s.hours) || s.hours < 0) return null;
  const shift = Math.floor(s.hours/shiftHours);
  const post = posts[shift % posts.length];
  const next = posts[(shift+1) % posts.length];
  return {
    current:assignment(s,post),
    completed:s.city?.practiceDays?.[post.id] === Math.floor(s.hours/24),
    endsAt:(shift+1)*shiftHours,
    next:{site:next.site,title:next.title}
  };
}

export function currentCityOpportunity(s) {
  const schedule = cityPracticeSchedule(s);
  return schedule && !schedule.completed ? schedule.current : null;
}

export function completeCityPractice(s,id) {
  const schedule = cityPracticeSchedule(s);
  if (!schedule || schedule.current.id !== id) throw Error('委托已经换班，请查看全城线路');
  const {current} = schedule;
  if (s.active || s.city?.mode !== 'street' || s.city.site !== current.site || s.city.contact !== current.site)
    throw Error('请在委托工位与现场人员交谈');
  if (schedule.completed) throw Error('本班委托已经结算');
  if (current.blocked) throw Error(current.blocked);

  // A worker who signs in before shift change is paid even when their job ends after it.
  const post = postsFor(s.stage).find(p => p.id === id);
  const day = Math.floor(s.hours/24);
  s.credits += (post.pay ?? 0) - (post.fee ?? 0);
  if (post.scrap) s.items.scrap -= post.scrap;
  for (const [item, amount] of Object.entries(post.supplies ?? {})) s.items[item] = (s.items[item] ?? 0) + amount;
  if (post.skill) {
    const skill = s.equipped[post.skill];
    s.mastery[skill] = (s.mastery[skill] ?? 0) + current.skillGain;
  }
  s.city.practiceDays = {...s.city.practiceDays,[id]:day};
  s.hours += post.hours;
}
