// Match the panels passed to the lettering atlas and omit their opaque colour proxies.
export function isLettering(node, material, attributes) {
  if (node.count || !attributes.uv || material.map == null || material.opacity < .6) return false;
  if (material.name?.startsWith('sign/')) return true;
  if (attributes.position.bytes > 2000) return false;
  const h = node.matrix;
  return (attributes.position.bytes === 48 && Math.abs(h[9]) < .45 * Math.hypot(h[8], h[9], h[10]))
    || /招牌|店牌|灯箱|门牌|广告|路牌|导览|海报|站牌|商号/.test(node.name);
}
