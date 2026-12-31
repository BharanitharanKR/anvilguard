export interface SimpleJsonSchema {
  type?: 'object' | 'array' | 'string' | 'number' | 'boolean';
  required?: string[];
  properties?: Record<string, { type?: string; enum?: unknown[] }>;
}

export interface RepairResult<T = unknown> {
  ok: boolean;
  repaired: boolean;
  value?: T;
  rawJson?: string;
  errors: string[];
}

function stripFencesAndTrailingCommas(raw: string): { text: string; changed: boolean } {
  let text = raw.trim();
  const orig = text;

  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  if (fenceMatch) {
    text = fenceMatch[1].trim();
  }

  const firstBrace = text.indexOf('{');
  const firstBracket = text.indexOf('[');
  let start = -1;
  if (firstBrace >= 0 && firstBracket >= 0) start = Math.min(firstBrace, firstBracket);
  else start = Math.max(firstBrace, firstBracket);

  if (start > 0) {
    text = text.slice(start);
  }

  const lastBrace = text.lastIndexOf('}');
  const lastBracket = text.lastIndexOf(']');
  const end = Math.max(lastBrace, lastBracket);
  if (end >= 0 && end < text.length - 1) {
    text = text.slice(0, end + 1);
  }

  // Remove trailing commas before closing braces/brackets outside normal valid JSON
  text = text.replace(/,\s*([}\]])/g, '$1');

  return { text, changed: text !== orig };
}

function validateSimpleSchema(value: unknown, schema?: SimpleJsonSchema): string[] {
  if (!schema) return [];
  const errors: string[] = [];

  if (schema.type === 'array' && !Array.isArray(value)) {
    errors.push('Expected JSON array');
    return errors;
  }
  if (schema.type === 'object' && (typeof value !== 'object' || value === null || Array.isArray(value))) {
    errors.push('Expected JSON object');
    return errors;
  }

  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const obj = value as Record<string, unknown>;
    for (const reqKey of schema.required ?? []) {
      if (obj[reqKey] === undefined) {
        errors.push(`Missing required property "${reqKey}"`);
      }
    }
    for (const [prop, def] of Object.entries(schema.properties ?? {})) {
      if (obj[prop] === undefined) continue;
      if (def.type && typeof obj[prop] !== def.type) {
        errors.push(`Property "${prop}" expected type "${def.type}", got "${typeof obj[prop]}"`);
      }
      if (def.enum && !def.enum.includes(obj[prop])) {
        errors.push(`Property "${prop}" must be one of ${JSON.stringify(def.enum)}`);
      }
    }
  }

  return errors;
}

/**
 * Repair markdown-wrapped or trailing-comma LLM JSON output and validate against a schema.
 */
export function repairAndValidateJson<T = unknown>(
  rawOutput: string,
  schema?: SimpleJsonSchema
): RepairResult<T> {
  const { text, changed } = stripFencesAndTrailingCommas(rawOutput);
  let parsed: T;
  try {
    parsed = JSON.parse(text) as T;
  } catch (err) {
    return { ok: false, repaired: changed, errors: [`Invalid JSON: ${(err as Error).message}`] };
  }

  const schemaErrors = validateSimpleSchema(parsed, schema);
  if (schemaErrors.length > 0) {
    return { ok: false, repaired: changed, value: parsed, rawJson: text, errors: schemaErrors };
  }

  return { ok: true, repaired: changed, value: parsed, rawJson: text, errors: [] };
}
