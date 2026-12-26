# Set up a new clone

After these steps, `node --run check` passes in your clone, and git refuses a commit that breaks a check.

1. **Install Node 26.15.1 or later.** `node --version` prints it.
2. **Get pnpm through Corepack.** Node 26 comes without Corepack, so install it first, in the version that the workflow uses. `pnpm --version` then prints the version that `package.json` names.

   ```sh
   npm install --global corepack@0.35.0
   corepack enable
   ```

3. **Install the dependencies.** No install script of a package runs.

   ```sh
   pnpm install --frozen-lockfile
   ```

4. **Turn on the hooks.** git does not do this for a clone.

   ```sh
   git config core.hooksPath .githooks
   ```

5. **Run every check.** It ends without a line that says `failed`.

   ```sh
   node --run check
   ```

From now on, each commit runs the static checks and checks its subject. Stage every change first: a commit with unstaged changes is refused, because it would differ from what is checked. A commit that breaks a check is refused too:

```
commit: write the subject as <type>(<scope>): <subject> or <type>: <subject>, with one of the types feat, fix, docs, style, refactor, test, chore.
```

## When a check fails here and passes in CI

The format check reads the `.gitignore` of the repository and no global ignore file of git. A file that only your global ignore file hides is checked. Add its pattern to `.gitignore`.
