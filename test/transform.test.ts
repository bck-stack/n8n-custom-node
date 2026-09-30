import { describe, expect, it } from 'vitest';

import {
  filterArray,
  getNestedValue,
  parseJsonBody,
  pickFields,
  renameKeys,
  resolveUrl,
  toItems,
} from '../nodes/HttpTransform/transform';

const data = {
  data: {
    items: [
      { id: 1, status: 'active', price: 10, owner: { name: 'Ada' } },
      { id: 2, status: 'inactive', price: 25, owner: { name: 'Bob' } },
      { id: 3, status: 'active', price: 40 },
    ],
  },
};

describe('resolveUrl', () => {
  it('joins base and path with exactly one slash', () => {
    expect(resolveUrl('/users', 'https://api.x.com/')).toBe('https://api.x.com/users');
    expect(resolveUrl('users', 'https://api.x.com')).toBe('https://api.x.com/users');
  });
  it('keeps absolute URLs and paths without a base', () => {
    expect(resolveUrl('https://other.com/a', 'https://api.x.com')).toBe('https://other.com/a');
    expect(resolveUrl('/a')).toBe('/a');
  });
});

describe('getNestedValue', () => {
  it('supports dots, indexes and negative indexes', () => {
    expect(getNestedValue(data, 'data.items.0.id')).toBe(1);
    expect(getNestedValue(data, 'data.items[1].owner.name')).toBe('Bob');
    expect(getNestedValue(data, 'data.items.-1.id')).toBe(3);
  });
  it('returns undefined for missing paths and the root for an empty path', () => {
    expect(getNestedValue(data, 'data.nope.x')).toBeUndefined();
    expect(getNestedValue(data, '')).toBe(data);
  });
});

describe('filterArray', () => {
  const items = data.data.items;
  it('handles every operator', () => {
    expect(filterArray(items, 'status', 'equals', 'active').map((i: any) => i.id)).toEqual([1, 3]);
    expect(filterArray(items, 'status', 'notEquals', 'active').map((i: any) => i.id)).toEqual([2]);
    expect(filterArray(items, 'owner.name', 'contains', 'ad').map((i: any) => i.id)).toEqual([1]);
    expect(filterArray(items, 'price', 'greaterThan', '20').map((i: any) => i.id)).toEqual([2, 3]);
    expect(filterArray(items, 'price', 'lessThan', '20').map((i: any) => i.id)).toEqual([1]);
    expect(filterArray(items, 'owner', 'exists', '').map((i: any) => i.id)).toEqual([1, 2]);
  });
});

describe('renameKeys / pickFields', () => {
  it('renames on objects and arrays, including nested sources', () => {
    expect(renameKeys({ a: 1, b: 2 }, [{ from: 'a', to: 'x' }])).toEqual({ b: 2, x: 1 });
    expect(renameKeys([{ owner: { name: 'Ada' } }], [{ from: 'owner.name', to: 'ownerName' }])).toEqual([
      { owner: { name: 'Ada' }, ownerName: 'Ada' },
    ]);
  });
  it('picks fields with aliases', () => {
    expect(pickFields(data.data.items[0], ['id', 'owner.name as owner'])).toEqual({ id: 1, owner: 'Ada' });
  });
});

describe('parseJsonBody / toItems', () => {
  it('parses strings, passes objects, rejects invalid JSON', () => {
    expect(parseJsonBody('{"a":1}')).toEqual({ a: 1 });
    expect(parseJsonBody({ a: 1 })).toEqual({ a: 1 });
    expect(parseJsonBody('')).toBeUndefined();
    expect(() => parseJsonBody('{bad')).toThrow();
  });
  it('splits arrays into items when requested', () => {
    expect(toItems([{ a: 1 }, 2], 'result', true)).toEqual([{ a: 1 }, { result: 2 }]);
    expect(toItems([1, 2], 'result', false)).toEqual([{ result: [1, 2] }]);
  });
});
