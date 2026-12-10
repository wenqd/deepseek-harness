import { afterEach, expect, it, vi } from 'vitest'
import { readOnboardingApiKeyPresence } from '../src/client/onboarding-credentials.ts'

afterEach(() => { vi.unstubAllGlobals() })

// AI-GENERATED-BEGIN
// 溯源: app/patches/dsh-client-ui-settings-account@0.2.3-alpha.2.patch —— 探测函数改收 ctx；
// 既有桥路径断言语义不变，另覆盖 dshDesktopSetup（BYOK）回退的 Remote 凭据目录扫描
const NO_CTX = {} as never

it.each([false, true])('uses native login API-key presence (%s)', async (present) => {
  const hasApiKey = vi.fn(async () => present)
  vi.stubGlobal('dshOnboarding', { hasApiKey })
  expect(await readOnboardingApiKeyPresence(NO_CTX)).toBe(present)
  expect(hasApiKey).toHaveBeenCalledOnce()
})

it('preserves a native login read failure instead of reporting absent credentials', async () => {
  vi.stubGlobal('dshOnboarding', { hasApiKey: async () => { throw new Error('metadata unavailable') } })
  await expect(readOnboardingApiKeyPresence(NO_CTX)).rejects.toThrow('metadata unavailable')
})

it('rejects a missing native login bridge', async () => {
  vi.stubGlobal('dshOnboarding', undefined)
  await expect(readOnboardingApiKeyPresence(NO_CTX)).rejects.toThrow('desktop login bridge unavailable')
})

/** BYOK 回退夹具：官方引用未配置，自定义 provider 引用已配置。 */
function setupCtx(configured: ReadonlySet<string>) {
  return {
    remote: {
      settings: {
        describe: async () => ({
          ok: true,
          value: {
            namespaces: [
              { ns: 'llm-deepseek', value: { apiKeyEnv: 'DEEPSEEK_API_KEY' } },
              { ns: 'llm-custom', value: { providers: { custom: { apiKeyEnv: 'CUSTOM_KEY' } } } },
            ],
          },
        }),
      },
      llm: {
        listConfigurableProviders: async () => ({
          ok: true,
          value: [{ settingsNs: 'llm-custom', settingsPath: ['providers', 'custom'] }],
        }),
      },
      credentials: {
        describe: async (refs: readonly string[]) => ({
          ok: true,
          value: Object.fromEntries(refs.map(ref => [ref, { configured: configured.has(ref) }])),
        }),
      },
    },
  } as never
}

it('scans the credential directory through Remote when only the BYOK setup bridge exists', async () => {
  vi.stubGlobal('dshOnboarding', undefined)
  vi.stubGlobal('dshDesktopSetup', {})
  expect(await readOnboardingApiKeyPresence(setupCtx(new Set(['CUSTOM_KEY'])))).toBe(true)
  expect(await readOnboardingApiKeyPresence(setupCtx(new Set()))).toBe(false)
})

it('rejects when neither the native bridge nor the BYOK setup bridge exists', async () => {
  vi.stubGlobal('dshOnboarding', { setActive: () => {} })
  vi.stubGlobal('dshDesktopSetup', undefined)
  await expect(readOnboardingApiKeyPresence(setupCtx(new Set()))).rejects.toThrow('desktop login bridge unavailable')
})
// AI-GENERATED-END