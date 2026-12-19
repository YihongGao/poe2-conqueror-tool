import { configDefaults, defineConfig } from 'vitest/config';

// Worktrees under .claude/worktrees hold full copies of src; their tests are theirs to run.
export default defineConfig({
  test: { exclude: [...configDefaults.exclude, '.claude/**', '.cache/**'], testTimeout: 30000 },
});
