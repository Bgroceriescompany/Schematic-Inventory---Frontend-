export function roleChangeSummary(before, after, modules = []) {
  if (!before) return '';
  const changes = [];
  for (const [field, label] of [['name', 'Name'], ['description', 'Description'], ['isAdmin', 'Administrator access']]) {
    if (before[field] !== after[field]) changes.push(`${label}: ${before[field] ?? ''} → ${after[field] ?? ''}`);
  }
  for (const section of ['modules', 'features']) {
    const old = before.permissions?.[section] || {};
    const next = after.permissions?.[section] || {};
    for (const id of new Set([...Object.keys(old), ...Object.keys(next)])) {
      if (old[id] === next[id]) continue;
      const module = modules.find(module => module.id === id);
      const feature = modules.flatMap(module => module.features || []).find(feature => feature.id === id);
      changes.push(`${module?.name || feature?.name || id}: ${old[id] || 'Inherited'} → ${next[id] || 'Inherited'}`);
    }
  }
  return changes.join('; ').slice(0, 1500);
}
