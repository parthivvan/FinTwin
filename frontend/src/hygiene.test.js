import { describe, it, expect } from 'vitest';
import { ESLint } from 'eslint';

describe('Codebase Hygiene & Zero-Warning Assurance', () => {
  it('guarantees zero ESLint warnings and zero errors across all source files', async () => {
    const eslint = new ESLint();
    const results = await eslint.lintFiles(['src/**/*.{js,jsx}']);
    const totalWarnings = results.reduce((acc, r) => acc + r.warningCount, 0);
    const totalErrors = results.reduce((acc, r) => acc + r.errorCount, 0);

    const problemFiles = results
      .filter((r) => r.warningCount > 0 || r.errorCount > 0)
      .map((r) => ({
        file: r.filePath,
        problems: r.messages.map((m) => `${m.line}:${m.column} [${m.ruleId}] ${m.message}`),
      }));

    expect(problemFiles).toEqual([]);
    expect(totalWarnings).toBe(0);
    expect(totalErrors).toBe(0);
  }, 30000);
});
