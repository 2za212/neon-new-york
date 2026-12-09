// Shared by the background, rooftop light, actor key and water reflection.
const moonHeading=[-.862,.316,-.396] as const;
const headingLength=Math.hypot(...moonHeading);
export const moonDirection:[number,number,number]=[
 moonHeading[0]/headingLength,moonHeading[1]/headingLength,moonHeading[2]/headingLength,
];
export const cloudCeiling=218;
export const skyWeather:[number,number,number,number]=[...moonDirection,cloudCeiling];

// One texel covers 20 metres on both axes of the airborne light field.
export const airBounds={x:-2560,z:-1664,width:5120,depth:3840,columns:256,rows:192};

export type SkyRGB=readonly [number,number,number];
