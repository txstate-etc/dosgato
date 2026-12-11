# Scan Support — Design

Companion to [scanexplain.html](scanexplain.html), the non-technical explainer with UI sketches.

Scanners are external, independently deployed services (axe, link checker, LLM staleness reviewer, ...) that examine CMS content and post results. The CMS stores facts and results, shows findings to editors, coordinates scanner instances, and enforces site controls. Anything deeper than a finding's message (screenshots, rule docs, full reports) stays in the scanner, behind a link.

## Principles

- **Scanner owns policy; CMS owns facts.** The CMS compares stored dates to the clock but never computes a schedule, priority, date, or "needs scanning" judgment.
- **Scanners keep no scheduling state.** Everything needed to build a worklist is queryable from the CMS.
- **Findings follow content, not position.** Identity is a content hash; paths only locate content in one version.
- **Only findings alert.** Scan summaries are for trends only. A scanner with nothing specific to point at reports page-level findings (null path); a summary-only scanner feeds trends and worklist facts but never alerts.
- **Severity vocabulary belongs to scanners.** Scanner label plus a normalized level 1–5; the CMS doesn't validate it.
- **Separate tables per target type**, never one table with several mostly-NULL FK columns.

## Entities

### Scanner
A registered service. `name` = its JWT `client_id`.
- `displayName`, `hidden` (retired from the UI, history kept; its findings are never open)
- Target types (`scansPages`/`scansAssets`/`scansData`): declared by the scanner itself via `setScannerTargets` at startup, not by admins. Recording or claiming an undeclared type is rejected.
- Retention: `keepFindingsScans` (default 5, min 1), `keepSummaryMonths` (default 24)
- `optIn` (default false)
- Registered by a `manageScanners` admin or by a release migration (`moreMigrations` hook). Never self-registered on first post.

### Target
A page, asset, or data entry in a primary or sandbox pagetree. Archives are rejected; scans recorded before a pagetree became an archive are kept as history. Scanners handle sandbox specifics themselves (preview fetch, `pagetreeTypes` filters).

### Component
Any object in page/data content with a `templateKey` (the `validateRecurse` test), or the root itself (path null; `''` treated as null). It is the unit findings attach to, the unit hashed, the unit highlighted, and the unit an LLM judges. Assets have no components.

### Scan
One scanner's attempt on one target.
- `scannedAt`: content fetch time. Defaults to the claim time, else now; validated against the server clock.
- `scannedVersion` + `scannedSchemaVersion`: required provenance, no server default. Assets have no schemaversion; data has no `scannedUrl`.
- `status` SUCCESS / ERROR / PARTIAL. Every attempt gets a row, clean and failed included.
- `summary` (≤255, truncated), `detailUrl`, `scannedUrl`
- `issueCount` + severities (label, level, count): the scanner's summary at scan time
- `current`: exactly one per (scanner, target), maintained in the insert transaction
- `findingsPruned`

### Finding
A located problem on a scan. At most 500 per scan (truncated with a warning).
- `path`: component path in the scanned content. Deeper paths are trimmed to the nearest component; unresolvable paths drop the finding with a warning. Always null for assets.
- `contentHash`: SHA-256 of the component's own fields, stable key order, **excluding `areas`**, at `scannedSchemaVersion`. Unpadded base64url, `CHAR(43)` `ascii_bin` like `binaries.shasum` (case-sensitive, so the collation must be binary). For assets, the binary's shasum.
- `category`: scanner-defined, stored as `''` for none because it's part of the identity
- `severity`, `level`, `message`
- `activeAt`: null = now. Recorded exactly as sent.
- `firstSeenAt`: carried forward by the CMS on an identity match with the previous scan
- `allowDismiss` (default true), `verifyDays` (null = VERIFIED not offered)
- `manageUrl`: link into the scanner's UI, shown in place of response buttons

**Identity** = (scanner, target, contentHash, category). Path is not part of it.

### Finding response
An editor's judgment, keyed by finding identity so it outlives scans.
- VERIFIED (with required `until`) or DISMISSED
- `respondedBy` (users.id), `respondedAt`, `lastMatchedAt`
- No "fixed" response: editing the component closes the finding.

### Claim
Ephemeral lease per (scanner, target): `claimedAt`, `expiresAt` = now + `expectedDuration` (sanity-capped). Expired claims are taken over by the next caller; `recordScans` deletes them. Never displayed.

### Site controls
- `sites.scanExempt`: exempt from all scanning
- `sitescanners (site, scanner, enabled)`: `0` exempts from an opt-out scanner, `1` enables an opt-in scanner, no row = the scanner's default. One table so a site can't hold contradictory rows.

### Tables
One set per target type, shown for pages; assets and data follow the same pattern (`assetscans`, `datascan_findings`, ...).
- `pagescans`, `pagescan_severities`, `pagescan_findings`, `pagefinding_responses`, `pagescanclaims`
- `scanners`, `sitescanners`

### `manageScanners`
A new `globalrules` grant. The migration grants it to the `superuser` role by name; `seeddb` is unchanged.

## Derived concepts

