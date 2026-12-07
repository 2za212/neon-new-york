// Each pair stores the number of consecutive equal samples minus one and their height.
module.exports = function encodeHeightmap(bytes) {
 const runs = [];
 for (let i = 0; i < bytes.length;) {
  const value = bytes[i];
  let end = i + 1;
  while (end < bytes.length && end - i < 256 && bytes[end] === value) end++;
  runs.push(end - i - 1, value);
  i = end;
 }
 return runs.length < bytes.length
  ? { runs: Buffer.from(runs).toString('base64') }
  : { data: Buffer.from(bytes).toString('base64') };
};
