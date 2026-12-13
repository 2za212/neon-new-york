// A small vector title plate for the transition. All buildings share one
// repeating window pattern. No image fetch or GPU scene is required.
export function riverHorizon(){
 let seed=1919;
 const pick=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
 function bank(y,low,range,fill,lit){
  let row='';
  for(let x=-14;x<1030;){
   const w=13+pick(32),h=low+pick(range),roof=y-h;
   row+='<g transform="translate('+x+' '+roof+')"><path fill="'+fill+'" d="M0 0h'+w+'v'+h+'H0Z M4 0v-5h'+Math.floor(.51*w)+'v5Z"/>'+
    '<path fill="url(#shLaneLights)" opacity="'+lit+'" d="M2 4h'+(w-4)+'v'+(h-6)+'H2Z"/>'+
    (pick(6)===1?'<path stroke="#ffa77b" d="M3 1h'+(w-6)+'"/>':'')+'</g>';
   x+=w+pick(3);
  }
  return row;
 }
 return `<svg class="sh-horizon" viewBox="0 0 1024 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
 <defs>
 <linearGradient id="shTide" x2="0" y2="1"><stop stop-color="#10142e"/><stop offset=".51" stop-color="#45305e"/><stop offset=".77" stop-color="#cf6177"/><stop offset="1" stop-color="#edab74"/></linearGradient>
 <pattern id="shLaneLights" width="32" height="27" patternUnits="userSpaceOnUse">
 <path stroke="#82ebf4" stroke-width="1.8" d="M1 2h7m9 0h3M6 9h8m9 0h5M1 16h3m6 0h5M0 23h7m8 0h6"/>
 <path stroke="#ffad72" stroke-width="2" d="M22 2h7M1 9h3M18 16h8M25 23h4"/></pattern>
 <pattern id="shFloor" width="40" height="6" patternUnits="userSpaceOnUse"><path stroke="#64cfd9" stroke-width="1.4" d="M0 1H40"/></pattern>
 </defs>
 <path fill="url(#shTide)" d="M0 0h1024v400H0Z"/>
 <g transform="translate(534 188)" fill="none" stroke="#ffc792">
 <circle r="81" opacity=".4"/><circle r="75" stroke-dasharray="1 8" stroke-width="5"/>
 <circle r="65" stroke="#ffbc8a" opacity=".7"/><circle r="55" fill="#ffdb9c" stroke="none"/>
 <path d="M-118 0H-85M85 0H118M0-121V-85M0 85V110"/></g>
 <path fill="#c6839b" opacity=".5" d="M0 168h190v6H38v4H0Zm662 8h127v4h-47v5h-92v-6h12Zm-496 31h94v4h-28v3H122v-4h44ZM851 122h173v8h-83v-4h-90Z"/>
 ${bank(338,40,84,'#40365d',.22)}
 <g fill="#171f3e" stroke="#b37c96">
 <path d="M260 340V198h9v-20h7v-21h6v-14h4v14h7v21h7v20h9v142Z"/>
 <path d="M261 340V202h48v138Z" fill="url(#shFloor)" opacity=".46"/>
 <path d="M625 350V151l14-23h25v222Z M636 156h18v-17h-7Z" fill-rule="evenodd"/>
 <path d="M684 350l7-96 14-76 1-80 26-9 4 56-3 91-6 114Z"/>
 <path stroke="#85e5e6" d="M708 101v78l-13 76-6 92M729 102l3 44-4 90-6 110M630 175v134"/>
 <path d="M380 339l22-75V136h4V85h3v51h4v128l24 75h-12l-13-61v61h-9v-61l-13 61Z"/>
 <circle cx="407.5" cy="155" r="15"/><circle cx="407.5" cy="252" r="28"/>
 <path d="M390 155h35m-47 96h59m-56 6h53" stroke="#ff876c" stroke-width="3"/>
 <path d="M408 183v37" stroke="#8df6ff" stroke-width="2"/></g>
 ${bank(356,35,48,'#162039',.52)}
 ${bank(376,18,34,'#0a152a',.79)}
 <path fill="#0a152a" d="M0 366h1024v34H0Z"/>
 <path d="M0 379H1024" stroke="#6cd7dd" opacity=".53"/>
 <path d="M288 382h35m33 7h40m-14-6h61m93 0h38m16 6h45m62-6h57" stroke="#ffa07b" stroke-width="2" opacity=".71"/>
 </svg>`;
}
