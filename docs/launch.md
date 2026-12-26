# Launch

For the owner, by hand. Do these in order, on one day: the README and the website
point at each other. Nothing here happens by itself. The only workflow runs checks.

## Before

```sh
git switch main && git pull
git status                      # nothing to commit
pnpm install --frozen-lockfile
pnpm check                      # lint, types, tests, build
pnpm build:www                  # the website, in www/dist
```

- Test on your phone.
- `ls www/dist/r/button.json` shows the file that `shadcn add` reads.

## 1. Make the repository public

All of the history becomes public, with the name and email on every commit. Look
first:

```sh
git log --all --format='%an <%ae>' | sort -u
git log --all -p | grep -inE 'api[_-]?key|secret|password *=|BEGIN [A-Z ]*PRIVATE KEY'
git branch -r                   # delete branches that should not be seen
```

Then on GitHub: Settings, General, Danger Zone, Change visibility.

Check, signed out:

- <https://github.com/0xrnp/dotzy> opens, the README reads well and the licence
  shows as MIT.
- The `check` workflow is green under Actions.
- Issues are on. Turn on secret scanning and private vulnerability reporting
  under Settings, Code security.

## 2. Publish to npm

On 25 Dec 2026 the name `dotzy` was free. npm can still refuse a name that is
too close to another one, and only says so when you publish. If it does, use the
scoped name `@0xrnp/dotzy`: change `name` in `package.json`, then search for
every import and install of `dotzy` and change those too:

```sh
git grep -nE "['\"\`]dotzy(/[^'\"\`]*)?['\"\`]|(install|add|i) dotzy|node_modules/dotzy|[{ ]dotzy:"
```

That finds imports such as `'dotzy'` and `'dotzy/styles.css'`, install
commands, the line in `scripts/api.mjs` that writes the examples of the docs and
the `paths` entry in `scripts/guides.mjs`. Run `pnpm check` afterwards.

1. Have an npm account with two-factor sign-in, then `npm login`.
2. `npm view dotzy` should still answer 404.
3. Delete `"private": true` from `package.json`. It is there so that nothing is
   published by accident. In `CHANGELOG.md`, write the day after the version:
   `## 0.1.0 (2027-01-05)`. Commit and push.
4. Look, then publish. The build runs by itself before packing. A version can
   never be published twice.

   ```sh
   pnpm publish --dry-run          # LICENSE, README, CHANGELOG, dist, skills
   pnpm publish
   git tag v0.1.0 && git push origin v0.1.0
   ```

Check, in an empty folder elsewhere:

```sh
npm view dotzy version        # 0.1.0
npm create vite@latest try -- --template react-ts
cd try && npm install && npm install dotzy
```

Put the example of the README in `src/App.tsx`, then `npm run dev` and
`npm run build`.

## 3. Put the website on Cloudflare Pages

In `www/released.ts` set `RELEASED = true`, then commit and push. Until then the
website is a quiet one: it says beside every install command that nothing is
released yet, there are no links to the repository, and the files under `/r/` that
hold the source are left out. It can be online like that before the launch, and
anybody with the address can open it.

Search engines are asked not to list the website until `LISTED = true` in the same
file. Set it when people may hear of Dotzy.

Once, by hand, from your own machine:

```sh
pnpm build:www
npx wrangler login
npx wrangler pages project create dotzy --production-branch main --force
npx wrangler pages deploy www/dist --project-name dotzy --branch main
```

`--force` makes a project of Cloudflare Pages. Without it Cloudflare makes a Worker,
and a Worker can only have an address whose whole domain is on Cloudflare.

Run the first and last line again for every change. To have Cloudflare build on
every push instead, make the project from Workers & Pages, Create, Pages, Connect
to Git (choose one way at the start: a project cannot be switched later), with
build command `pnpm build:www`, output directory `www/dist` and the variables
`NODE_VERSION=24` and `PNPM_VERSION=12.29.0`.

Check the `pages.dev` address that it prints, then add the domain: Workers &
Pages, the project, Custom domains, Set up a custom domain, `dotzy.0xrnp.in`. If
the DNS of `0xrnp.in` is on Cloudflare, it writes the record itself. If not, add a
`CNAME` for `dotzy` to the `pages.dev` address at your DNS host, after the step in
the dashboard and not before it.

Check:

- <https://dotzy.0xrnp.in> opens with a valid certificate, and so does a component
  page opened directly, such as `/components/button`.
- A wrong address shows the not-found page.
- <https://dotzy.0xrnp.in/r/button.json> and <https://dotzy.0xrnp.in/llms.txt>
  answer.
- In a fresh project with a `components.json` (`npx shadcn@latest init`),
  `npx shadcn@latest add https://dotzy.0xrnp.in/r/canvas.json` adds
  `components/dotzy/` and the project builds.
- On your phone, in light and in dark.

## Every version after that

1. In `CHANGELOG.md`, put the new version on top with its day and what came with
   it: new components under `### New components`, each with a link to its page.
   Set the same number in `package.json`.
2. `pnpm check`, then commit, push, `pnpm publish`, and tag it as above.
3. `gh release create v0.2.0 --notes "..."` with the text of that version, for
   those who watch the repository.
4. Put the website up again. It shows what is new by itself.

## If something is wrong

- Website: in the project's Deployments, roll back to the one before.
- npm: publish a fix as `0.1.1`. `npm deprecate dotzy@0.1.0 "reason"` warns
  those who install the broken one. Unpublishing is limited and the number stays
  used.
- Repository: it can be made private again, but what was copied stays copied.