- **Scanner enabled on a site**: not `scanExempt` AND (override `enabled = 1` OR (no override AND not `optIn`)). Global data follows the scanner's default.
- **Open finding**: on the current scan, scanner not hidden and enabled on the target's site, `activeAt` null or past, no DISMISSED response, no VERIFIED response with `until` in the future. Only response types the finding currently allows count. Open findings drive every badge, list, highlight, and finding filter.
- **`currentPath(version, schemaversion)`**: the path of the component in that content whose hash matches the finding. Among duplicates, the one nearest the recorded path; null if edited or removed. When a registered migration between the two schemaversions touches a template on the page, migrate the scanned content forward and re-hash before comparing.
- **Default verify length**: (`until` − `respondedAt`) of the last VERIFIED response for this identity, else the finding's `verifyDays`. Exposed as `ScanFinding.verifyDays`.
- **Stale scan**: target `modifiedAt` > `scannedAt`.

## Rules

**Recording**
- Only the current scan's findings are live. Previous findings not reported again close. Continuity (echoing findings on unchanged components, reusing `activeAt`) is the scanner's job.
- Results and findings succeed or fail individually, with per-item ValidatedResponse messages.
- Per-result rejections: archived target, deleted target, undeclared target type, scanner not enabled on the site.
- `detailUrl` and `manageUrl` are sanitized.

**Content changes**
- Moving a component within its target keeps its findings and responses.
- Editing a component changes its hash: the finding closes on the next scan and the response drops. Until then it is listed as "content changed since scan".
- Moving a component to another target drops both.
- Editing a child doesn't affect its parent (`areas` excluded).
- Identical components on one target share an identity and a response.
- Assets: replacing the binary resets findings and responses; metadata edits don't.

**Site controls**
- Enforced by the CMS in the scan filters, `claimScans`, and `recordScans`. Scanners need no changes.
- Existing results are hidden at query time, not deleted or flagged, so re-enabling brings them back as they were. The same applies to a hidden scanner. `scans` omits them; `scanHistory` still shows them.
- `setScannerOptIn` inverts every site's override row (deleted sites included) in one transaction with the scanner row locked, so no site's effective status changes; only the default for new sites does. Release migrations that change `optIn` must call the same function.
- No pagetree-, folder-, or page-level controls. A page template may offer a property (e.g. `skipStalenessReview`) that a scanner honors on its own; compliance scanners shouldn't.

**Retention** (scheduled job via `src/util/scheduler.ts`, per scanner, batched)
- Findings kept for each target's last `keepFindingsScans` scans, then pruned and `findingsPruned` set.
- Scans deleted after `keepSummaryMonths`.
- The current scan is never pruned or deleted.
- Responses deleted when `lastMatchedAt` is more than a year old.

**Provenance**
- `getData(target, scannedVersion, published, scannedSchemaVersion)` reproduces scanned content. If the version has been pruned, fall back to the oldest retained version and say so in the UI. Scanned versions are not tagged.

**Pagetrees**
- Promotion carries scans, findings, and responses to the live site; a newly promoted site isn't "never scanned" if its sandbox was.
- Deleted, unpublished, and orphaned targets drop out through the usual `deleteStates` / `live` filtering.
- UI labels results with their pagetree context.

## Authorization

- **Record, claim, declare targets**: scanner registered, token `client_id` = the `scanner` argument, and `username` = `client_id`. No grant. The `username` check is load-bearing: a person's OAuth token also carries a `client_id` (the app they logged in through), so without it a scanner mistakenly registered under the admin UI's client id would let every admin UI user post scans. It also blocks recording while impersonating the scanner's user. The argument is checked, not derived, so a misconfigured scanner gets a clear error.
- **Read content**: the scanner's own user account with ordinary roles (view, plus preview for sandboxes).
- **View scans, findings, outline**: the target's view permission.
- **Respond**: the target's update permission.
- **Registry and site controls**: `manageScanners`. Site managers can see the Scanning panel but not change it (`SitePermissions.manageScanning`).
- **Cut a scanner off**: disable its user; `send403` already rejects it.

## API surface

