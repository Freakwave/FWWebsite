import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const GUARD_SCRIPT = path.resolve('.github/scripts/ai-diff-guard.sh');
const tempDirs = [];

function makeTempRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-diff-guard-'));
  tempDirs.push(dir);
  execFileSync('git', ['init'], { cwd: dir });
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: dir });
  execFileSync('git', ['config', 'user.name', 'Test User'], { cwd: dir });

  fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'tests', 'e2e'), { recursive: true });
  fs.mkdirSync(path.join(dir, '.github', 'workflows'), { recursive: true });

  fs.writeFileSync(path.join(dir, 'src', 'app.js'), 'export const value = 1;\n');
  fs.writeFileSync(path.join(dir, 'tests', 'e2e', 'sample.spec.js'), "test('works', () => expect(1).toBe(1));\n");
  fs.writeFileSync(path.join(dir, '.github', 'workflows', 'deploy.yml'), 'name: Test\n');
  fs.writeFileSync(path.join(dir, 'package.json'), '{"name":"demo"}\n');

  execFileSync('git', ['add', '.'], { cwd: dir });
  execFileSync('git', ['commit', '-m', 'init'], { cwd: dir });
  return dir;
}

function runGuard(cwd) {
  try {
    const stdout = execFileSync('bash', [GUARD_SCRIPT, 'HEAD'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { ok: true, output: stdout };
  } catch (err) {
    return { ok: false, output: `${err.stdout || ''}${err.stderr || ''}` };
  }
}

afterEach(() => {
  while (tempDirs.length) {
    fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
  }
});

describe('ai-diff-guard.sh', () => {
  it('allows a clean source fix without touching protected files or weakening tests', () => {
    const repo = makeTempRepo();
    fs.writeFileSync(path.join(repo, 'src', 'app.js'), 'export const value = 2;\n');
    const result = runGuard(repo);
    expect(result.ok).toBe(true);
    expect(result.output).toContain('AI diff guard passed.');
  });

  it('rejects an empty diff', () => {
    const repo = makeTempRepo();
    const result = runGuard(repo);
    expect(result.ok).toBe(false);
    expect(result.output).toContain('no changes were produced');
  });

  it('rejects modifications to protected files', () => {
    const repo = makeTempRepo();
    fs.writeFileSync(path.join(repo, '.github', 'workflows', 'deploy.yml'), 'name: Hacked\n');
    const result = runGuard(repo);
    expect(result.ok).toBe(false);
    expect(result.output).toContain('protected files were modified');
  });

  it('rejects modifications to package.json', () => {
    const repo = makeTempRepo();
    fs.writeFileSync(path.join(repo, 'package.json'), '{"name":"changed"}\n');
    const result = runGuard(repo);
    expect(result.ok).toBe(false);
    expect(result.output).toContain('protected files were modified');
  });

  it('rejects deleted test files', () => {
    const repo = makeTempRepo();
    fs.rmSync(path.join(repo, 'tests', 'e2e', 'sample.spec.js'));
    const result = runGuard(repo);
    expect(result.ok).toBe(false);
    expect(result.output).toContain('test files were deleted');
  });

  it('rejects adding test.skip in tests/', () => {
    const repo = makeTempRepo();
    fs.writeFileSync(path.join(repo, 'tests', 'e2e', 'sample.spec.js'), "test.skip('works', () => {});\n");
    const result = runGuard(repo);
    expect(result.ok).toBe(false);
    expect(result.output).toContain('forbidden test-weakening pattern');
  });

  it('rejects adding it.only in a new untracked test file', () => {
    const repo = makeTempRepo();
    fs.writeFileSync(path.join(repo, 'tests', 'e2e', 'extra.spec.js'), "it.only('shortcut', () => {});\n");
    const result = runGuard(repo);
    expect(result.ok).toBe(false);
    expect(result.output).toContain('forbidden test-weakening pattern');
  });
});
