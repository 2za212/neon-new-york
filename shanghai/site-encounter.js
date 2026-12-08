import {FIELD_SITES} from './city-cultivation.js';
import {quest} from './cultivation-state.js';
import {openExpeditions} from './golden-route.js';

// The contact and the 3D approach describe the same unfinished work at this address.
export function siteEncounter(data,site){
 if(!site||data.tasksSuspended)return null;
 const q=quest(data),accepted=data.flags.accepted;
 if(q===2&&site==='school'&&data.flags.attackLesson&&data.flags.dodgeLesson)return 'duel';
 if(q===3&&site==='cargo')return 'field';
 if(accepted&&!data.flags['jobwin:'+accepted]&&FIELD_SITES['job-'+accepted]===site)return 'job-'+accepted;
 if(data.stage===3&&data.contract&&site==='island'&&!data.wins.includes('boss'))return 'boss';
 if(q===13&&site==='eastport'&&!data.wins.includes('final'))return 'final';
 return openExpeditions(data).find(id=>FIELD_SITES[id]===site)??null;
}
