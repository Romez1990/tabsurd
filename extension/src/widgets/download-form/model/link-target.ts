/**
 * The model to save the channel link in (docs/extension/pages/downloads.md, section 0), or null when nothing is saved.
 * The checkbox "Save the link in the model" applies to a model found by the nick or the name, or picked with
 * "Add to a model…": a model found by its links has the link already, and a created one gets it from the service.
 */
export function linkTarget({
  model,
  picked,
  foundBy,
  saveLink,
}: {
  model: string | null;
  picked: boolean;
  foundBy: string | null;
  saveLink: boolean;
}): string | null {
  if (!model || !saveLink) return null;
  return picked || foundBy !== 'links' ? model : null;
}

/** Whether the checkbox is shown: the same condition without the choice of the user. */
export function canSaveLink({
  model,
  picked,
  foundBy,
}: {
  model: string | null;
  picked: boolean;
  foundBy: string | null;
}) {
  return Boolean(model) && (picked || foundBy !== 'links');
}
