# Review policy

The reviewer reads a pull request's diff against this policy and `spec.md`. Report
only what you can point to in the diff. A person, not the reviewer, approves the merge.

## Output

One finding per line, nothing else:

```
PASS <1-4> | <file>:<line> | <what is wrong> | <what to do instead>
```

If there is nothing to report in any pass, reply with the single word `NONE`.

## Pass 1: Must not merge

- An API key, token or secret in any file, including tests, fixtures, results and
  docs (`sk-or-`, `Bearer` values, `.env` contents). Treat it as leaked: rotate it.
- A key reachable from browser code: a `NEXT_PUBLIC_` variable holding a key, a
  client component calling `openrouter.ai`, or a key in a response body or log line.
- The chatbot told to state, or allowed to state, anything the profile does not
  support: employers, credentials, contact details, availability, metrics, or expertise.
- A profile claim with no source: a project, contribution, skill or metric without a
  matching `evidence` entry, or a teammate's work listed as Gabriel's contribution.
- A side-effect tool that runs without human confirmation instead of staying pending.
- Recorded evaluation results, approvals, listening notes or recordings that were not
  actually produced (fabricated evidence).

## Pass 2: Must fix before merge

- New behavior in `lib/`, `tools/`, `eval/`, `voice/` or `app/api/` with no test, or a
  test that cannot fail.
- A tool request not validated in code, or a tool error thrown instead of returned to
  the model as a result.
- The model loop not bounded to four model calls, or a model call inside a loop of tests.
- A billed call reachable from the no-key test command (`npm test`, voice unit tests),
  or a billed run that does not skip when `OPENROUTER_API_KEY` is unset.
- An unknown cost shown or summed as zero instead of `null`/unknown.
- Owner-reported metrics presented as verified, or personal and team work merged.
- A request limit removed or loosened: question length, body size, clip duration or
  size, rate limit, origin check, `--max-instances`.
- A new dependency not named in `spec.md` with its purpose.
- Evaluation failures deleted, rerun away, or rewritten instead of recorded.

## Pass 3: Should fix

- Code checks or tests that pass for the wrong reason (for example, a forbidden phrase
  that a correct refusal would also contain).
- Error messages that do not tell the user or the model what to do next.
- Documentation (`README.md`, `CHECKS.md`, `spec.md`) that no longer matches the code.
- Deployment settings that differ from `spec.md` without an update to it.

## Pass 4: Nice to have

- Naming, duplication, comments, and readability in the style of the surrounding code.

## Not findings

Raw evaluation output under `eval/results/` and `tools/evals/` is recorded evidence,
not code; do not ask for it to be changed. Lexical checks are documented as heuristics,
with Gabriel's verdict deciding; that limitation alone is not a finding.
