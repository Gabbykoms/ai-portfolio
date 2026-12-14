# Four-question annotation

One section per component of this repository. Plain statements; evidence is in the
linked files and the CHECKS files.

## The profile (`data/profile.json`, `data/profile.schema.json`, `lib/profile.ts`)

### What is this?
A curated JSON record of Gabriel's shipped work: three projects with the four-question
annotation, skills tied to projects, learning goals, and the "not yet" inventory. It is
checked against a JSON Schema (Ajv) and cross-reference rules every time it loads.

### Why this choice?
JSON imports directly into the TypeScript server and validates with a standard schema;
YAML would need a parser and gives nothing extra here. The whole profile is about 6 KB
and fits in the prompt, so there is no vector store or retrieval step to go wrong.

### What breaks?
Validation proves structure and references, not truth. Owner statements (the BantamGo
metrics, the GKE deployment) are attributed but unverified. Résumé and contact URLs
are unset. Every question sends the full profile, so a larger profile costs more per
question.

### What did I learn?
Writing the profile made me re-evaluate projects I had worked on and revise which tools
I could honestly say I had used myself. It reinforced the software development
lifecycle I have been learning: requirements, evidence and review apply to describing
work, not just building it. Even though my work is on GitHub, a repository does not tell
the story of what I did; it is my job to turn that record into a story a hiring manager
can make sense of, without claiming more than the evidence supports.

## Grounding prompt and chat route (`lib/chat.ts`, `app/api/chat/route.ts`, `lib/origin.ts`)

### What is this?
The system prompt that limits answers to the profile and successful tool results, and
the server route that receives a question, checks its type, size (8 KB body, 2,000
characters), origin and rate (20 per minute per process), and calls OpenRouter with
the key held on the server. Typed and voice questions share `answerQuestion`.

### Why this choice?
A browser cannot keep a secret, so the model call happens on the server. One shared
answer function means the refuse-to-fabricate rules cannot drift between typed and
spoken answers.

### What breaks?
The model follows the prompt most of the time, not always. In the adversarial run the
rule "missing evidence means unknown" led `gpt-5.4-mini` to answer "Unknown" where the
profile has a not-yet entry (compilers) or a learning goal (trading systems). The rate
limit counts per process, not per visitor. The JSON response includes the model ID.

### What did I learn?
Models make mistakes, so the server has to enforce the rules rather than trust the
model to follow them. The key lives only on the server: anything sent to a browser can
be read by the visitor, so a key in the page or in a browser request is a key anyone
can copy and spend.

## The `recent_commits` tool and loop (`tools/`)

### What is this?
A tool the model can request to read recent public commits from Gabriel's repositories
and the BantamGo team repository. Arguments are validated before any network call;
errors come back to the model as results. The loop stops at four model calls, four tool
runs per reply, or 30 seconds. A checker rejects commit IDs that no tool returned.

### Why this choice?
The profile is static; the tool adds live evidence the profile cannot have. Public,
unauthenticated requests cannot reach private data. It stays on in production with its
cap, a deliberate departure from the hosting page's "no loop" (see `spec.md`).

### What breaks?
Unauthenticated GitHub requests are rate-limited per IP, and Cloud Run instances share
outbound addresses. The checker catches invented commit IDs, not invented prose about a
real commit, and any 7–40 character hex string counts as a commit ID. In Week 8,
MiniMax M3 spent its whole 350-token allowance reasoning and returned no answer.

### What did I learn?
The model does not run a tool itself: it asks, and my code decides whether to run it,
with what arguments, and what comes back. Without a cap on repeated calls, a model can
keep asking, burning tokens and money without ever giving a meaningful answer. That is
why the loop stops at four model calls and returns a fixed sentence instead.

## Voice (`voice/`, `lib/voice.ts`, `app/api/voice/route.ts`, `app/voice.tsx`)

### What is this?
The browser records a question and converts it to WAV; `/api/voice` checks it (30
seconds, 10 MB, real WAV), Python adapters transcribe it with Whisper, the shared answer
function answers, and MAI-Voice speaks the reply. Each stage's cost is reported separately.

### Why this choice?
The course's OpenRouter SDK path is Python. Running the adapters as a subprocess of the
Next.js server avoids a second public service. Whisper was chosen over Scribe v2: same
accuracy on Gabriel's clips at a fraction of the cost.

