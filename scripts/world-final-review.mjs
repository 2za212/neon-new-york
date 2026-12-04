import buildings from './building-review.mjs';
import walking from './street-walk.mjs';
export default async play=>({buildings:await buildings(play),walking:await walking(play)});
