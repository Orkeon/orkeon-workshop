import { ApplicationError } from '../errors.js';
import type { Environment, FileSystem, LlmRecorder, ProcessResult, ProcessRunner } from '../ports/index.js';
import { stubRunVariables } from '../../domain/orkeon-configuration.js';
import { joinPath } from '../../domain/paths.js';
import { STUB_API_KEY, STUB_MODEL } from '../../domain/profile.js';
import { PROBE_CREDENTIALS_FOLDER, isAccountVariable, probeAccounts } from '../../domain/tool-probe-accounts.js';
import { parseToolCatalogue } from '../../domain/tool-catalogue.js';
import { hasTools, parseRecordedTools, toolDumpCrew, type ToolSchema } from '../../domain/tool-schema.js';

const LIST_TIMEOUT_MS = 60_000;
const RUN_TIMEOUT_MS = 180_000;
export interface ToolDump {
  readonly tools: readonly ToolSchema[];
  /** Listed by `orkeon run --list-tools` but absent from the recorded request. */
  readonly missing: readonly string[];
}

/**
 * The schema of every tool `orkeon run` offers, as it sends them to the model (plan § 12, the
 * catalogue of the references): a throw-away crew lists every tool of `orkeon run --list-tools`,
 * runs once against a local recorder, and the `tools[]` of its first request is the answer.
 */
export class DumpTools {
  constructor(
    private readonly processes: ProcessRunner,
    private readonly files: FileSystem,
    private readonly environment: Environment,
    private readonly recorder: LlmRecorder,
  ) {}

  async execute(): Promise<ToolDump> {
    const listed = await this.processes.run('orkeon', ['run', '--list-tools'], { timeoutMs: LIST_TIMEOUT_MS });
    ensureSucceeded(listed, 'orkeon run --list-tools');
    const names = parseToolCatalogue(listed.stdout);
    const crew = toolDumpCrew(names);

    const folder = await this.files.makeTemporaryDirectory('orkeon-tool-dump-');
    try {
      for (const file of crew) {
        const path = joinPath(folder, file.path);
        await this.files.makeDirectory(path.slice(0, path.lastIndexOf('/')));
        await this.files.writeText(path, file.content);
      }
      // A crew naming a mail, drive or chat tool needs a ready account granting its right (Orkeon 1.2.0; chat 1.5.0).
      const credentials = joinPath(folder, PROBE_CREDENTIALS_FOLDER);
      const accounts = probeAccounts(credentials);
      for (const file of accounts.files) {
        const path = joinPath(credentials, file.path);
        await this.files.makeDirectory(path.slice(0, path.lastIndexOf('/')));
        await this.files.writeText(path, file.content);
      }
      const callerVariables = Object.fromEntries(Object.entries(this.environment.variables()).filter(([name]) => !isAccountVariable(name)));
      const recording = await this.recorder.start();
      let run: ProcessResult;
      try {
        run = await this.processes.run('orkeon', ['run', 'crew'], {
          cwd: folder,
          timeoutMs: RUN_TIMEOUT_MS,
          // The model settings of the run come from the recorder alone: none of the caller's `Llm` variables, whatever their case.
          // The mail, drive and chat accounts are the probe's alone, never the caller's.
          env: stubRunVariables({ ...callerVariables, ...accounts.variables }, { ORKEON_Llm__BaseUrl: recording.baseUrl, ORKEON_Llm__Model: STUB_MODEL, ORKEON_Llm__ApiKey: STUB_API_KEY }),
        });
      } finally {
        await recording.stop();
      }
      const request = recording.requests().find(hasTools);
      if (request === undefined) {
        throw new ApplicationError('process-failed', `orkeon run crew sent no request with tools (${describe(run)})`);
      }
      const tools = parseRecordedTools(request);
      const seen = new Set(tools.map((tool) => tool.name));
      return { tools, missing: names.filter((name) => !seen.has(name)) };
    } finally {
      await this.files.remove(folder);
    }
  }
}

function ensureSucceeded(result: ProcessResult, command: string): void {
  if (!result.found) {
    throw new ApplicationError('process-failed', 'orkeon not found on PATH');
  }
  if (result.exitCode !== 0) {
    throw new ApplicationError('process-failed', `${command} failed (${describe(result)})`);
  }
}

function describe(result: ProcessResult): string {
  const detail = result.stderr.trim().split(/\r?\n/).filter((line) => line.trim() !== '').slice(-1)[0];
  const exit = result.exitCode === null ? 'no exit code' : `exit ${String(result.exitCode)}`;
  return detail === undefined ? exit : `${exit}: ${detail}`;
}
