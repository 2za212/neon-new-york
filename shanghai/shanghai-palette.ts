// 上海篇美术色板 v1
export const 夜空最深 = '#0B1026';
export const 建筑背光 = '#1A1433';
export const 水面暗部 = '#12303F';
export const 石库门背光 = '#6E3B34';
export const 外滩石材暗 = '#4A4640';

export const 外滩石材亮 = '#C9B48A';
export const 石库门砖红 = '#A9523F';
export const 青砖 = '#5C6B6E';
export const 江水青 = '#1E5A66';
export const 梧桐绿 = '#3E6B4A';

export const 信号青 = '#2FE6E0';
export const 广告玫红 = '#FF3D8B';
export const 营业琥珀 = '#FFB347';
export const 企业紫罗兰 = '#9B5CFF';
export const 冷白 = '#E8F6FF';

export function toLinear(hex:string):[number,number,number] {
 const match=/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex);
 if(!match)throw new RangeError('Expected an RGB hexadecimal color');
 const digits=match[1]!;
 const expanded=digits.length===3?digits.replace(/./g,digit=>digit+digit):digits;
 const rgb=Number.parseInt(expanded,16);
 const channel=(shift:number)=>{
  const srgb=((rgb>>>shift)&255)/255;
  return srgb<=.04045?srgb/12.92:((srgb+.055)/1.055)**2.4;
 };
 return [channel(16),channel(8),channel(0)];
}
