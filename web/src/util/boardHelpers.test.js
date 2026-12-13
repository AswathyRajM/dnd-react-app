import { describe, expect, it } from 'vitest';
import { moveItem, reorder } from './boardHelpers';

describe('boardHelpers', () => {
  describe('reorder', () => {
    it('moves an item forward within a list without mutating the original', () => {
      const original = ['a', 'b', 'c', 'd'];
      const result = reorder(original, 0, 2);

      expect(result).toEqual(['b', 'c', 'a', 'd']);
      expect(original).toEqual(['a', 'b', 'c', 'd']);
    });

    it('moves an item backward within a list without mutating the original', () => {
      const original = ['a', 'b', 'c', 'd'];
      const result = reorder(original, 3, 1);

      expect(result).toEqual(['a', 'd', 'b', 'c']);
      expect(original).toEqual(['a', 'b', 'c', 'd']);
    });
  });

  describe('moveItem', () => {
    it('moves an item from source list to destination list at the given index without mutating inputs', () => {
      const source = ['a', 'b', 'c'];
      const dest = ['x', 'y'];

      const result = moveItem(source, dest, 1, 1);

      expect(result.source).toEqual(['a', 'c']);
      expect(result.destination).toEqual(['x', 'b', 'y']);
      expect(source).toEqual(['a', 'b', 'c']);
      expect(dest).toEqual(['x', 'y']);
    });
  });
});
