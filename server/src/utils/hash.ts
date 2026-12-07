import crypto from 'node:crypto';

export function computeSubmissionHash(userId: string, normalizedTexts: string[]): string {
  const payload = `${userId}\n${normalizedTexts.join('\n---TEXT---\n')}`;
  return crypto.createHash('sha256').update(payload, 'utf8').digest('hex');
}
