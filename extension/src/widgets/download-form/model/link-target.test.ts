import { describe, expect, it } from 'vitest';
import { canSaveLink, linkTarget } from './link-target';

const MODEL = 'E:\\Videos\\R lang T\\Dance\\Alice';

describe('the model to save the channel link in', () => {
  it('is the model found by the account or the name while the checkbox is on', () => {
    expect(linkTarget({ model: MODEL, picked: false, foundBy: 'account', saveLink: true })).toBe(MODEL);
    expect(linkTarget({ model: MODEL, picked: false, foundBy: 'name', saveLink: true })).toBe(MODEL);
    expect(linkTarget({ model: MODEL, picked: false, foundBy: 'name', saveLink: false })).toBeNull();
  });

  it('is nothing for a model found by its links', () => {
    expect(linkTarget({ model: MODEL, picked: false, foundBy: 'links', saveLink: true })).toBeNull();
  });

  it('is the picked model whatever was found, and nothing without a model', () => {
    expect(linkTarget({ model: MODEL, picked: true, foundBy: 'links', saveLink: true })).toBe(MODEL);
    expect(linkTarget({ model: null, picked: true, foundBy: null, saveLink: true })).toBeNull();
  });

  it('shows the checkbox in the same cases', () => {
    expect(canSaveLink({ model: MODEL, picked: false, foundBy: 'links' })).toBe(false);
    expect(canSaveLink({ model: MODEL, picked: false, foundBy: 'account' })).toBe(true);
    expect(canSaveLink({ model: MODEL, picked: true, foundBy: 'links' })).toBe(true);
    expect(canSaveLink({ model: null, picked: true, foundBy: null })).toBe(false);
  });
});
