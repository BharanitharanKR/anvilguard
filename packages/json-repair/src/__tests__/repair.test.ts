import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { repairAndValidateJson } from '../index.ts';

describe('@anvilguard/json-repair', () => {
  it('repairs markdown-wrapped JSON with trailing commas and validates schema', () => {
    const llmText = `Here is the structured output:\n\`\`\`json\n{"action": "approve", "confidence": 0.95,}\n\`\`\`\nHope that helps!`;
    const res = repairAndValidateJson<{ action: string; confidence: number }>(llmText, {
      type: 'object',
      required: ['action', 'confidence'],
      properties: {
        action: { type: 'string', enum: ['approve', 'reject'] },
        confidence: { type: 'number' },
      },
    });

    assert.equal(res.ok, true);
    assert.equal(res.repaired, true);
    assert.deepEqual(res.value, { action: 'approve', confidence: 0.95 });
  });

  it('reports schema validation errors clearly', () => {
    const res = repairAndValidateJson('{"action": "unknown"}', {
      type: 'object',
      required: ['action', 'confidence'],
      properties: { action: { enum: ['approve', 'reject'] } },
    });
    assert.equal(res.ok, false);
    assert.equal(res.errors.length, 2);
  });
});
