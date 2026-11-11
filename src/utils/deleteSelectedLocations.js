export const locationSelectionKey = item => String(item.id ?? item.code ?? item.fullCode ?? '');

// Preflight the entire explicit selection before sending any writes. Stop on the
// first failure and return exact progress so retry never resubmits successful IDs.
export async function deleteSelectedLocations(selected, currentItems, canRemove, remove, removeMany, onProgress) {
  const completed = [];
  const targets = [...new Map(selected.map(item => [locationSelectionKey(item), item])).values()];
  try {
    const currentById = new Map(currentItems.map(item => [locationSelectionKey(item), item]));
    for (const item of targets) {
      const key = locationSelectionKey(item);
      const current = currentById.get(key);
      if (!key || !current) throw new Error('A selected location has changed. Refresh and select it again.');
      canRemove(current);
    }
    if (removeMany) {
      const result = await removeMany(targets.map(locationSelectionKey), onProgress);
      const done = new Set(result.completed);
      return { completed: result.completed, remaining: targets.filter(item => !done.has(locationSelectionKey(item))), error: result.error || '', notice: result.notice || '' };
    }
    for (const item of targets) {
      await remove(item.id ?? item.code ?? item.fullCode);
      completed.push(locationSelectionKey(item));
    }
    return { completed, remaining: [], error: '' };
  } catch (error) {
    const done = new Set(completed);
    return { completed, remaining: targets.filter(item => !done.has(locationSelectionKey(item))), error: error.message || 'Could not delete location.' };
  }
}
