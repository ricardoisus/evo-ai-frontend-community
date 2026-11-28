import type { Rule } from './trackingApi';

// The API may return object keys in any order.
function stable(value: unknown): string {
  if (!value || typeof value !== 'object') return JSON.stringify(value) ?? '';
  return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${key}:${stable(item)}`).join(',')}}`;
}

export function hasUnpublishedChanges(rule: Rule) {
  return Boolean(rule.published) && stable(rule.draft) !== stable(rule.published);
}
