/**
 * Pure helpers used by the HttpTransform node.
 * No n8n imports here so they can be unit-tested in isolation.
 */

export type JsonObject = Record<string, unknown>;

/** Join a base URL and a path without doubling or dropping slashes. Absolute URLs are returned unchanged. */
export function resolveUrl(url: string, baseUrl?: string): string {
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed) || !baseUrl) return trimmed;
  return `${baseUrl.replace(/\/+$/, '')}/${trimmed.replace(/^\/+/, '')}`;
}

/**
 * Resolve a dot-notation path. Supports array indexes ("items.0.id" or "items[0].id")
 * and returns undefined for missing segments instead of throwing.
 */
export function getNestedValue(obj: unknown, path: string): unknown {
  if (!path || !path.trim()) return obj;
  const keys = path
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .map((k) => k.trim())
    .filter(Boolean);
  let current: unknown = obj;
  for (const key of keys) {
    if (current === null || current === undefined) return undefined;
    if (Array.isArray(current) && /^-?\d+$/.test(key)) {
      const idx = Number(key);
      current = current[idx < 0 ? current.length + idx : idx];
    } else if (typeof current === 'object') {
      current = (current as JsonObject)[key];
    } else {
      return undefined;
    }
  }
  return current;
}

export type FilterOperator = 'equals' | 'notEquals' | 'contains' | 'greaterThan' | 'lessThan' | 'exists';

/** Filter an array of objects by a (possibly nested) field. */
export function filterArray(arr: unknown[], field: string, operator: FilterOperator, value: string): unknown[] {
  return arr.filter((item) => {
    if (typeof item !== 'object' || item === null) return false;
    const actual = getNestedValue(item, field);
    switch (operator) {
      case 'exists':
        return actual !== undefined && actual !== null;
      case 'equals':
        return actual !== undefined && String(actual) === value;
      case 'notEquals':
        return String(actual) !== value;
      case 'contains':
        return actual !== undefined && actual !== null && String(actual).toLowerCase().includes(value.toLowerCase());
      case 'greaterThan':
        return Number(actual) > Number(value);
      case 'lessThan':
        return Number(actual) < Number(value);
      default:
        return false;
    }
  });
}

/** Rename keys on an object, or on every object of an array. Nested source paths are supported for "from". */
export function renameKeys(data: unknown, mappings: Array<{ from: string; to: string }>): unknown {
  const valid = mappings.filter((m) => m.from && m.to);
  const renameOne = (value: unknown): unknown => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return value;
    const obj: JsonObject = { ...(value as JsonObject) };
    for (const { from, to } of valid) {
      if (from in obj) {
        const v = obj[from];
        delete obj[from];
        obj[to] = v;
      } else if (from.includes('.')) {
        const v = getNestedValue(value, from);
        if (v !== undefined) obj[to] = v;
      }
    }
    return obj;
  };
  return Array.isArray(data) ? data.map(renameOne) : renameOne(data);
}

/** Keep only the listed fields (dot paths allowed; output keys are the last path segment unless aliased "path as alias"). */
export function pickFields(data: unknown, fields: string[]): unknown {
  const specs = fields
    .map((f) => f.trim())
    .filter(Boolean)
    .map((f) => {
      const [path, alias] = f.split(/\s+as\s+/i);
      return { path: path.trim(), key: (alias ?? path.split('.').pop() ?? path).trim() };
    });
  const pickOne = (value: unknown): unknown => {
    if (typeof value !== 'object' || value === null) return value;
    const out: JsonObject = {};
    for (const { path, key } of specs) out[key] = getNestedValue(value, path);
    return out;
  };
  return Array.isArray(data) ? data.map(pickOne) : pickOne(data);
}

/** Parse the JSON body parameter (n8n may pass a string or an already-parsed object). */
export function parseJsonBody(raw: unknown): unknown {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw !== 'string') return raw;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  return JSON.parse(trimmed);
}

/** Turn a transformed value into n8n output items. */
export function toItems(value: unknown, outputField: string, split: boolean): JsonObject[] {
  if (split && Array.isArray(value)) {
    return value.map((v) => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as JsonObject) : { [outputField]: v }));
  }
  return [{ [outputField]: value }];
}
