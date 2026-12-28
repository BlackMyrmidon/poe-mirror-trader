#!/usr/bin/env node
// Require pull requests and green CI before anything lands on the main branch.
// Requires the GitHub CLI (`gh auth login`) with admin access. GitHub only
// allows branch protection on private repositories with GitHub Pro; on a public
// repository it works out of the box.
import { execFileSync } from 'node:child_process';

const repo = process.argv[2] || 'BlackMyrmidon/poe-mirror-trader';
const branch = process.argv[3] || 'master';
const requiredChecks = ['Typecheck, format, unit tests, build, mocked E2E', 'Electron shell E2E'];

const protection = {
  required_status_checks: {
    strict: true,
    contexts: requiredChecks,
  },
  enforce_admins: true,
  required_pull_request_reviews: {
    required_approving_review_count: 0,
    dismiss_stale_reviews: true,
    require_code_owner_reviews: false,
    require_last_push_approval: false,
  },
  restrictions: null,
  required_linear_history: false,
  allow_force_pushes: false,
  allow_deletions: false,
  required_conversation_resolution: true,
};

try {
  execFileSync('gh', ['api', '--method', 'PUT', `repos/${repo}/branches/${branch}/protection`, '--input', '-'], {
    input: JSON.stringify(protection),
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  console.log(`Branch protection enabled on ${repo}@${branch}.`);
  console.log(`Required checks: ${requiredChecks.join('; ')}`);
  console.log('Direct pushes to the branch are now blocked for everyone, including administrators.');
} catch {
  console.error('Could not enable branch protection.');
  console.error('On a private repository, GitHub requires GitHub Pro (or the repository must be public).');
  console.error(
    `Check that ${repo} is public, that you have admin rights, and that the job names match .github/workflows/ci.yml.`,
  );
  process.exit(1);
}
