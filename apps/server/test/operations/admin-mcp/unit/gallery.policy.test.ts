import { describe, expect, it } from 'vitest';
import {
  changeGallery,
  type Gallery,
  type PictureAction,
} from '#modules/operations/admin-mcp/domain/gallery.policy.js';

const GALLERY: Gallery = ['main', 'a', 'b'];
const change = (action: PictureAction, pictures: readonly string[], isOldMainKept = true, gallery = GALLERY) =>
  changeGallery(gallery, { action, pictures, isOldMainKept });

it.each<[string, readonly [PictureAction, readonly string[], boolean?], readonly string[]]>([
  ['adds behind the others', ['append', ['c', 'd']], ['main', 'a', 'b', 'c', 'd']],
  ['adds none it has already', ['append', ['a', 'c', 'c']], ['main', 'a', 'b', 'c']],
  ['keeps the old main picture as the first of the others', ['replace_main', ['c']], ['c', 'main', 'a', 'b']],
  ['drops the old main picture', ['replace_main', ['c'], false], ['c', 'a', 'b']],
  ['makes one of the others the main one', ['replace_main', ['b']], ['b', 'main', 'a']],
  ['replaces all others', ['replace_gallery', ['c']], ['main', 'c']],
  ['shows the main one once', ['replace_gallery', ['main', 'c']], ['main', 'c']],
  ['sorts all of them', ['reorder', ['b', 'main', 'a']], ['b', 'main', 'a']],
  ['takes some out', ['remove', ['a']], ['main', 'b']],
])('%s', (_, [action, pictures, isOldMainKept], expected) => {
  expect(change(action, pictures, isOldMainKept)).toEqual(expected);
});

describe('refuses', () => {
  it.each<[string, PictureAction, readonly string[], string]>([
    ['two main pictures', 'replace_main', ['c', 'd'], 'ONE_PICTURE_NEEDED'],
    ['an order that leaves one out', 'reorder', ['b', 'main'], 'PICTURES_DIFFER'],
    ['an order with a new one', 'reorder', ['b', 'main', 'c'], 'PICTURES_DIFFER'],
    ['an order that names one twice', 'reorder', ['b', 'main', 'b'], 'PICTURES_DIFFER'],
    ['to take out the main one', 'remove', ['main'], 'MAIN_PICTURE_NEEDED'],
    ['to take out one it does not have', 'remove', ['c'], 'PICTURES_DIFFER'],
    ['what it shows already', 'append', ['a'], 'CONTENT_UNCHANGED'],
    ['the same order', 'reorder', ['main', 'a', 'b'], 'CONTENT_UNCHANGED'],
    ['the main one again', 'replace_main', ['main'], 'CONTENT_UNCHANGED'],
    ['more than ten others', 'append', Array.from({ length: 9 }, (_, index) => `new ${index}`), 'TOO_MANY_PICTURES'],
  ])('%s', (_, action, pictures, reason) => {
    expect(() => change(action, pictures)).toThrow(expect.objectContaining({ reason }));
  });
});

it('leaves an older product alone that shows a picture twice, until it is changed', () => {
  expect(change('append', ['b'], true, ['main', 'a', 'a'])).toEqual(['main', 'a', 'b']);
});
