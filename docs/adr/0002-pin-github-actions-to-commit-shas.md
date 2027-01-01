# 2. Pin GitHub Actions to commit SHAs

- Status: Accepted
- Date: 2027-01-01

## Context

The workflows used actions by tag, such as `actions/checkout@v7`. The owner of an action, or someone who takes over their account, can move a tag to other code at any time. That code then runs in our workflows. `deploy-studio.yml` passes `SANITY_AUTH_TOKEN` to its whole job, so a changed action could steal it. This happened to others in March 2025, when the tags of `tj-actions/changed-files` were moved to code that printed secrets in the build logs.

`ci.yml` also didn't set its token permissions, so they depended on a repository setting.

kelderro.nl made the same decision in [its ADR 0001](https://github.com/Kelderro/kelderro.nl/blob/main/docs/adr/0001-pin-github-actions-to-commit-shas.md).

## Decision

Every `uses:` in `.github/workflows/` has the full commit SHA, with the exact version as a comment:

```yaml
uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
```

Dependabot updates the SHA and the comment together. It now checks weekly instead of monthly, with minor and patch updates in one pull request.

Every workflow is read-only by default. A job that needs more permissions declares them itself.

## Consequences

**Good**

- Moving a tag no longer changes the code that our workflows run.
- Every change to an action arrives as a pull request.

**Bad**

- The workflows are harder to read, and the version comment can be wrong if someone edits the SHA by hand.
- Fixes in an action only arrive when the Dependabot pull request is merged.
- Only the actions themselves are pinned. What they download while running is not, and neither is `npx wait-on` in the E2E job. That job has no deploy token.

## Alternatives considered

- **Major version tags (`@v7`):** the old setup. Easy to read, but no protection.
- **Exact version tags (`@v7.0.1`):** these can be moved too.
