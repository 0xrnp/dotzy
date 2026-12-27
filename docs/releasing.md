# Releasing

For the owner, by hand. Nothing here happens by itself: the only workflow runs
checks. Version 0.1.0 came out on 26 Dec 2026.

The package is `@0xrnp/dotzy`. npm refused plain `dotzy`, because it is too close
to `dot` and `docz`. Everything else is called Dotzy.

## A new version

1. In `CHANGELOG.md`, put the new version on top with its day and what came with
   it: new components under `### New components`, each with a link to its page.
   Set the same number in `package.json`.
2. Check, commit and push. Wait until the `check` workflow is green.

   ```sh
   git switch main && git pull
   pnpm install --frozen-lockfile
   pnpm check                      # lint, types, tests, build
   ```

3. Publish. The build runs by itself before packing. A version can never be
   published twice.

   ```sh
   npm login
   pnpm publish --dry-run          # LICENSE, README, CHANGELOG, dist, skills
   pnpm publish
   npm view @0xrnp/dotzy version   # the new number
   ```

   If npm still shows the old number, look under Staged Packages on npmjs.com:
   the version may wait for your approval there.
4. Try it in an empty folder elsewhere, with the example of the README in
   `src/App.tsx`:

   ```sh
   npm create vite@latest try -- --template react-ts
   cd try && npm install && npm install @0xrnp/dotzy
   npm run build
   ```

5. Tag it: `git tag v0.2.0 && git push origin v0.2.0`. For those who watch the
   repository, `gh release create v0.2.0 --notes "..."` with the text of that
   version.
6. Put the website up again. It shows what is new by itself.

## The website

It is a project of Cloudflare Pages called `dotzy`. A `CNAME` at the DNS host of
`0xrnp.in` leads `dotzy.0xrnp.in` to `dotzy.pages.dev`. For every change:

```sh
pnpm build:www
npx wrangler login
npx wrangler pages deploy www/dist --project-name dotzy --branch main
```

Search engines may list it. `LISTED = false` in `www/listed.ts` asks them to stay
away. The picture that shows with a shared link is `www/public/og.png`.

Check:

- <https://dotzy.0xrnp.in> opens, and so does a component page opened directly,
  such as `/components/button`. A wrong address shows the not-found page.
- <https://dotzy.0xrnp.in/r/button.json> and <https://dotzy.0xrnp.in/llms.txt>
  answer.
- In a fresh project with a `components.json` (`npx shadcn@latest init`),
  `npx shadcn@latest add https://dotzy.0xrnp.in/r/canvas.json` adds
  `components/dotzy/` and the project builds.
- On your phone, in light and in dark.

## If something is wrong

- Website: in the project's Deployments, roll back to the one before.
- npm: publish a fix with the next number. `npm deprecate` with the package, the
  number and a reason warns those who install the broken one. Unpublishing is
  limited and the number stays used.
