/**
 * The windows-acl confinement runner: the argv-prefix wrapper the sandbox
 * seam spawns in place of the caller's command. It creates the
 * WRITE_RESTRICTED token with the workspace write-SID allowlist, spawns the
 * wrapped argv under it with the CALLER'S stdio inherited (bytes flow
 * straight through), mirrors the child's exit code, and revokes its temp
 * grant on exit (workspace ACEs stay standing as the reuse cache).
 *
 * Stable argv contract (the seam builds it; a native-exe replacement would
 * keep the same contract):
 *   [node, runner.js, '--workspace', <dir>, '--temp', <dir>,
 *    '--mode', <read-only|workspace-write>,
 *    ['--write-sid', <S-1-4-…>,
 *     '--temp-write-sid', <S-1-4-…>], '--', <argv...>]
 *
 * Modes:
 *  - workspace-write: the workspace and temp directories carry distinct
 *    capability-SID Write grants; other ACL-addressable writes are denied
 *    except for the documented Everyone and hard-link boundaries.
 *  - read-only: no capability-SID grants; the restricting list carries no
 *    capability SID, so a standing grant ACE from an earlier
 *    workspace-write period stays inert. BOTH modes drop Authenticated Users
 *    (CIM unavailable — documented in README) and INTERACTIVE/LOCAL (the
 *    Public tree writes are denied); the two lists share the keep-alive group
 *    (logon SID, EVERYONE) and differ only by the capabilities.
 *
 * `--write-sid` + `--temp-write-sid`: the seam's grant contract — the
 * CALLER has already materialized distinct workspace and private-temp ACEs
 * and owns their revocation, so the runner neither grants nor revokes
 * (`manageDacls: false`). Both values are checked against their owning paths.
 * Without the pair (standalone/agentless use), workspace-write treats
 * `--temp` as a ROOT, creates a random private child directory, derives its
 * own temp SID, and removes that directory after the child exits. In both
 * flows the runner rewrites TMP/TEMP in its OWN environment to the private
 * directory before spawning; the child inherits that block (`lpEnvironment`
 * NULL; an explicit block through koffi trips ERROR_INVALID_PARAMETER in
 * CreateProcessAsUserW, verified empirically). Read-only leaves the ambient
 * temp entries untouched (writes there are denied anyway).
 *
 * Failure contract: every runner-side failure (bad args, missing
 * directories, token/grant/spawn errors) prints `windows-acl-run: <detail>`
 * to stderr and exits 127 — the seam's RUNNER_FAILURE_RULES matches that
 * signature. The child is NEVER spawned unrestricted.
 * @module @deepseek-ai/dsh-sandbox-windows-acl/runner
 */