**Fields**
- `Page` / `Asset` / `Data`: `scans(scanners)` (current scans only, from scanners that are not hidden and are enabled on the target's site), `scanHistory(scanner, since)`
- `Page` / `Data`: `components(version, published, schemaversion)` → `{ path, templateKey, templateName, contentHash }`, page-level entry first
- `Scan.findings(openOnly)`, `Scan.stale`; `ScanFinding.currentPath`, `.open`, `.allowedResponses`, `.verifyDays`, `.response`
- `Query.scanners`; `Site.scanExempt`; `Site.scanners` → `{ scanner, override, status: ACTIVE | EXEMPT | NOT_ENABLED }` for every non-hidden scanner

**ScanFilter** (an array on `PageFilter` / `AssetFilter` / `DataFilter`; entries AND'ed; follow the `lastIndexedBefore` precedent)
- `scannerNames` (omit = any scanner)
- Worklist facts, OR'ed: `neverScanned`, `scannedBefore`, `modifiedSinceScan`, `publishedSinceScan`
- Finding condition, AND'ed with the facts: `openFindingMinLevel` (the current scan has an open finding at or above this level; `1` = any open finding)
- Excludes targets on sites exempt from every named scanner; finding conditions ignore scanners not enabled on the site
- `AssetFilter` / `DataFilter` also gain `modifiedBefore` / `modifiedAfter`

**Mutations**
- Scanner: `setScannerTargets`, `claimScans(targets, expectedDuration)` → granted `{ target, claimedAt, expiresAt }` plus per-target refusal messages, `recordScans(results)`
- Admin: `createScanner`, `updateScanner`, `setScannerOptIn`, `deleteScanner` (cascades everything), `setSiteScanExempt`, `setSiteScanner(enabled: true | false | null)`
- Editor: `respondToFindings(findingIds, response, until?)`, `clearFindingResponses`. `respondToFindings` refuses a response type the finding doesn't allow; `until` defaults to now + the finding's effective `verifyDays`.

## Scanner flow

1. `setScannerTargets` at startup.
2. Build a worklist with a `ScanFilter` naming only itself (plus `modifiedBefore` to debounce). Sandbox scanners use `modifiedSinceScan`, not `publishedSinceScan`, since there may be no published version.
3. `claimScans`; scan only the granted subset.
4. Per target, in one request: content, component outline, and its own current findings with `currentPath` for that version and schemaversion.
5. Scan, then `recordScans`.

Expected scanner behavior:
- **LLM scanners** label components `c1…cN` and constrain output to those labels with a JSON-schema enum. They echo findings on unchanged components (non-null `currentPath`, same category) with the original `activeAt`, and send only changed or new components to the model.
- **DOM scanners** render `/.preview/{version}/path.html` for the version they fetched, map failing nodes to the nearest ancestor with a component `id`, and fall back to an enclosing component or the page. They report the schemaversion of the page data they used for that mapping, not the render server's build-time schemaversion.
- **Link checker**: `allowDismiss: false`, no `verifyDays`, and a `manageUrl` into its own allow list.
- **Staleness**: opt-in, `verifyDays` from the LLM's estimate, dismissal allowed. After an edit it can read the old finding's `response` to inform the new estimate.
- **axe**: dismissal allowed, no `verifyDays` on needs-review results.

## UI surfaces (sketched in scanexplain.html)

- **Page tree, asset list, data list**: a badge only on targets with open findings (count, colored by the highest level, tooltip with counts per level).
- **Page editor**: a warning icon and tooltip on flagged components' edit bars. A "View Findings" action opens a findings panel over the actions panel, and selecting a finding or a component selects the other.
- **Asset detail page**: a Findings panel.
- **Dashboard**: a badge on each site card, and a "Pages with Findings" panel on each site's dashboard page (ordering and paging still to be decided).
- **Site detail page**: a Scanning panel beside Authorized Templates.
- **Settings → Scanners**: the registry page. Changing opt-in confirms that no site's status changes.
- **Global rule editor**: a `manageScanners` checkbox.

## Deferred

- Subtree counts in the trees (collapsed folders with findings beneath them)
- Trend charts (the data is there in `scanHistory`)
- Findings that span targets
- An editor "rescan now" request (`rescanRequestedAt` would be an easy hook)
- `assetscans.scannedShasum`, if a scanner cares only about binary changes and not metadata edits
- Check JOIN performance on `storage.modified` and the version `tags` table for the scan-relative filters
- **Open:** what the site badge and the "Pages with Findings" panel count. The sketches imply primary-pagetree pages only (no sandboxes, assets, or data).

## Rejected alternatives

- **One scans table with nullable page/asset/data ids, or `targetType` + `targetId`**: hurts index cardinality, or gives up FKs.
- **Latest-only scans**: no trends.
- **A fixed severity enum, or severities as a JSON column**: the enum forces one vocabulary on every scanner; JSON makes rollups awkward.
- **A CMS queue, `needsScan`, or a scanner-set `nextScanAt`**: the CMS would end up owning policy.
- **Path-based or scanner-supplied finding identity**: paths shift on insert, and scanners can't hash reliably.
- **Stable component ids in page data**: the right long-term fix, but far too big for this.
- **Keeping unchanged findings until the scanner explicitly resolves them**: wrong for deterministic scanners, e.g. a template fix that clears an axe finding.
- **Matching findings through a `validateOnly` round trip**: an extra round trip, when `currentPath` on read is enough.
- **Response columns on finding rows**: a response would be lost the first time a scan missed the finding.
- **Summary derived from findings**: it would change without a rescan and muddle the trends.
- **CMS responses scoped to a subject (e.g. a URL)**: the CMS would have to own URL semantics and cross-site authorization.
- **Implicit registration on a scanner's first post**: being authenticated isn't the same as being approved.
- **Deleting results when a site is exempted**: an accidental click couldn't be undone.
- **Reusing `manageTemplates` or `createSites`**: one role couldn't hold one grant without the other.
- **The scanner promoting CMS dismissals into its own allow list**: possible later with no CMS change, but not as a default.
