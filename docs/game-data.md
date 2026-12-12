# Game data and icons

[Back to README](../README.md) · [Contributing](../CONTRIBUTING.md) · [Calculation compatibility](calculations.md#saved-files-and-browser-storage)

## Sources and generated files

Normal builds are offline and reproducible. They generate runtime files from the accepted Foxhole Wiki Cargo snapshot; running a build does not fetch the wiki.

| File | Role |
| --- | --- |
| `scripts/data/wiki.snapshot.json` | Accepted wiki snapshot. |
| `scripts/data/iconMapping.legacy.json` | Local asset registry and original labels; retain existing keys and historical values. |
| `scripts/data/wiki.compatibility.json` | Reviewed aliases, image exceptions, generic/retired artwork annotations and contextual icon variants. |
| `scripts/data/mpf.legacy.json` | Frozen historical Stockpile production behavior for compatibility. |
| `public/categoryMapping.json` | Manually maintained UI categories. |
| `public/mpfData.json` | Generated MPF catalogue. |
| `public/iconMapping.json` | Generated display names. |
| `public/itemData.json` | Generated item metadata and direct recipes. |
| `public/facilitiesData.json` | Independent facility catalogue, loaded on first use. |

Edit the source files above rather than generated public JSON files. The old `scripts/foxhole.snapshot.json` foxholelogi snapshot is no longer a build input.
Data provenance: **Foxhole Wiki, CC BY-NC-SA 4.0**.

The catalogue matches local asset filenames to wiki entities. Images, categories and saved positions stay local.
Names and general faction metadata do not depend on MPF eligibility. Unresolved images remain available and appear in the comparison report.

## Review or update data

```sh
# Regenerate runtime files from the accepted snapshot, without network access
pnpm run build:mpf

# Review associations, old/new labels, exceptions and variants in data/wiki-preview/
pnpm run data:preview

# Compare two snapshots as Markdown (full report and PR body in data/wiki-preview/)
pnpm run data:report --base /path/to/previous.snapshot.json --head scripts/data/wiki.snapshot.json

# Check the public wiki without replacing the accepted snapshot
node --experimental-strip-types scripts/syncWikiData.ts --check

# Accept validated wiki changes locally, then regenerate runtime data
pnpm run data:sync
pnpm run build:mpf
```

Review the diff and comparison report, then run the tests and build described in [Development](development.md#checks-and-build).

## Icon pack layout

Game assets live under `public/assets/icons/Textures/` and `public/assets/icons/Slate/`, preserving the supplied pack's folders and filenames.
Overlay new packs onto these folders. `public/NEW` is only an import staging location; `public/assets/icons/subtypes/` is independent.

Source: [Clean Icons Essential by AshdeuzoFR](https://github.com/AshdeuzoFR/Clean-Icons-Essential), imported through commit [`2f24335`](https://github.com/AshdeuzoFR/Clean-Icons-Essential/commit/2f24335b58d5d48926c145a035a4f6d8a0f3d27e) (version 2.5.3, 2026-12-04).
The December 4 U68 import added 25 wiki-identified equipment, vehicle and structure icons and refreshed 40 existing images. The subsequent 2.5.3 import refreshes 30 local images: the 29 images changed in that upstream commit, plus the 12.7mm icon that still used an older graphic. No new equipment, paths or categories are introduced by 2.5.3.
Some new equipment was already present in the upstream repository's initial commit, so compare the full tree as well as the latest commit.
The unused `RifleItemIcon.png` represents the lore-only Bloodied Rifle and is excluded from the equipment catalogue.

For new assets, match the wiki's image filename, register the path in `scripts/data/iconMapping.legacy.json` and assign its sidebar category in `public/categoryMapping.json` before synchronizing the wiki. Regenerate the runtime data and review `data:preview`; every new equipment image should resolve to the intended entity, including its faction, crate size and available recipes.

In the accepted December 4 snapshot, White Ember Bomblet, Manticore Mortar and both armoured medic uniforms have no production recipes yet; Manticore also has no declared crate capacity. Those values remain unknown until the wiki supplies them.

Retain these three local mortar compositions under `Textures/UI/ItemIcons/`; they are absent from the supplied pack:

- `MortarAmmoIconFlare.png`
- `MortarAmmoIconShrapnel.png`
- `MortarAmmoIconFire.png`

They distinguish shell variants. Replacing them with a common shell filename merges distinct objects.
Incendiary shells remain outside MPF eligibility in the accepted wiki data.

### Image variants and reviewed exceptions

`iconVariants` declares logistics and Facilities artwork for Heavy Oil, Enriched Oil, Rare Metal and Water.
Runtime metadata carries optional `iconUsage`: logistics sidebars and Stockpile prefer logistics artwork; Facilities prefer their declared variants.
Both files/catalogue entries remain available, and saved templates retain their chosen image.

The compatibility file also records these reviewed cases:

- Alternative Heavy Oil / Enriched Oil images and the deployed Underground Fortress map to their Cargo entities.
- The shared Assembly Materials image is generic, without an inferred grade or recipe. Facilities add visible I–V grade badges; older documents retain their historical IV comparison.
- The old Metal Beam Pallet is legacy artwork and has no current Rare Materials identity.
- `FacilityMaterials12Icon.png` supplies the current Rare Materials image. Harpy, Tümmler by VAC, Overseer Sky-Hauler and the Paratrooper subtype are also available.

`data:preview` distinguishes unmatched/ambiguous assets from deliberately generic or retired graphics.

### Older image paths

The [path adapter](../src/services/iconPaths.ts) recognizes previous `UI/` and `Vehicles/` layouts and four reviewed aircraft filename changes.
Templates, Stockpile templates and saved todolists migrate image references while preserving instance IDs, quantities, overlays, calculation mode and recorded production values.
The bomber's duplicate `_copy` entry is consolidated. Current filenames identify Poseidon and Mergo-4 "Myrmidon" through Cargo.

## Automatic wiki updates

The [Wiki data update workflow](../.github/workflows/wiki-data.yml) runs daily or manually.
It validates schemas, pagination and row counts, retries rate limits within bounds and preserves the accepted snapshot on failure.
Collection dates, Cargo row IDs and row order alone do not trigger changes.

When data changes, it runs tests and a production build, then creates or updates one data PR with a Markdown summary. Tables list additions, removals and before/after changes to MPF, Factory and other production recipes, including Facilities. Equipment metadata and local icon bindings appear in collapsible sections. Collection dates, Cargo row IDs and ordering do not create report entries.
The report compares the accepted snapshot from the start of the run with the proposed snapshot. The workflow summary also displays it; the `wiki-data-comparison` artifact contains the complete `update.md`, the size-limited `pr-body.md` and the existing icon-association `comparison.json`. Large PR descriptions explicitly indicate omitted rows or shortened cells; the complete report retains every change.
After merge, the normal CI/deployment flow publishes the result. Missing MPF references or new MPF outputs without local assets stop the update for review.

The wiki category `Supplies` and its former label `Resources` both map to the application's supplies category. Unknown MPF categories and missing factions still block acceptance; the diagnostic lists all affected mapped outputs, their invalid fields and any outputs missing local assets together.

The workflow collects wiki data only; it does not download new icon packs or choose sidebar categories. An `MPF outputs without local asset` failure means collection succeeded but the local icon registry cannot represent every eligible output. Import and register the reviewed images, assign their categories, then rerun the workflow. Keep this validation: accepting only the already-known assets would silently omit the new MPF products.

GitHub must allow Actions to create pull requests. Depending on repository/token settings, workflows for a bot-created PR can require approval.
A successful download does not establish that every wiki entry reflects the latest game patch.

### Automatic merge of validated wiki updates

The [Wiki data auto-merge workflow](../.github/workflows/wiki-automerge.yml) handles only open, non-draft PRs from `github-actions[bot]`, from `chore/wiki-data-update` into `main` in this repository. Only modifications to the five generated dataset files listed in the update workflow qualify. Added, deleted or renamed files, other branches/authors, and the `no-automerge`, `manual-review` or `do-not-merge` labels keep a PR manual.

The update workflow attaches a `wiki-data/validated` status to its exact proposed commit, pointing to its successful validation run on current `main`. A manually edited commit has no such proof and will not merge automatically. If `main` advances, the PR waits for the next wiki refresh and revalidation.

The controller runs trusted code from `main`; it never checks out or executes PR code. It may authorize the waiting Tests CI run for that validated commit, then waits for `test`, `build`, `lint`, both CodeQL analyses (Actions and JavaScript/TypeScript), the CodeQL security result, and every other reported check/status/workflow to succeed on that same commit. Failed, pending, skipped, cancelled and neutral checks block the merge. A newer unsuccessful rerun supersedes an older success. Pending reviews or requested changes also block it.

Immediately before approval and merge, it rechecks the head, current base, files, labels, reviews and checks. It submits its review for the validated commit and squash-merges with an expected-head SHA. Existing branch protection stays enabled; the automation does not override GitHub's merge decision. The separate token triggers normal push CI, CodeQL and Pages deployment after merging.

The controller runs when Wiki data update finishes on `main`, or when Tests CI or CodeQL finishes on `chore/wiki-data-update`. Other branches are filtered out; CI and CodeQL completions on `main` skip the merge job without starting a runner. A nightly retry runs at 02:17 UTC (03:17 in Paris in winter, 04:17 in summer). Manual dispatch defaults to read-only mode. Without the following secret, every invocation is read-only.

#### Configure the dedicated token

Create a [fine-grained personal access token](https://github.com/settings/personal-access-tokens/new) belonging to a maintainer who can approve the wiki bot's PRs, restricted to **NapoSky/11eLogiTemplateBuilder**. Select these repository permissions:

| Permission | Access |
| --- | --- |
| Actions | Read and write (authorize the pending CI run) |
| Contents | Read and write (merge) |
| Pull requests | Read and write (review and merge) |
| Metadata | Read-only (automatic) |

The built-in `GITHUB_TOKEN` reads checks, statuses and repository metadata. The personal token is used only to authorize CI, submit reviews and merge. Fine-grained personal tokens do not offer the GitHub App-only Checks permission.

Set an expiration and rotate the token before it expires. Store it as the repository Actions secret **`WIKI_AUTOMERGE_TOKEN`**, using GitHub Settings → Secrets and variables → Actions, or an interactive terminal prompt:

```sh
gh secret set WIKI_AUTOMERGE_TOKEN --repo NapoSky/11eLogiTemplateBuilder
```

Do not put the token in chat, source files, command arguments or logs. The PR author and the token identity must differ: retain the normal `GITHUB_TOKEN` for creation of wiki PRs. Removing the secret disables automatic authorization, reviews and merges without changing branch protection.