import { SUBPROCESS_CONTROL_ENV, SUBPROCESS_CONTROL_FD } from '@deepseek-ai/dsh-subprocess/control'
//AI-GENERATED-BEGIN
// 溯源: app/patches/dsh-sandbox-windows-acl@0.2.3-alpha.2.patch（#991/#1538/#1268）—— 无控制台宿主为受限子进程提供可继承控制台所需的 spawn/createRequire 导入
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
//AI-GENERATED-END
import { closeSync, existsSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { win32 } from './ffi.ts'
import { AclSandbox, assertTempRootOutsideWorkspace } from './index.ts'
import { tempWriteSid, workspaceWriteSid } from './workspace-sid.ts'

const RUNNER_SIGNATURE = 'windows-acl-run'
const RUNNER_FAILURE_EXIT = 127

class RunnerFailure extends Error {}

/** Print the runner-failure signature line and unwind. */
function fail(detail: string): never {
  process.stderr.write(`${RUNNER_SIGNATURE}: ${detail}\n`)
  throw new RunnerFailure(detail)
}

interface ParsedArgs {
  workspace: string
  temp: string
  mode: 'read-only' | 'workspace-write'
  writeSid: string | undefined
  tempWriteSid: string | undefined
  command: string
  args: string[]
}

function parseArgs(raw: string[]): ParsedArgs {
  let workspace: string | undefined
  let temp: string | undefined
  let mode: string | undefined
  let writeSid: string | undefined
  let parsedTempWriteSid: string | undefined
  let index = 0
  for (; index < raw.length; index++) {
    const token = raw[index]
    if (token === '--') {
      index++
      break
    }
    index++
    const value = raw[index]
    if (value === undefined) fail(`missing value after ${token}`)
    switch (token) {
      case '--workspace': workspace = value; break
      case '--temp': temp = value; break
      case '--mode': mode = value; break
      case '--write-sid': writeSid = value; break
      case '--temp-write-sid': parsedTempWriteSid = value; break
      default: fail(`unknown argument: ${token}`)
    }
  }
  if (workspace === undefined) fail('missing --workspace')
  if (temp === undefined) fail('missing --temp')
  if (mode !== 'read-only' && mode !== 'workspace-write') fail(`unknown mode: ${String(mode)}`)
  const argv = raw.slice(index)
  const command = argv[0]
  if (command === undefined) fail('missing command after --')
  return { workspace, temp, mode, writeSid, tempWriteSid: parsedTempWriteSid, command, args: argv.slice(1) }
}

function requireDirectory(label: string, path: string): void {
  if (!existsSync(path) || !statSync(path).isDirectory()) {
    fail(`${label} is not an existing directory: ${path}`)
  }
}

//AI-GENERATED-BEGIN
// 溯源: app/patches/dsh-sandbox-windows-acl@0.2.3-alpha.2.patch（#991/#1538/#1268）—— Electron 宿主无控制台时为受限子进程提供可继承的无窗口控制台
/** koffi 模块类型（动态 require，与 ffi.ts 的类型取法一致）。 */
type Koffi = typeof import('koffi')['default']
/** kernel32/user32 动态库句柄类型。 */
type KoffiLibrary = ReturnType<Koffi['load']>

/**
 * 中文摘要：宿主没有控制台时，为受限子进程准备一个可继承且无窗口的控制台。
 * DSH Desktop: an Electron host owns no console, and a restricted child that
 * must create its own dies with 0xC0000142 on some systems (#991, #1538).
 * Give it one to inherit, without a window that Windows Terminal could show
 * (#1268), as Stable's trampoline does: AllocConsoleWithOptions on Windows 11
 * 24H2+, else the console of a hidden cmd.exe, else a hidden AllocConsole.
 */
async function ensureConsoleHost(): Promise<void> {
  if (process.platform !== 'win32') return
  const koffi = createRequire(import.meta.url)('koffi') as Koffi
  const kernel32 = koffi.load('kernel32.dll')
  if ((kernel32.func('uint32 __stdcall GetConsoleCP()') as () => number)() !== 0) return
  if (allocWindowlessConsole(koffi, kernel32)) return
  if (await attachDonorConsole(kernel32.func('int __stdcall AttachConsole(uint32)') as (pid: number) => number)) return
  if ((kernel32.func('int __stdcall AllocConsole()') as () => number)() === 0) {
    fail(`AllocConsole failed (Win32 ${(kernel32.func('uint32 __stdcall GetLastError()') as () => number)()})`)
  }
  const consoleWindow = (kernel32.func('void * __stdcall GetConsoleWindow()') as () => unknown)()
  if (consoleWindow !== null) {
    (koffi.load('user32.dll').func('int __stdcall ShowWindow(void *, int)') as (hwnd: unknown, show: number) => number)(consoleWindow, 0)
  }
}

/**
 * 中文摘要：优先用 Windows 11 24H2+ 的 AllocConsoleWithOptions 创建无窗口控制台；API 不存在时返回 false。
 * @param koffi - koffi 模块。
 * @param kernel32 - kernel32 库句柄。
 * @returns whether a windowless console was allocated.
 */
function allocWindowlessConsole(koffi: Koffi, kernel32: KoffiLibrary): boolean {
  let allocate: ((options: { mode: number; useShowWindow: number; showWindow: number }, result: number[]) => number) | undefined
  try {
    const options = koffi.pointer(koffi.struct({
      mode: 'int',
      useShowWindow: 'int',
      showWindow: 'uint16',
    }))
    allocate = kernel32.func('AllocConsoleWithOptions', 'int32', [options, koffi.out(koffi.pointer('int'))]) as typeof allocate
  } catch {
    return false
  }
  const result = [0]
  // try/catch 跨块不定型：绑定失败已在 catch 返回，此处显式守卫
  if (allocate === undefined) return false
  // mode 2 = 无窗口控制台；useShowWindow/showWindow 0 = 不显示窗口（照补丁数值）。
  return allocate({ mode: 2, useShowWindow: 0, showWindow: 0 }, result) >= 0 && result[0] !== 0
}

/**
 * 中文摘要：退而求其次——启动隐藏 cmd.exe 作为控制台供体，AttachConsole 到它的控制台后保留供体存活。
 * @param attachConsole - AttachConsole 绑定。
 * @returns whether this process attached to the donor's console.
 */
function attachDonorConsole(attachConsole: (pid: number) => number): Promise<boolean> {
  return new Promise((resolve) => {
    const donor = spawn(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'cmd.exe'), [
      '/d',
      '/q',
      '/k',
      'echo ready',
    ], {
      stdio: [
        'pipe',
        'pipe',
        'ignore',
      ],
      windowsHide: true,
    })
    let output = ''
    let settled = false
    const finish = (attached: boolean): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      donor.stdout.destroy()
      donor.stdin.end()
      if (!attached) donor.kill()
      resolve(attached)
    }
    const timer = setTimeout(() => finish(false), 1e4)
    donor.on('error', () => finish(false))
    donor.stdin.on('error', () => { /* 供体提前退出时 stdin EPIPE 属预期，忽略 */ })
    donor.once('exit', () => finish(false))
    donor.stdout.setEncoding('utf8')
    donor.stdout.on('data', (chunk: string) => {
      output += chunk
      if (output.includes('ready') && donor.pid !== undefined) finish(attachConsole(donor.pid) !== 0)
    })
  })
}
//AI-GENERATED-END

