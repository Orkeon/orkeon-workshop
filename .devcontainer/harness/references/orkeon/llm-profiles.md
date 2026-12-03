# LLM providers and profiles

> Reference document of the Orkeon harness (the workshop's `references/orkeon/`). Established on Orkeon 1.2.0 (a9f3878, 2026-11-16); the decision circuit, the LLM judge and the context window checked on 1.4.0 (0389fd2); the conversation cache on 1.5.0 (5efd1e6, V-70).
> Sources: at that tag: `src/core/Orkeon.Infrastructure/LLMs/` (`LlmProviderFactory.cs`, `MeteredLlmProvider.cs`,
> `RateLimitedLlmProvider.cs`, `OllamaLlmProvider.cs`, `Base/HttpLlmProviderBase.cs`, `Profiles/LlmSettings.cs`,
> `Profiles/LlmProfileRegistry.cs`),
> `src/core/Orkeon.Infrastructure/DependencyInjection/LlmProviderRegistrationExtensions.cs`,
> `src/core/Orkeon.Infrastructure/Resilience/ResiliencePolicies.cs`,
> `src/core/Orkeon.Application/Configuration/RateLimitingOptions.cs`, `src/core/Orkeon.Domain/Constants/Agent/AgentDefaults.cs`,
> `src/core/Orkeon.Domain/Constants/Llm/LlmDefaults.cs`, `src/core/Orkeon.Domain/SharedKernel/ValueObjects/LlmConfig.cs`,
> `src/hosting/Orkeon.Hosting/RunnerHost.cs` (`RegisterLlmProvider`, `ElectLlmProfile`, `WarnIfLlmNotConfigured`),
> `src/core/Orkeon.Infrastructure/Configuration/CrewFactory.cs`, `Configuration/Yaml/YamlConfigModels.cs` and `YamlCrewMapper.cs`,
> `src/core/Orkeon.Application/Crew/Execution/ChatOptionsComposer.cs`, `LlmCallGate.cs` and `RequestRates.cs`, `src/core/Orkeon.Infrastructure/Security/LlmRateLimiter.cs`,
> `src/constants/Orkeon.Constants.Llm/`
> (`LlmProviderKeys`, `LlmProviderEndpoints`, `LlmProviderDefaultModels`, `LlmProfileNames`), `src/constants/Orkeon.Constants.Configuration/ConfigurationKeys.cs`,
> `src/scripting/Orkeon.Scripting/Typings/llm.d.ts` and `task.d.ts`, `src/apps/Orkeon.Studio.Core/Profiles/` (`ModelProfile.cs`, `HostLlmProfiles.cs`),
> `src/scripting/Orkeon.Scripting.Cli/Commands/Run/RunEvents.cs`, `src/tools/Orkeon.Tools.Email/Constants/EmailDefaults.cs`,
> `docs/reference/configuration.md` ("The API key", "Named profiles"), `docs/reference/llm-providers-comparison.md`, `docs/guides/local-models.md`,
> `docs/architecture/run-event-bus.md` (`docs/architecture/studio.md` left Orkeon with Studio at rc.7; `src/apps/Orkeon.Studio.Core/` is
> Orkeon/orkeon-studio's); image: `init-orkeon.sh`, `init-firewall.sh`, the
> Dockerfile's `OLLAMA_*` variables; harness: the bench README (`/usr/local/share/orkeon-bench/README.md` in the container,
> `.devcontainer/bench/README.md` in the harness repository), `.claude/harness/FROZEN-LITERALS.md` § 3,
> `.claude/harness/VERIFICATIONS.md` (V-04, V-13, V-14), plan § 6.3–6.5.
> Binary checks (stub on 127.0.0.1) were made on `orkeon-workshop:main-probe` (`orkeon 1.0.0-rc.4.src.20260930.g24ab0d0`),
> 2026-10-02; what changed since is read in the sources — marked "per the sources" — except what
> `VERIFICATIONS.md` marks fb26364 (V-13: settings judged at start; V-14: the agent's `llm:` block, `maxRpm`). At 1.2.0
> (2026-11-17) the key tables of § 3 were read from `orkeon settings Llm`, `Orkeon:Guardian`, `Orkeon:Decision`,
> `Orkeon:Embeddings` and `Orkeon:CostTracking` of the published CLI, the preset models from `LlmProviderDefaultModels.cs`, and the
> refusals of `Llm:Provider`, `Orkeon:Decision:Guard` and `Orkeon:TypeSafe:Guard` run on that CLI.

"LLM" here is the model the **team under test** calls, configured in Orkeon's settings — never the model
of Claude Code. The provider, the endpoint and the key are never written in a crew (`orkeon-reference.md`
§ 7): they come from the settings layers described in `cli.md` § 5. A crew can only name a **profile**
those settings define, and a model (§ 3) — which is enough to send its calls to another provider.

## 1. The providers

Sixteen provider keys (`LlmProviderKeys`; aliases in brackets), unchanged since 1.0.0-rc.4 (`mock`, § 3, is not one of them). The endpoint
is the provider's default `BaseUrl` (`LlmProviderEndpoints`) and therefore the host the firewall must
allow (§ 6). The preset model is each provider's `DefaultModel` (`HttpLlmProviderBase.ResolveModel`): what
a run sends when neither the call, the crew nor the section or profile names a model, what `orkeon llm
probe` defaults to, and what `orkeon init` writes for its presets (`ollama`, `openai`, Docker Model Runner).
Azure, which has none, takes the deployment it is configured with, else `gpt-5.6-sol`. Always set the
model: a preset is a vendor's moving default — rc.7 changed seven of them (Together, Gemini, OpenRouter, Mammouth, MiniMax,
Kimi, Z.AI; the table gives the 1.2.0 values).

| Key | Default endpoint | Preset model | Inferred from (§ 2) |
|---|---|---|---|
| `openai` | `https://api.openai.com/v1` | `gpt-5.6-sol` | host `openai.com`; model `gpt…`; the final default |
| `anthropic` | `https://api.anthropic.com` | `claude-sonnet-5` | host `anthropic.com`, `anthropic` in another host or in the path; model `claude…` |
| `ollama` | `http://localhost:11434` | `llama3.2` | port `11434`, at its native root (a trailing `/v1` or `/api` dropped); model `llama…`, `codellama…`, `mistral`, `mistral:<tag>` |
| `azure-openai` (`azure`) | the deployment's URL | none | URL holding `azure` or `.cognitiveservices.` |
| `mistral` | `https://api.mistral.ai/v1` | `mistral-medium-2604` | `mistral.ai`; model `mistral-…`, `ministral…` |
| `deepseek` | `https://api.deepseek.com` | `deepseek-flash` | `deepseek.com` (its `/anthropic` path is refused); model `deepseek…` |
| `kimi` (`moonshot`) | `https://api.moonshot.ai/v1` | `kimi-k3.1-pro` | `moonshot.ai`, `moonshot.cn`; model `moonshot…` |
| `qwen` | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen3.7-plus` | `dashscope.aliyuncs.com`, `dashscope-intl.aliyuncs.com`, `maas.aliyuncs.com`; model `qwen…` |
| `together` (`togetherai`) | `https://api.together.xyz/v1` | `zai-org/GLM-5.3-Flash` | `together.xyz` |
| `huggingface` (`hf`) | `https://router.huggingface.co/v1` | `meta-llama/Llama-3.1-8B-Instruct` | `huggingface.co`, `hf.co`; key `hf_…` |
| `zai` (`glm`, `zhipu`) | `https://api.z.ai/api/paas/v4` | `glm-5.3-flashx` | `api.z.ai`, `bigmodel.cn`; model `glm…` |
| `gemini` (`google`) | `https://generativelanguage.googleapis.com/v1beta/openai` | `gemini-3.8-flash` | that host; model `gemini…` |
| `grok` (`xai`) | `https://api.x.ai/v1` | `grok-4.6` | `api.x.ai`; model `grok…`; key `xai-…` |
| `minimax` | `https://api.minimax.io/v1` | `MiniMax-M3` | `api.minimax.io`, `api.minimaxi.com`; model `minimax…` |
| `openrouter` | `https://openrouter.ai/api/v1` | `google/gemini-3.8-flash` | `openrouter.ai`; model `openrouter/…` |
| `mammouth` | `https://api.mammouth.ai/v1` | `gemini-3.8-flash` | `mammouth.ai` only |

Docker Model Runner (`/engines/` in the URL, `model-runner.docker.internal`, port `12434`) and any other
address — the `custom` reading, an OpenAI-compatible server at the path written (since 63be532) — are driven
through the `openai` dialect. Capabilities per provider (tool calling, `response_format`, `thinking`, vision, prompt cache) are
in `docs/reference/llm-providers-comparison.md`; an option a provider cannot honour gives a warning, not
an error. Since 1.1.0 (#356) thinking and effort are also judged **per model**, on every provider, against one capability
table (`IModelCapabilityRegistry`; `Llm:ModelCapabilities:<name>:Thinking` — `None`, `EffortOnly`, `Toggle`, `Budget` —
and `:ReasoningEfforts`, an entry `<provider>/<model>` looked up first): an effort a listed model does not take is sent
**lowered** to the highest level below it that provider and model both take, with a warning (`medium` reaches GLM-5.3 as
`low`); thinking asked on a model that does not reason (`gpt-4o`, `gemini-2.0`…) and "off" asked on one that always
reasons are dropped with a warning; a model the table does not know is not restricted.

## 2. How a run picks its provider

`orkeon run` reads **no vendor from a `Provider` key**: since rc.7 `Llm:Provider` (and a profile's) takes `mock`, the
offline provider (§ 3), and since 1.4.0 the key of a provider module the host registers — the shipped hosts register
one, `agent-cli` (experimental, `ORKEXP010`, #458: Claude Code `claude -p` signed in to its own subscription, never on
a key, section `Llm:AgentCli`; `--validate` passes on it, 1.4.0 CLI; a `BaseUrl` beside it is ignored with a warning).
A vendor, in a settings file or as `ORKEON_Llm__Provider` / `Llm__Provider`, stops the start (1.4.0 CLI: `ERROR:
Llm:Provider names a vendor of the catalogue, which Provider never names. Leave Provider out and the provider follows
from BaseUrl, the model's name and the key; Provider takes 'mock' or the key of a provider module.`), and so does a key
no registered module answers; before rc.7 the key itself was refused (Studio's `LlmProviderDetector`: "An appsettings.json has no `Llm:Provider` key — the endpoint
decides" — until 63be532, which removed that class). Since 63be532 one Domain reading,
`LlmEndpointReading.Of`, decides for the run, `doctor`, `orkeon init` and Studio alike, in this order — for
the `Llm` section and for each profile of `Llm:Profiles` alike (§ 3):

1. **`BaseUrl`, when there is one, alone** (the model and the key are not consulted): a vendor host of § 1
   → that vendor; `/engines/`, `model-runner.docker.internal` or port `12434` → Docker Model Runner (OpenAI
   dialect); port `11434` → `ollama`, at its native root; `anthropic` in the host or the path → `anthropic`;
   any other address → `custom`, an OpenAI-compatible server at the path written. Refused at start: an
   address that is no absolute `http(s)` URL, a vendor host under an `/anthropic` path (`cli.md` § 5). A
   `custom` address with no path (`http://host:8000`) is warned once per section (`… with no path: it is read
   as an OpenAI-compatible server answering at its root. Add the path of its routes, often /v1; an Ollama
   server is read on its port 11434.`);
2. without a base URL, **the model name** prefixes of § 1;
3. **the key** prefix (`hf_`, `xai-`);
4. otherwise `openai`.

Consequences to design for:

- A server is **Ollama only on port 11434**, wherever it runs: `http://localhost:11434` and
  `http://localhost:11434/v1` both reach Ollama's native API (`/api/chat`); `http://localhost:8080/v1` is an
  OpenAI-compatible server whatever the model name — `llama3.1` there spoke the Ollama dialect before
  63be532 (checked on a build of 63be532: `LLM resolved: … provider=custom`). An Ollama on another port is
  reached through its `/v1` address, with `"ApiKey": "not-needed"`. That is how the stub is selected:
  `http://127.0.0.1:<port ≠ 11434>/v1` reads `custom` (V-04, § 8).
- Keep `BaseUrl` explicit in every settings file and profile: without it `qwen3:8b` goes to the Qwen cloud,
  `claude-…` to Anthropic, an unknown name to OpenAI.
- No default provider: the **echo** provider (`<undefined-llm>`) replays the prompt instead of
  answering, with the warning ``No `Llm` section configured — falling back to the echo provider``. That is
  an `Llm` section with no non-blank value outside `Profiles` (`LlmSettings.HasDefault`): absent, empty,
  `null`, holding `Profiles` alone, or every value blank. `--validate` passes; a run produces nothing useful.
- `orkeon run crew --validate -v 1` prints `LLM resolved: model=… baseUrl=… provider=… temperature=…
  timeoutSeconds=… streamIdleSeconds=… apiKey=…` — the provider key the reading names since 63be532
  (`custom`, `ollama`…); `(default)`, `(provider default)`, `(not set: the model's own)`, `(default 30)` for
  what is unset, and for the key where it comes from (`from configuration (Llm:ApiKey)`, `from the variable
  named by Llm:ApiKeyEnvVar (process environment)`, `none`), never the key; `orkeon doctor`'s `llm-config`
  names it too (`provider OpenAI-compatible (custom)`); then one
  `LLM profile <id>: apiKey=…` line per profile and `LLM profiles offered to crews besides the default: …`. The provider a run really used is the `provider` field of
  `cost.updated` under `--events` — the provider's name: `OpenAI` for the `openai` provider (the stub
  included, per the sources: `custom` builds the same provider), `deepseek`, `kimi`, `ollama`, `anthropic`…
  (`cli.md` § 3.3). The `provider` of the `--llm-log` records is read from the request's address by the same
  reading since 63be532 (per the sources) — the stub's exchanges read `custom`, an Ollama call on port 11434
  `ollama`; before, `localhost` or `127.0.0.1` read `ollama` and an unknown host gave its name (`cli.md` § 4).

## 3. The `Llm` section, its profiles and its variables

The section is `Llm` at the root of the settings file (`ConfigurationKeys.LlmSection = "Llm"`): the
**default profile**. Each key is also an environment variable `ORKEON_Llm__<Key>` (layer 2 of `cli.md` § 5,
above the file) and, lower than the file, `Llm__<Key>`. A blank value reads as absent, for every key.

| Key | Variable | Default | Notes |
|---|---|---|---|
| `Model` | `ORKEON_Llm__Model` | the provider's preset (§ 1) | the model id the provider serves |
| `BaseUrl` | `ORKEON_Llm__BaseUrl` | the provider's endpoint | decides the provider (§ 2); an address that is not an absolute `http(s)` URL, or a vendor host under `/anthropic`, refuses the start; a `${NAME}` value too (since 63be532) |
| `ApiKey` | `ORKEON_Llm__ApiKey` | none | **only** as a variable; never in a file of the workshop; a `${NAME}` or `%NAME%` value (`sk-${X}` too) refuses the start |
| `ApiKeyEnvVar` | `ORKEON_Llm__ApiKeyEnvVar` | none | the **name** of the variable holding the key, read when no `ApiKey` resolves (below); written `${NAME}` it refuses the start since 63be532 (`… Write the name alone, without ${ and }.`) |
| `Temperature` | `ORKEON_Llm__Temperature` | none sent: the model's own | also an agent's `llm.temperature`, a task's `llmOverride.temperature` (below) |
| `MaxTokens` | `ORKEON_Llm__MaxTokens` | the model's documented maximum (`LlmModelOutputLimits`), 4096 for a model the catalogue does not know | a cap on the **answer**, not the context; Ollama gets `num_predict` only when it is set |
| `ContextWindowTokens` | `ORKEON_Llm__ContextWindowTokens` | the model's documented window (`LlmModelContextWindows`: at 1.4.0 only `kimi-k3`, `kimi-k2.6`, `mistral-medium-2604`, `mistral-medium-3-5`), else `Orkeon:Cli:Session:ContextWindowTokens`, 200 000 | since 1.4.0 (#432): the window the agent loop compacts against (`Orkeon:Compaction`, on by default: `TriggerShare` 0.75 of the window less a reserve — the call's `MaxTokens`, else the model's maximum, else 4096, at most half the window —, `KeepRecentTurns` 6); a profile whose model is not documented and which sets none is warned at start (`… the agent loops compact against 200000 tokens …`, 1.4.0 CLI). The image writes the window of its Ollama server, `OLLAMA_CONTEXT_LENGTH` (8192), in the machine file for the local model (D117) |
| `TimeoutSeconds` | `ORKEON_Llm__TimeoutSeconds` | `30` (`LlmDefaults.DefaultTimeoutSeconds`) | per HTTP call, headers and body, streamed or not (since ce9ec1f, LLM-12); 600 for a model that thinks before it answers |
| `StreamIdleSeconds` | `ORKEON_Llm__StreamIdleSeconds` | unset: nothing bounds the silence | since ce9ec1f (LLM-12): the longest silence between two chunks of a streamed answer; elapsed, the call fails naming the setting (`error_type` `StreamIdleTimeout`), never an empty answer. The image writes **120** in the machine file for the local model (D46); a model that thinks before it writes, or a long prompt on a slow machine, may stay silent longer: raise it, or turn thinking off |
| `CallMode` | `ORKEON_Llm__CallMode` | `Auto` | since 87eb3bb (STUDIO-71): how a call reaches the model — `Auto`, `Buffer` or `Stream`, case ignored; another value refuses the start (`Llm:CallMode is not a call mode: 'x'. Use Auto, Buffer or Stream.`). `Buffer` answers whole; `Stream` and `Auto` stream on the wire when the provider streams natively (`StreamsNatively`: Ollama, Anthropic and every OpenAI-dialect provider at 151a762) and fold the events into one answer — same text, tool calls and usage, one call for the meter and the limiter. Under `Auto` a clear refusal of streaming before any event (404, 405, 415, 501, or a 400/422 naming the stream) falls back to `Buffer` for the rest of the run with one warning (`LlmCallModeScope`); a 401, 403, 429, a timeout or a stream cut after its first event stays a failure. Under `Stream` a refusal fails the call. `CallModeLlmProvider` sits under the meter and the limiter, for every caller (agent loop, manager, planner, judges, RAG); `--events` writes each call as `llm.call.started` / `progress` / `finished` with its mode (`cli.md` § 3.2). `StreamIdleSeconds` bounds the silence of such a stream |
| `MaxRetries` | `ORKEON_Llm__MaxRetries` | `10` | transient failures (5xx, 408, 429, network), exponential backoff; the reset headers honoured — `Retry-After`, since e44df3f `retry-after-ms` (#235), the Anthropic and OpenAI resets, the longest wins (`RateLimitResetHeaders`) |
| `MaxRateLimitWait` | `ORKEON_Llm__MaxRateLimitWait` | `00:05:00` (`ResilienceDefaults.DefaultMaxRateLimitWait`) | since e44df3f: the longest rate-limit window a call waits out; a 429 (or a 529 with a reset header) announcing a longer one fails the call at once (`LlmRateLimitException`); `00:00:00` waits for nothing; a duration (`TimeSpan`) |
| `Thinking:Enabled`, `Thinking:Effort` | `ORKEON_Llm__Thinking__Enabled`, `…__Effort` | provider default | also per agent and per task: `thinking`; `Effort` is `low`, `medium`, `high`, since e44df3f also `xhigh` and `max` (`LlmThinkingConfig`), each provider and, since 1.1.0, each listed model accepting its own (§ 1, `yaml-schema.md`) |
| `Cache:SystemPrompt`, `Cache:Tools`, `Cache:Conversation`, `Cache:Ttl` | `ORKEON_Llm__Cache__SystemPrompt`, `…__Tools`, `…__Conversation`, `…__Ttl` | none: no cache asked | since f80665f (#254): the prompt cache every agent asks for when its own `llm.cache` / `.cache(...)` sets none — `true` marks the system prompt, the tool list; `Conversation` (1.5.0, #490 **[breaking]**) the conversation of a tool loop: left out, it follows `SystemPrompt`/`Tools` once the conversation holds an assistant turn, so a host caching the system prompt now caches the conversation too (`false` keeps the former calls), and it is a switch `Ttl` accepts; `Ttl` is `5m` or `1h`, unset the vendor's default. Applied only to a provider whose cache is explicit (Anthropic); elsewhere dropped without a warning. A `Ttl` with none of the three flags `true` (1.5.0, run: `Llm:Cache:Ttl: cache ttl caches nothing on its own: mark the system prompt, the tools or the conversation as well.`; 1.4.0: `… mark the system prompt or the tools as well.`) or another value (`Llm:Cache:Ttl: cache ttl must be 5m or 1h, not '2h'; …`) refuses the start, naming the key — `Profiles:<id>:Cache:*` alike. An agent's or task's own cache wins, and one that marks nothing (`cache: {}`) turns this default off too |
| `WorkspaceId` | `ORKEON_Llm__WorkspaceId` | none | since 1.4.0 (#468): the Anthropic workspace the key acts in, sent as `anthropic-workspace-id` (an identity-linked key refuses every call without it); not a secret; another provider does not send it and warns |
| `Grammar` | `ORKEON_Llm__Grammar` | `false` | `true` only for a llama.cpp-compatible server (GBNF `grammar` of a `structured_output` deliverable) |
| `Provider`, `Responses` | `ORKEON_Llm__Provider`, `…__Responses` | none | since 1.4.0 also `agent-cli`, a provider module (above); since rc.7: `Provider: mock` answers every call from the JSONL file `Responses` names (a virtual path; one `{match, regex?, content, toolCalls?}` object per line, the first line that matches the prompt wins), offline and deterministic; `orkeon run --llm-mock <file>` turns every profile of a run into it (`cli.md` § 2) |
| `Replay:Mode`, `Replay:Cassette` | `ORKEON_Llm__Replay__Mode`, `…__Cassette` | `off` | since rc.7: `record` writes every call and its answer to the JSONL cassette, `replay` answers every call from it and fails a call it does not hold; what `orkeon run --llm-record` / `--llm-replay` set |
| `ModelCapabilities:<name>:…` | `ORKEON_Llm__ModelCapabilities__<name>__<Key>` | the built-in table | since rc.7, widened at 1.1.0: `Thinking`, `ReasoningEfforts`, `Vision`, `AudioInput`, `AudioOutput` of a model, merged field by field over the built-in entry (§ 1) |
| `Profiles:<id>:…` | `ORKEON_Llm__Profiles__<id>__<Key>` | none | named profiles, each with every key above but `Replay`, `ModelCapabilities` and `AgentCli` (1.4.0 CLI), plus `Fallback` and `FallbackBudgetSeconds` (below) |

These keys, and `AvailableModels`, are the whole section (1.4.0 CLI: the refusal of `Llm:Foo` lists `Profiles, AvailableModels, ModelCapabilities, Replay, BaseUrl, Provider, Responses, ApiKey, ApiKeyEnvVar, WorkspaceId, Model, Temperature, MaxTokens, ContextWindowTokens, TimeoutSeconds, StreamIdleSeconds, CallMode, MaxRetries, MaxRateLimitWait, Thinking, Cache, Grammar, AgentCli`, and that of `Llm:Profiles:a:Foo` `Fallback, FallbackBudgetSeconds` and the same keys without `Profiles, AvailableModels, ModelCapabilities, Replay, AgentCli`; sixteen at f80665f, `LlmSettingsShape`; `CallMode` since 87eb3bb, `MaxRateLimitWait` since e44df3f, `Cache` since f80665f; at 1.2.0 it listed `Profiles, AvailableModels, ModelCapabilities, Replay, BaseUrl, Provider, Responses, ApiKey, ApiKeyEnvVar, Model, Temperature, MaxTokens, TimeoutSeconds, StreamIdleSeconds, CallMode, MaxRetries, MaxRateLimitWait, Thinking, Cache, Grammar`): the host judges it at its start (`cli.md` § 5), the
default as strictly as a profile. Another key — in the file or as a variable of any layer — refuses the
start, and so does a value it cannot read: a `TimeoutSeconds` written `"600s"`, a `Thinking:Enabled` or a
`Grammar` that is not `true` or `false`, a `Temperature` that is no finite number. The refusal of a key ends
on `` `orkeon settings Llm` lists its keys `` (bd3420c): that verb prints the table above from the binary,
offline — each key with its type, its default and its meaning, `Profiles:<name>:…` included (`cli.md` § 1).

**The key** (`LlmSettings.ResolveApiKey`), for the section and for each profile: an `ApiKey` the
configuration resolves — the file, `ORKEON_Llm__ApiKey` (`ORKEON_Llm__Profiles__<id>__ApiKey` for a profile),
`Llm__ApiKey` —, else the variable `ApiKeyEnvVar` names, read in the process environment (on Windows, then in
the user's persistent scope), never copied into the process, else none: every call then answers that an API
key is required. The reference may name **any** variable, a vendor's (`ANTHROPIC_API_KEY`,
`DEEPSEEK_API_KEY`), the harness's, or Claude Code's own; one that cannot be a name (`=`, a space, a line
break) refuses the start, by its path. A reference set nowhere is a `WARNING:` per section at startup and an
`orkeon doctor` row (`cli.md` § 1). `ORKEON_LLM_API_KEY` is the default of `orkeon llm probe -k` and
`orkeon llm models -k` (`docs/reference/llm-providers-comparison.md`, "API keys"); a run reads it only when a
settings file names it in `ApiKeyEnvVar`. A call that reaches `TimeoutSeconds` is retried **once**
(`ResilienceDefaults.LlmTimeoutRetries`), then fails its task with a message naming the setting — never an
empty answer. Throttling lives in the `RateLimiting` section, one limiter for the whole run, every profile
included: `MaxConcurrentRequests` (default 0 = unlimited; one gate across all providers), `QueueLimit` (5),
`GlobalRequestsPerMinute` (60), `ProviderRequestsPerMinute` (30, one limiter per provider name) — every
model call takes one lease at its provider's entrance (`RateLimitedLlmProvider`): agent turns, the manager,
the planner, RAG, the judges, the memory analyses, a script's `ctx.llm`; a lease refused past the queue is
retried five times, then the call fails. `AgentRequestsPerMinute` (20) is no part of that limiter: it bounds
each agent instance's own window together with the agent's `maxRpm`, the stricter winning, and a request
over it waits its turn (`RequestRates`; `design/sizing-and-cost.md` § 1).

**Named profiles** (`Llm:Profiles:<id>`, `LlmSettings.ReadProfiles`). Each is a provider of the section's
shape, inferred like the section (§ 2), built at its first use, metered like the default, with its own key.
They come from every layer — the settings file, `ORKEON_Llm__Profiles__<id>__*`, `Llm__Profiles__<id>__*` —
merged key by key: a variable alone can create a profile. `default` is reserved (it names the section), and since 1.4.0 so is `auto` (#434: `llm.profile: auto` has System One
pick a profile of `Orkeon:Decision:Route:Ladder` per task; `Llm:Profiles:auto` or `Orkeon:Decision:Profiles:auto`
refuses the start, 1.4.0 CLI: `ERROR: Llm:Profiles:auto: 'auto' is a reserved profile name: …`); an
invalid `BaseUrl` or a value that is not a number refuses the start with the key. A **crew names a profile,
never an endpoint or a key**: in YAML `llm: { profile: <id> }` on the crew (merged into each agent), on an
agent, or `llmOverride: { profile: <id> }` on a task; in `.ork.ts` `.llm(llm.profile("<id>", { model,
temperature, maxTokens, responseFormat }))` on an agent and `.withProfile("<id>")` on a task. A name the
host does not offer fails the load, listing the known ones. Who runs where: an agent's turns on its profile,
or its task's for that task; the hierarchical manager on its manager agent's `llm:` (profile and model),
else the default; the RAG subsystem on `Orkeon:Rag:LlmProfile` (unset: the default); the planner on the default; the
Guardian's rules run no model (its optional LLM judge asks the decision model, below), the judges and the memory analyses
on the default — the cognitive memory, when `Orkeon:CognitiveMemory:Enabled`, on `Orkeon:CognitiveMemory:Profile`. `orkeon run --llm-profile <id>` makes one
profile the run's default, **whole**: every key the section sets is unset, the profile's are laid over it,
so its key is its own (`cli.md` § 2). A section holding `Profiles` alone configures no default (echo, § 2).
**Consequence for the workshop**: a settings file whose `Llm` points at Ollama but defines a remote
profile lets any agent, task or manager that names it — or `Orkeon:Rag:LlmProfile`, or `--llm-profile` —
make paid calls, with the key its `ApiKeyEnvVar` finds in the environment (§ 8).

**A profile that fails over** (rc.7, FWK-05). `Llm:Profiles:<name>:Fallback: [b, c]` names the profiles a call moves to,
in order, when this one fails in a way a retry cannot cure — a transport error, a 5xx, a 429 once `MaxRetries` is
spent, a timeout (`default` names the host's own); `FallbackBudgetSeconds` bounds the chain, checked between two
profiles. Each move writes an `llm.fallback` event (`profile`, `from`, `to`, `reason`) under `--events`. The host warns
when a fallback's provider or model has a lower thinking support or fewer efforts than the primary's. **Consequence for
the workshop**: a local profile whose `Fallback` names a remote one makes paid calls when the local model fails — the
remote rule judges every profile (§ 8), so such a file is remote.

**Per agent and per task.** Under `orkeon run` the agent's `llm:` block — the crew-level `llm:` merged
into it, and a script agent's `.llm(…)` alike — is applied (`CrewFactory.CreateAgentsAsync` →
`WithLlmConfig`): `profile`, `model` (unset: the profile's own), `temperature`, `maxTokens`, `topP`,
`thinking`, `responseFormat`, `responseSchema`, `cache`. The task's `llmOverride` is laid over it for that
task, merged once since 13461ea (`LlmConfigResolver.Resolve` over the agent's configuration, then
`ChatOptionsComposer.ApplyLlmConfig` onto the call; the field-by-field second merge of `ApplyTaskLlmOverrides` is
gone): `profile`, `temperature`, `maxTokens`, `topP`, `thinking`, `responseFormat`, `responseSchema`, and since
63be532 `cache` — since f80665f its `ttl` is `5m` or `1h` or the load fails, a block that marks nothing is an explicit off
(`LlmCacheConfig.Off`) that beats the host's `Llm:Cache`, and a script agent sets it with `.cache({ systemPrompt, tools,
ttl })` or `with({ cache })`, also applied to its procedural `ctx.llm` calls. A temperature, a `top_p` or a penalty reaches the vendor's JSON as written (`0.7`, never
`0.699999988079071`, since 13461ea), and a `maxTokens` of 0 or less — agent, crew or task — fails the load. What none of them sets comes from the
profile; a temperature or a `top_p` nothing sets is not sent. `.ork.ts` has no vendor factory any more
(`llm.openai()`…): `llm.default_`, `llm.model(name, overrides?)` and `llm.profile(name, overrides?)` only. An
agent's `guardrails:` reach the prompt too, rendered before its task's (`GuardrailsPromptRenderer`). A stub
run on a build of fb26364 saw the agent's temperature and `maxTokens`, the task's override and both
guardrails in the requests (V-14: at 24ab0d0 the agent block and the agent guardrails were dropped).
`yaml-schema.md` lists the keys.

**Decision profiles** (since e44df3f, #234; `docs/architecture/decision-models.md`). `Orkeon:Decision:Profiles:<name>`
wraps an LLM profile (`Target`; `default` is the `Llm` section) in `DecisionLlmProvider`, with `Stages` of `Kind`
`route` (`Routes`, profile → what it is for; under `MinConfidence` to `Fallback`), `guard` (`Risks`, `WarnThreshold`
0.3, `BlockThreshold` 0.5, `Phase` `request`\|`response`\|`both`) or `verify` (`Criterion`, `MinProbability` 0.5,
`EscalateTo`); `FailClosed` (default `false`, still so at 1.2.0 — `orkeon settings Orkeon:Decision`) blocks when a stage fails, else it goes on with a warning. A crew names
one like any profile (`llm: { profile: cascade }`); the workshop's ready-made presets, and when a team applies one, are in
`decision-profiles.md`. A decision profile names LLM profiles only; a bad `Kind`, a missing
`Target`, `Routes`, `Risks` or `EscalateTo`, or a probability outside [0, 1] fails the host's build. Since c727c06
(#267–#270, V-55): a `verify` judges answers only — a response that calls tools passes unjudged as a step of an agent
loop — unless its `Steps` is `all` (`final` the default; another value refuses the start, `…:Stages:<i>:Steps: 'x' is
not final or all.`); every `guard` and `verify` question carries `instructions` (a server built on Liquid's reference
code answered 500 without them and the stage failed open); a blocked call names its profile, stage, risk and reason. A
YAML or declarative team meets a block as a failed task: `task.completed` `success: false`, an `error` `crew_failed`
`Task <id> (<role>) failed: Blocked by the decision stage 'guard' of profile '<name>': the request matches the risk
'<risk>' at <p>`, exit 2 — the bench reads it as any failed run. A `guard` judges the last user message, which in a crew
is the task's whole prompt: the context in front of the request dilutes its risk (#276). The decision model
behind them, behind the `decision:` tasks (`yaml-schema.md`) and the `system_one_decide` tool is, since 0ea39d9 (#266),
the **active decision provider**, one of three on the same System One wire (`SystemOneDecisionModel`, `POST <BaseUrl>/systemone`):

| Provider | Section | Default `BaseUrl` | Default `Model` | Key variable |
|---|---|---|---|---|
| `typesafe` (hosted) | `Orkeon:TypeSafe` | `https://api.typesafe.ai/v1` | `jev-latest` | `TYPESAFE_API_KEY` |
| `liquid` (Liquid's hosted API; its open d1 weights served locally go through `kev`) | `Orkeon:Liquid` | `https://api.liquid.ai/decisions/v1` | `d1.1` (or `d1-ultra`) | `LIQUID_API_KEY` |
| `kev` (local) | `Orkeon:Kev` | `http://127.0.0.1:8009/v1` | `kev-latest` | `KEV_API_KEY`, optional |

Each section takes `ApiKey`, `ApiKeyEnvVar`, `BaseUrl`, `Model`, `TimeoutSeconds` (30) and `MaxRetries` (3)
(`SystemOneProviderOptions`). `RunnerHost.RegisterDecisionModels` (`orkeon run`, `orkeon-host`, `orkeon-repl`) resolves one
(`DecisionProviderChoice`): `Orkeon:Decision:Provider` (`typesafe`, `liquid` or `kev`, any case) **names** it, another
value refuses the start (`ERROR: Orkeon:Decision:Provider is 'bogus'; valid names are typesafe, liquid, kev.`); unnamed,
it is **deduced** from the hosted two alone — a section present (a key named so, an empty one included: since 0ea39d9 an
empty `Orkeon:TypeSafe` registers the provider, R-64; a section made by an environment variable counts), else a
non-empty `TYPESAFE_API_KEY` or `LIQUID_API_KEY`. Two hosted candidates at the same step refuse the start (`ERROR: Both
TypeSafe and Liquid are configured for the decision model; name one with Orkeon:Decision:Provider.`). **Kev is never
deduced**: its section without the name is ignored with a warning (event 62, `Orkeon:Kev is ignored: the active decision
provider is none. Kev is never deduced: name it with Orkeon:Decision:Provider.`). Named Kev, a `BaseUrl` that is not an
absolute `http`/`https` address refuses the start, and so does a key (`ApiKey` or the variable) towards an `http` address
that is not loopback (`… is neither https nor a loopback address: the API key would travel in clear to another machine.`);
without a key Kev goes out with no `Authorization` header. The start logs the choice (event 61, Information: `Decision
provider liquid: model d1.1, address https://api.liquid.ai/decisions/v1, deduced`). The environment variables follow the
layers of `cli.md` § 5: `ORKEON_Orkeon__Decision__Provider=liquid`, `ORKEON_Orkeon__Liquid__Model=d1-ultra` (or unprefixed
`Orkeon__…`). The guard that asks the decision model, off by default, is since rc.7 (FWK-19) the Guardian's LLM judge,
`Orkeon:Guardian:Llm` (`LlmJudgeGuard`, `GuardianLlmOptions`): `Enabled` (false), `Phases` (`Input` and/or `Output`; empty
judges both), `Risks`, `BlockThreshold` 0.8, `WarnThreshold` 0.5, `FailMode` `Closed` (the default: a text the model could
not judge is refused) or `Open`, `MaxContentChars` 8000 — one question per risk on an agent's input and on a task's
output, a blocked output failing its task (`GuardianBlocked`). Enabled while the decision circuit is off (no provider,
`no-key`, `--no-decision`, `Enabled=false`), `FailMode: Closed` refuses the start, `--validate` included, exit 1
(1.4.0 CLI: `ERROR: Orkeon:Guardian:Llm:Enabled is true with FailMode Closed but the decision circuit is off: …: a
fail-closed judge cannot judge. …`); `Open` starts and leaves the judge out with a warning (`The LLM judge
(Orkeon:Guardian:Llm) is left out of the guardian pipeline: …`), the built-in guards staying. The section it replaces, `Orkeon:Decision:Guard` (0ea39d9 to rc.6, `FailClosed`), and the
older `Orkeon:TypeSafe:Guard` now refuse the start as unknown keys (1.2.0 CLI: `ERROR: Orkeon:Decision:Guard is not a
setting: Orkeon:Decision carries Enabled, Provider, Profiles. …`). **The decision circuit** (`DecisionCircuit`,
1.4.0) is off for one of four causes — `switch` (`--no-decision`), `settings` (`Orkeon:Decision:Enabled=false`),
`no-provider`, `no-key` (a hosted provider, named or deduced from its section, without its key: #451) — and then
no call reaches the decision model (#433; the run's `run.decision` event names the cause): decision tasks answer
from their `fallback`, or through their `without:` relay in an `optional` crew; `system_one_decide` is withheld (absent from `--list-tools`, a crew listing it fails to load,
exit 2); the decision profiles (`Orkeon:Decision:Profiles:<name>`), registered either way, are built without the
model — their calls go to the route's fallback, else the target, unguarded and never escalated, and a `FailClosed`
profile holding a guard blocks every call (1.4.0 CLI; until 1.3.0 an agent naming one failed at its first call); a
crew on `decision.mode: required` is refused before its first task, exit 69 (`ERROR: crew '<name>' requires System
One (decision.mode: required) and the decision circuit is off: <cause>`); `--validate` warns of each. With no
provider, the bench's stub run, L2, still points every decision profile at the stub. A provider that is **configured but down** does
not fall back either: a refused connection (`… could not be reached`), a timeout (`… did not answer within N s at
<address> (<section>:TimeoutSeconds)`), a 429 or a 5xx is retried `MaxRetries` times (`SystemOneDecisionModel`, the LLM
retry policy), then the decision task **fails** with that reason (`DecisionTaskRunner`, 1.2.0; since rc.7 nothing retries the task itself:
the graph's retry cycles are gone and a decision task cannot declare `retry:`). The `fallback` answers only while the circuit is off: no provider, no key, `--no-decision` or
`Orkeon:Decision:Enabled=false`. `Orkeon:Decision:Enabled` (default `true`) is the switch of the circuit, as
`orkeon run --no-decision` is (`cli.md` § 2). They are `Models` settings
(`library.json`). The workshop's key rule holds: the key in the variable, never in a file.

## 4. Studio model profiles

Orkeon Studio (Windows) keeps its model settings in `studio-model-profiles.json`, next to the machine
settings file (`%APPDATA%\Orkeon\`): provider, model, URL, temperature, answer budget, timeout, thinking
switch and effort, and **the name** of the user environment variable holding the key (`KeyEnvName`, the
provider's conventional name — `DEEPSEEK_API_KEY`, `ZAI_API_KEY`; `ORKEON_CUSTOM_LLM_API_KEY` for a new
"OpenAI-compatible" setting). Every setting that names a provider is also written into the machine file as
a host profile, `Llm:Profiles:<id>` (`HostLlmProfiles`; the id is the setting's name by the team folder
rule, « Z.AI » → `z-ai`), with `ApiKeyEnvVar` and never the key — so a crew can write `profile: z-ai`. The
setting elected as default is written into `Llm` whole, its `ApiKeyEnvVar` included, so a terminal
`orkeon run` or a scheduled team follows it with its key. Every launch from Studio lays every setting over
its child as `ORKEON_Llm__Profiles__<id>__*`, keys included; a team whose card names another `profile`
(`team.json`, `studio-team.json` before rc.7) also gets that setting laid over `Llm` as `ORKEON_Llm__*` — every field it models,
value or blank, `ORKEON_Llm__ApiKeyEnvVar` included — never a `Provider`. A setting renamed in Studio
carries its teams (the cards' `profile` is rewritten, STUDIO-52); a card naming a setting absent from the
machine is said absent, and the default runs. A Docker Model Runner setting writes and lays the placeholder
`"ApiKey": "not-needed"`, as `orkeon init` does (STUDIO-54), and Studio refuses to save what a run refuses
— a `${NAME}` `ApiKey` (`sk-${X}` too since 63be532, and a `${…}` or `%…%` in any setting it passes as
written, `STUDIO-SETTING-PLACEHOLDER`; the indirection prefixes such as `env:X` are gone and judged as
values), an address the reading refuses (`STUDIO-LLM-ENDPOINT`), a profile named `default`, a temperature that is no finite number, a fraction where
an integer is read (STUDIO-55). A workshop team launched from Studio also gets its own settings file as
`--settings` (STUDIO-62, `studio-layout.md`): Studio's variables lie over that file. The launchers Studio
writes for a team it adopted carry the setting as `--llm-profile <id>`. Studio pre-fills 600 s for providers whose
default model reasons (Kimi, DeepSeek, Z.AI, MiniMax), and can display what is left on a DeepSeek, Kimi or
OpenRouter account; nothing of that reaches a run. The container cannot see these settings: a named bench
profile (§ 8) is their equivalent in the workshop. Write `profile` in a card only when the user names one
(`studio-layout.md`).

## 5. Local models: Ollama as the image configures it

At first start, when `OLLAMA_DEFAULT_MODEL` names a model (the image names none, D76: `-e OLLAMA_DEFAULT_MODEL=qwen3:8b`
at `docker run`) and `~/.config/Orkeon/appsettings.json` does not exist, `init-orkeon.sh` runs
`orkeon init --provider ollama --model <model> --no-probe`, then adds the timeout and the throttle:

```json
{
  "Llm": { "Model": "qwen3:8b", "BaseUrl": "http://localhost:11434", "TimeoutSeconds": 600 },
  "RateLimiting": { "MaxConcurrentRequests": 1, "QueueLimit": 32 }
}
```

`OLLAMA_DEFAULT_MODEL` names the model (no default: empty, nothing is pulled and no settings file is written); `OLLAMA_MODE=local` runs the server in the
container, `host` forwards `127.0.0.1:11434` to the host's Ollama — Orkeon sees `localhost:11434` either
way — and `off` starts nothing and writes no new settings file. `init-orkeon.sh --status` shows the server, the
models and where the loaded one runs (GPU or CPU); `ollama ps` too. What follows from this configuration:

- **Context: 8192 tokens, decided by the server.** `OLLAMA_CONTEXT_LENGTH=8192` in the image; Orkeon sends
  Ollama only what something sets — `temperature`, `top_p`, `seed`, `stop`, and `num_predict` for a pinned
  cap; nothing set, the Modelfile's value applies — never `num_ctx`. A prompt larger than the
  window is truncated by Ollama without an error. The window holds the system prompt (role, goal,
  backstory, guardrails), the schemas of the agent's tools, the task with its "Previous task results" (capped
  at 8000 characters in all, `AgentPromptComposer`), and the messages of the loop — compacted since Orkeon 1.4.0
  (#432, `Orkeon:Compaction`, on by default) against `Llm:ContextWindowTokens`; the Ollama models are not in
  Orkeon's table, so without that key the window is assumed to be 200 000 tokens (a warning at start) and the
  former cut to the last 40 messages stays beside compaction. The image writes `Llm:ContextWindowTokens` at
  `OLLAMA_CONTEXT_LENGTH` (8192) in the machine file, and adds it at each start to a local file that lacks it (D117);
  a team's own settings file sets it too (or per profile), so compaction works on the real window. Each tool result is
  cut at 4000 characters — **32 000 for `file_read`** (`AgentDefaults`), about the whole window on its own, and 12 000 for the analysis tools since c101cbd.
  Keep tasks short, tools per agent few, reads bounded (`file_read` `max_length`, `csv_reader` `max_rows`).
- **Thinking.** `qwen3` reasons before answering, which multiplies the generated tokens — hence 600 s per
  call. To turn it off: `"Thinking": { "Enabled": false }` in `Llm`, `ORKEON_Llm__Thinking__Enabled=false` for
  one run, or `thinking: { enabled: false }` under an agent's `llm:` or a task's `llmOverride:` (§ 3). Since 1.1.0 (#356) "off" with an effort sends `think: false` on Ollama and warns that the effort is not sent (before, the
  effort went out as `think: "<effort>"` and won over `Enabled: false`): leave `Effort` unset then.
- **Slow calls fail slowly.** A call stuck past 600 s is retried once: up to 20 minutes before the task
  fails. Size `maxIter` and the number of tasks with that in mind (`design/sizing-and-cost.md`).
- **One request at a time.** `parallel` and `consensual` modes bring no speed locally: their calls wait
  in a queue bounded by `QueueLimit` (32). Without the limit, concurrent calls saturate the GPU and slow
  every one of them; with it and the default queue (5), the calls beyond the queue are refused — retried
  five times, then failed. The rule: a
  local model runs with a limit — 1 unless set otherwise. The image writes both at first start;
  `init-orkeon.sh` sets the limit to 1 at each start, whatever `OLLAMA_MODE`, in the machine file when its
  base URL is on the machine or the Docker host and it has none (absent, 0 or below, which Orkeon reads as unlimited), adds
  `QueueLimit: 32` beside a limit of 1 when absent, and keeps a limit of 1 or more set by hand;
  `orkeon-bench doctor` fails when there is no limit; a team settings file (`settings/<slug>/appsettings.json`,
  D33) must carry one too — it replaces the machine file, and `check_crew.py` / `check_team.py` refuse it
  otherwise.
- **Noise.** A local 8B model varies from run to run: repeat scenarios (`pass@k` in `bench.config.json`)
  and write local thresholds apart from remote ones (`testing/local-vs-remote.md`).
- **Tokens are measured**: Ollama's `prompt_eval_count` and `eval_count` feed the meter.

Another local model is a named bench profile on `http://localhost:11434` with that model, once pulled —
or an Orkeon profile `Llm:Profiles:<id>` on that base URL, which a crew names (§ 3).
Pulling through the firewall needs the registry hosts listed in the image documentation
(`docs/reference/configuration.md` of the harness repository).

## 6. Remote providers

- **Firewall.** `init-firewall.sh` — started by the workshop's VS Code configuration, by hand after a
  `docker run` — allows `api.anthropic.com` among a few development hosts. Any other provider needs its host
  in `FIREWALL_EXTRA_DOMAINS` (spaces or commas) on the container, then a rerun of the script. Names are
  resolved to addresses once, at that moment; every port of an allowed address is open.

| Provider | Hosts to add |
|---|---|
| `openai` | `api.openai.com` |
| `anthropic` | none (allowed) |
| `azure-openai` | the deployment host (`<resource>.openai.azure.com`) |
| `mistral`, `deepseek`, `together` | `api.mistral.ai`, `api.deepseek.com`, `api.together.xyz` |
| `kimi`, `minimax` | `api.moonshot.ai` (China `api.moonshot.cn`), `api.minimax.io` (China `api.minimaxi.com`) |
| `qwen` | `dashscope.aliyuncs.com`; an international key is served by `dashscope-intl.aliyuncs.com` only (Orkeon's provider comparison, 2026-10-07): set `Llm:BaseUrl` to `https://dashscope-intl.aliyuncs.com/compatible-mode/v1` and allow that host instead |
| `huggingface`, `zai`, `gemini`, `grok` | `router.huggingface.co`, `api.z.ai`, `generativelanguage.googleapis.com`, `api.x.ai` |
| `openrouter`, `mammouth` | `openrouter.ai`, `api.mammouth.ai` |
| tools, not models | `web_search`: `api.tavily.com`; `brave_search`: `api.search.brave.com`; e-mail, Gmail: `imap.gmail.com` or `pop.gmail.com`, `smtp.gmail.com`, and for OAuth `accounts.google.com`, `oauth2.googleapis.com`; Outlook: `login.microsoftonline.com` for the sign-in — OAuth2, which an Outlook account requires whatever its protocol —, then `graph.microsoft.com` (Graph) or `outlook.office365.com` and `smtp-mail.outlook.com` (IMAP, POP3, SMTP) (`EmailDefaults`) |

A `BaseUrl` naming another host needs that host instead.

- **Keys** live in environment variables only: `ORKEON_Llm__ApiKey` (or the variable `Llm:ApiKeyEnvVar`
  names) for the machine profile, `ORKEON_Llm__Profiles__<id>__ApiKey` or the profile's `ApiKeyEnvVar` for an
  Orkeon profile, the variable named by `keyEnv` for a bench profile. A settings file holds names, never
  values. The `secret-guard` hook refuses a key pattern written in the workshop's folders. How a value reaches
  the container — `workshop --secret <NAME>` for a session, `-e NAME` on `docker run`, `remoteEnv` in VS Code —
  and how it is handed to the user is `process/hand-over.md` § 5 (D47). A vendor variable
  already in the container's environment (`ANTHROPIC_API_KEY`, which Claude Code may use) is a key any
  settings file can name: check what `ApiKeyEnvVar` names before a run.
- **Approval.** A remote run is paid: estimate, cap and the user's explicit yes, recorded in the open
  attempt, before it starts (`HARNESS.md`, rule 1) — the user types `/team-approve remote <usd>`, and
  its hook has `orkeon-bench` write the marker in the open attempt (D19, D36); never Claude, on its own
  initiative or from the shell. `orkeon llm probe` against a remote provider is paid
  too and is not watched by the run gate (`cli.md` § 6).
- **Do not overwrite the machine file for a trial.** `orkeon init --force` replaces it entirely (timeout and
  throttle included). Keep Ollama there and put each remote target in a named bench profile (§ 8), not in an
  `Llm:Profiles` entry the run gate does not judge.

## 7. Tokens and cost

| Where | What |
|---|---|
| `cost.updated` events | the run's cumulative `tokens`, `promptTokens`, `completionTokens`, cache pair, `estimatedTokens`; `model`, `provider`, `operation` of the call; `cost`, `currency`, `costSource` when the vendor billed (`cli.md` § 3.2) |
| `task.completed` | `tokens` and `toolCalls` of the task |
| `run.finished` | the same totals as the last `cost.updated` |
| plain stdout | `Tokens used: N`, or `(not measured)` |
| `AUTO_SUMMARY.md` | per task: total tokens · cache hit/miss (`/output`-prefixed writable root only); since f80665f the pair shows once a count was reported, even 0, a count no call reported written `n/a`, and the total stands alone when neither was |

Under `--events` every generation call is metered — every profile's, manager, planner, retries, RAG and
memory calls, judges included (`MeteredLlmProvider`); embedding calls are not. A call whose provider counted nothing is
**estimated** and shows under `estimatedTokens` (per the sources). The OpenAI dialect, however, requires
`usage.total_tokens` in every answer: without it the call fails with `The given key was not present in the
dictionary.` and the task with it (`OpenAICompatibleProviderBase`; seen with the stub on the rc.4 and main
binaries) — a stub always answers with `usage` (`prompt_tokens`, `completion_tokens`, `total_tokens`).
**Price**: only what the vendor bills in its answer
reaches the wire — OpenRouter's `usage.cost`, relayed with `costSource: "vendor"`; Orkeon never puts an
estimated price there. The `session_cost` tool still reports zeros under `orkeon run` (its cost manager is
fed by the REPL only). The harness therefore computes cost as tokens × the provider's rate written in
`TEAM.md § Acceptance`, and uses the vendor's `cost` when there is one; the estimate before an L4 run multiplies
the tokens measured at L3 (plan § 6.4; `orkeon-bench estimate`).

Since f80665f the cache pair and the reasoning count are null when no call reported them (#254): absent from the
events, never 0 — read an absent pair as *not measured*, not as *no cache hit*. Orkeon's own price table
(`ModelPricingRegistry`, behind `session_cost` and the cost budgets) prices Haiku 5.x (0.10 / 0.50 $/M) and the
Anthropic cache at its own rates — a write at 1.25× the prompt rate, a read at 0.1× (0.20 $/M on Opus 5.5 and Sonnet 5.5,
0.25 on Fable 5.1); a 1-hour write, costed at the 5-minute rate at f80665f (#257), costs 2× the prompt rate since 0ea39d9
(the 1-hour share of a write reported by Anthropic: `CostBudgetManager.EstimateCost`, `ModelPricingRegistry.cs:133-135`).
`TEAM.md § Acceptance` rates should count cached tokens the same way.

Since rc.7 the host's cost budget is enforced: `Orkeon:CostTracking:DefaultCrewBudget` (`MaxTokens`, `MaxCostUsd`,
`AlertThresholdPercent` 80) refuses the next call of a crew once what it recorded reaches a cap (`BudgetExhausted`, never
retried); `Orkeon:CostTracking:Enabled: false` records without refusing. Since 1.2.0 (#383) every paid provider's default
model is priced in that table (DeepSeek, Z.AI, Kimi, Qwen, Gemini, Mistral, Grok, MiniMax; Together and Mammouth by
provider-scoped rows), `ollama` and Docker Model Runner models cost 0 without a warning, Hugging Face stays unpriced, and
a `Orkeon:CostTracking:CustomPricings:<i>` row — `ModelPattern`, the prices per million, an optional `Provider` that
scopes it — always wins over a built-in one. A `MaxCostUsd` cap set while a model cost 0 can now stop a run.

**Embeddings** are their own section, not an LLM profile (`Orkeon:Embeddings`, 1.2.0 CLI): `Provider` `openai` (default),
`ollama`, `mistral`, `azure-openai` or `gemini` (the last three since rc.7), `Model`, `Dimension`, `Endpoint`, `ApiKeyEnvVar`,
and `FingerprintPath` (default `/workspace/.orkeon/embedding-fingerprint.json`): the host records the provider, the model
and the dimensions its vectors came from and refuses to start when they change. Since 1.2.0 (#381) `orkeon rag ingest`,
`rag search` and `eval rag` refuse instead a collection whose manifest records another embedding model (exit 1, naming
`orkeon rag ingest --reindex`).

## 8. The harness side: bench profiles

`tests/<slug>/bench.config.json` names the targets of a team (template `.claude/templates/bench.config.json`,
plan § 6.5). The bench README is the reference for the file, the variables each profile injects and the
remote rule; in short:

| Profile | What the run gets |
|---|---|
| `machine` (`{ "source": "orkeon-settings" }`) | nothing injected: the settings layers as they are (`cli.md` § 5) |
| `stub` (implicit, cannot be declared) | `ORKEON_Llm__BaseUrl=http://127.0.0.1:<port>/v1` (never 11434), `ORKEON_Llm__Model=stub-model`, `ORKEON_Llm__ApiKey=stub`: the `openai` dialect, real tool calls (V-04); the server is `orkeon-bench llm-stub serve --scenario <file>`, which `orkeon-bench run` starts itself at L2 |
| named | `baseUrl`, `model`, `keyEnv` (required, the variable's **name**), `timeoutSeconds` (default 600) → `ORKEON_Llm__BaseUrl`, `__Model`, `__TimeoutSeconds`, `__ApiKey` |

A named profile overrides those four keys of the `Llm` section only: the other keys of the run's settings
file — the team's `settings/<slug>/appsettings.json` when it exists (D33), else the machine file —
(`Thinking`, `Temperature`, `MaxTokens`, `RateLimiting`) still apply to it, and so do its `Llm:Profiles`: a
crew that names one of them still reaches that profile's endpoint under `stub` or a named profile. `orkeon-bench profile <team> <name> [--json]` prints the
variables (names only, secrets redacted) and whether the target is remote (`remote`, `base_url_host`,
`remote_reason`) before anything runs.

**The remote rule** (bench `llm-target.ts` and `orkeon-configuration.ts`, mirrored by the `run-gate`
hook): a base URL decides alone — remote unless its host is local (`localhost`, `127.0.0.0/8`, `::1`,
`0.0.0.0`, `host.docker.internal`, or `HARNESS_LOCAL_LLM_HOSTS`); without one, an `Llm` section means
remote (`no-base-url`: § 2 routes it by the model name, then the key, OpenAI by default); no `Llm`
section at all is the echo provider, local. For `machine` both read the layers of `cli.md` § 5 in
Orkeon's order: `ORKEON_Llm__*` variables, the settings file of the run (the team's
`settings/<slug>/appsettings.json` when it exists, which the launchers pass with `--settings` — D33 — else
`crew/appsettings.json`, an `appsettings/` folder up the tree — `_shared/` no longer since rc.7 —, the user's file), unprefixed
`Llm__*` variables; the working directory's `appsettings[.<environment>].json` and the `DOTNET_Llm__*`
variables, which Orkeon no longer reads for a run, are not read either. Any key under `Llm` counts as a section, where Orkeon needs a non-blank key outside `Profiles`
(§ 2) — `Llm:Cache:*` included: a section holding only a cache default sets up a default provider with no base URL
(checked on a build of f80665f, V-48), remote for the rule. A configuration without base URL is therefore refused without an approval even when its model would
stay on Ollama (`llama…`): always give the base URL. When no LLM is remote, the **active decision provider** (§ 3)
makes the run remote all the same (`decision-model`, Orkeon 1.2.0): the one `Orkeon:Decision:Provider` names,
else the hosted one deduced from its section or its key (`TYPESAFE_API_KEY`, `LIQUID_API_KEY`; Kev never), unless its
`BaseUrl` is on a local host (unset, the provider's default: TypeSafe's and Liquid's are remote, Kev's
`http://127.0.0.1:8009/v1` local); a start Orkeon would refuse (an unknown name, two hosted candidates) is remote too.
`--no-decision` does not lift it — since 1.4.0 it stops every call to the decision model, but the rule reads no
circuit switch, fail-closed —, and the stub drops every decision variable and section.

**Every named profile is judged.** The rule judges the default provider and every `Llm:Profiles:<id>`
entry of any layer (file, `ORKEON_Llm__Profiles__*`, `Llm__Profiles__*`), fail-closed: which profiles a crew
names is not read — an agent's `llm: { profile }`, `--llm-profile <id>` or `Orkeon:Rag:LlmProfile` may name
any of them, and a script may compute the name — so the run is remote as soon as one of them is. A named
bench profile and the stub are injected over the default and over every named profile of the run. For
`orkeon-bench run` on the stub, the bench passes with `--settings` a generated copy of the settings file
the run would have read, its whole `Llm` section replaced by the simulated LLM for the default and every
profile and the rest kept, and removes from the run's environment every variable Orkeon reads an `Llm`
section from, whatever its case, and `ORKEON_OPENAI_API_KEY`: a run on the simulated LLM cannot reach
another model, whatever launches `orkeon` (`bench/README.md`, "The simulated LLM").
**What the rule does not see**: a run started from inside another program (`.claude/harness/README.md`,
the limits of the guards).

## 9. Checks

```bash
orkeon run crew --validate -v 1 2>&1 | grep 'LLM '          # default: model, base URL, temperature, timeout, key source; each profile's key source
orkeon doctor --json                                          # llm-config, llm-profiles, llm-profile-key, runner-settings rows (from the working directory)
init-orkeon.sh --status                                       # Ollama: server, models, GPU or CPU, context
orkeon llm models -p ollama                                   # what the local server serves (free)
orkeon-bench profile <slug> <name> --json                     # variables and remote verdict of a profile
```