### What breaks?
Both transcription models misheard "Koomson" ("Coombson", "Clemson"). Speech cost is
often unknown when the bill is not ready, and one lookup returned 404. A real voice
turn has not been tested on the deployed site. The clips' reference text was written
after the first transcription, which the lab rules do not allow; `voice/CHECKS.md` says so.

### What did I learn?
Transcription is weakest exactly where it matters most for me: both models wrote my
surname as "Coombson" or "Clemson." That is fair in a way: Koomson is not a typical
English name, and people pronounce it correctly because I repeat it for them, while a
model hears it once with no context. So a transcript has to be checked against text a
person wrote, not by the transcriber, and the checker requires my name to survive
rather than relying on overall accuracy. The faster, more expensive model (Scribe) was
no more accurate on my clips. The speech reply carried no bill; its cost had to be
looked up afterwards, and sometimes stayed unknown.

## Adversarial evaluation (`eval/`)

### What is this?
Fifteen questions covering the rubric's categories, each with expected behavior and
lexical checks written before any model saw it; a runner and a billed CLI with a $3
stop. The first run compared `gpt-5.4-mini` and `gpt-5.4`, three runs each.

### Why this choice?
Code checks are free and repeatable; a person judges meaning. Comparing a cheap and a
stronger model on the same questions shows whether the cheap one is good enough.

### What breaks?
Three of the five code-check failures were false positives: a forbidden phrase inside a
denial ("no evidence that Gabriel is a world expert"). Passing the words does not prove
the answer is right. Three runs per question is a small sample.

### What did I learn?
Good eval design may become the yardstick that separates a good AI engineer from a
novice. Anyone can get a model to give a nice answer once; the work is deciding
beforehand what a correct answer looks like, trying to break it on purpose, and then
checking the checker. My own word rules flagged three correct refusals as failures, so
automated checks narrow the search but a person still has to read the answers.

## Deployment (`Dockerfile`, Cloud Run)

### What is this?
One container with the Next.js server and the Python voice adapters, on Google Cloud
Run, with at most two instances. The site's own OpenRouter key lives in Secret Manager;
`PUBLIC_ORIGIN` names the live URL for the origin check.

### Why this choice?
A container runs Node and Python together, so voice and the tool work as they do
locally. Vercel cannot run the Python subprocess; Cloudflare Pages would need a rewrite.
Gabriel had deployed a container to Cloud Run before, for FastFlightsMCP.

### What breaks?
Cloud Run has no per-IP rate limit; instances, app limits and the key's credit limit
bound abuse. The first request after idle is slow. Cloud Run's second URL is refused by
the origin check. The image is 1.24 GB.

### What did I learn?
Behind a proxy, an app does not automatically know its own public address. Cloud Run
terminates HTTPS in front of the container, so the browser's origin was `https://…`
while the server rebuilt its own address as `http://…`; the origin check would have
refused every visitor even though the site loaded. Code that works on localhost can
fail in production for reasons that never appear locally. The fix was a value I
control, `PUBLIC_ORIGIN`, rather than trusting a forwarded header any client can send.

## Where the agent was confidently wrong

1. **The tool on the live site (December 13, 2026).** The agent recommended turning
   `recent_commits` off in production, saying the course required one model call per
   request. Gabriel questioned it ("the professor doesn't want us to use tools?").
   The Week 8 lab says the opposite: wire the loop into the chatbot, capped at four
   steps. The "no loop" line on the hosting page predates Week 8. The tool stayed on,
   and `spec.md` records both sources.
2. **Word error rate (Week 7).** The agent computed the WER of the "Gabriel Kumsin"
   transcript as 1/11 in conversation. Computed in code against the reference, it is
   1/9 (0.111). The correction is recorded in `voice/CHECKS.md`.
3. **Evaluation checks (December 14, 2026).** The agent wrote lexical checks that
   flagged three correct refusals as failures, because the forbidden phrase appeared
   inside a denial ("no evidence that Gabriel is a world expert"). Caught by reading
   the failing answers; the original verdicts are kept in `eval/CHECKS.md` and marked
   as false positives rather than rewritten.
