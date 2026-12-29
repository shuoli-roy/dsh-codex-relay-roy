/** Presentation only. Never changes a model ID, version or capabilities. */
export function modelDisplayName(model) {
  const source = typeof model?.displayName === 'string' && model.displayName.trim()
    ? model.displayName : typeof model?.id === 'string' ? model.id : '';
  return source.replace(/^GPT-(\d+(?:\.\d+)*)-([A-Za-z].*)$/i,
    (_whole, version, family) => `GPT-${version} ${family[0].toUpperCase()}${family.slice(1)}`);
}