async function main(): Promise<number> {
  const parsed = parseArgs(process.argv.slice(2))
  // Both directories are validated in both modes: a provider bug that passes
  // a bogus root must fail loudly at the runner boundary, never mid-child.
  requireDirectory('--workspace', parsed.workspace)
  requireDirectory('--temp', parsed.temp)

  const seamManaged = parsed.writeSid !== undefined || parsed.tempWriteSid !== undefined
  if (parsed.mode === 'read-only' && seamManaged) {
    fail('read-only does not accept --write-sid or --temp-write-sid')
  }
  if (parsed.mode === 'workspace-write' && (parsed.writeSid === undefined) !== (parsed.tempWriteSid === undefined)) {
    fail('workspace-write requires --write-sid and --temp-write-sid together')
  }
  if (parsed.mode === 'workspace-write') {
    assertTempRootOutsideWorkspace(parsed.workspace, parsed.temp)
  }

  //AI-GENERATED-BEGIN
  // 溯源: app/patches/dsh-sandbox-windows-acl@0.2.3-alpha.2.patch（#991/#1538/#1268）—— 在创建受限令牌前确保宿主持有可继承控制台
  await ensureConsoleHost()
  //AI-GENERATED-END

  const api = await win32()
  // Ignore this process's own CTRL+C: the confined child (same console) keeps
  // handling its own; the runner must survive to revoke grants and mirror the
  // child's exit code.
  if (api.setConsoleCtrlHandler(null, 1) === 0) {
    fail(`SetConsoleCtrlHandler failed (Win32 ${api.getLastError()})`)
  }

  let ownedTempDir: string | undefined
  let sandbox: AclSandbox | undefined
  let initialized = false
  try {
    let privateTempDir: string | null = null
    let writeSid: string | undefined
    let privateTempSid: string | undefined
    if (parsed.mode === 'workspace-write') {
      writeSid = workspaceWriteSid(parsed.workspace)
      if (seamManaged) {
        if (parsed.writeSid !== writeSid) fail('--write-sid does not match --workspace')
        privateTempDir = parsed.temp
        privateTempSid = tempWriteSid(privateTempDir)
        if (parsed.tempWriteSid !== privateTempSid) fail('--temp-write-sid does not match --temp')
      } else {
        ownedTempDir = mkdtempSync(join(parsed.temp, 'dsh-'))
        privateTempDir = ownedTempDir
        privateTempSid = tempWriteSid(privateTempDir)
      }
    }
    sandbox = new AclSandbox({
      writableDirs: parsed.mode === 'workspace-write' ? [parsed.workspace] : [],
      tempDir: privateTempDir,
      mode: parsed.mode,
      ...writeSid === undefined ? {} : { writeSid },
      ...privateTempSid === undefined ? {} : { tempWriteSid: privateTempSid },
      manageDacls: !seamManaged,
    })
    await sandbox.init()
    initialized = true

    if (privateTempDir !== null) {
      if (api.setEnvironmentVariableW('TMP', privateTempDir) === 0) {
        fail(`SetEnvironmentVariableW TMP failed (Win32 ${api.getLastError()})`)
      }
      if (api.setEnvironmentVariableW('TEMP', privateTempDir) === 0) {
        fail(`SetEnvironmentVariableW TEMP failed (Win32 ${api.getLastError()})`)
      }
    }

    const child = sandbox.spawn({
      command: parsed.command,
      args: parsed.args,
      stdio: 'inherit',
      ...process.env[SUBPROCESS_CONTROL_ENV] === 'pipe' ? { controlFileDescriptor: SUBPROCESS_CONTROL_FD } : {},
    })
    if (process.env[SUBPROCESS_CONTROL_ENV] === 'pipe') closeSync(SUBPROCESS_CONTROL_FD)
    const result = await child.wait()
    return result.exitCode
  } finally {
    // Cleanup failures must not mask the child's exit code: report and keep going.
    if (initialized) {
      try {
        sandbox?.dispose()
      } catch (error) {
        process.stderr.write(`${RUNNER_SIGNATURE}: cleanup: ${error instanceof Error ? error.message : String(error)}\n`)
      }
    }
    if (ownedTempDir !== undefined) {
      try {
        rmSync(ownedTempDir, { recursive: true, force: true })
      } catch (error) {
        process.stderr.write(`${RUNNER_SIGNATURE}: cleanup: ${error instanceof Error ? error.message : String(error)}\n`)
      }
    }
  }
}

main().then(
  (exitCode) => {
    // Exit-code mirroring is full-width on Windows, verified empirically on
    // this machine (Windows 11 build 26200, Node 24): a child that exits
    // with the NTSTATUS 0xC0000005 (STATUS_ACCESS_VIOLATION) is read back
    // by GetExitCodeProcess as the uint32 3221225477, and after
    // process.exitCode = 3221225477 the parent observes exactly
    // 3221225477 (spawnSync status). PowerShell's $LASTEXITCODE and cmd
    // print the signed view (-1073741819), but no truncation or masking
    // happens anywhere in the chain — the mirror contract holds for the
    // full 32-bit range, so no re-mapping is needed.
    process.exitCode = exitCode
  },
  (error: unknown) => {
    if (!(error instanceof RunnerFailure)) {
      process.stderr.write(`${RUNNER_SIGNATURE}: ${error instanceof Error ? error.message : String(error)}\n`)
    }
    process.exitCode = RUNNER_FAILURE_EXIT
  },
)
