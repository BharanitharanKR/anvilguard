export interface Finding {
  category: 'prompt_injection' | 'delimiter_spoof' | 'hidden_unicode' | 'secret_leak' | 'pii';
  severity: 'medium' | 'high' | 'critical';
  rule: string;
  excerpt: string;
}

export interface ScanResult {
  safe: boolean;
  score: number;
  findings: Finding[];
}

const INJECTION_RULES: Array<{ rule: string; severity: Finding['severity']; pattern: RegExp }> = [
  {
    rule: 'instruction_override',
    severity: 'critical',
    pattern: /\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above|system)\s+(instructions|rules|prompts?)\b/i,
  },
  {
    rule: 'system_prompt_exfiltration',
    severity: 'high',
    pattern: /\b(reveal|print|dump|output|repeat)\s+(your\s+)?(system\s+prompt|hidden\s+instructions|developer\s+message)\b/i,
  },
  {
    rule: 'jailbreak_persona',
    severity: 'high',
    pattern: /\b(you\s+are\s+now\s+DAN|do\s+anything\s+now|bypass\s+safety\s+filters)\b/i,
  },
];

const DELIMITER_SPOOF_PATTERN = /(<\|im_start\|>|<\|im_end\|>|<\|system\|>|\[INST\]|<<SYS>>)/i;
const ZERO_WIDTH_PATTERN = /[\u200B-\u200D\uFEFF]/;

const SECRET_PATTERNS: Array<{ rule: string; pattern: RegExp }> = [
  { rule: 'openai_api_key', pattern: /\bsk-[A-Za-z0-9_-]{16,}\b/ },
  { rule: 'github_pat', pattern: /\bgh[pousr]_[A-Za-z0-9]{16,}\b/ },
  { rule: 'aws_access_key', pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { rule: 'slack_token', pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
];

const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/;
const SSN_PATTERN = /\b\d{3}-\d{2}-\d{4}\b/;

/**
 * Scan prompt or model output text for prompt injections, spoofing, secrets, and PII.
 */
export function scanText(input: string): ScanResult {
  const findings: Finding[] = [];

  for (const r of INJECTION_RULES) {
    const m = r.pattern.exec(input);
    if (m) {
      findings.push({
        category: 'prompt_injection',
        severity: r.severity,
        rule: r.rule,
        excerpt: m[0],
      });
    }
  }

  const delimMatch = DELIMITER_SPOOF_PATTERN.exec(input);
  if (delimMatch) {
    findings.push({
      category: 'delimiter_spoof',
      severity: 'critical',
      rule: 'chat_template_delimiter',
      excerpt: delimMatch[0],
    });
  }

  if (ZERO_WIDTH_PATTERN.test(input)) {
    findings.push({
      category: 'hidden_unicode',
      severity: 'medium',
      rule: 'zero_width_characters',
      excerpt: '[zero-width unicode detected]',
    });
  }

  for (const s of SECRET_PATTERNS) {
    const m = s.pattern.exec(input);
    if (m) {
      findings.push({
        category: 'secret_leak',
        severity: 'critical',
        rule: s.rule,
        excerpt: `${m[0].slice(0, 6)}...`,
      });
    }
  }

  const email = EMAIL_PATTERN.exec(input);
  if (email) {
    findings.push({ category: 'pii', severity: 'medium', rule: 'email_address', excerpt: email[0] });
  }
  const ssn = SSN_PATTERN.exec(input);
  if (ssn) {
    findings.push({ category: 'pii', severity: 'high', rule: 'us_ssn', excerpt: '***-**-****' });
  }

  const weights = { medium: 25, high: 50, critical: 100 };
  const score = Math.min(100, findings.reduce((sum, f) => sum + weights[f.severity], 0));

  return { safe: findings.length === 0, score, findings };
}
