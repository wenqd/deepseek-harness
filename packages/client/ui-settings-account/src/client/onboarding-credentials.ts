/** Desktop login owns model-credential discovery for both welcome and onboarding. */
// AI-GENERATED-BEGIN
// 溯源: app/patches/dsh-client-ui-settings-account@0.2.3-alpha.2.patch —— API key 探测改走 dshDesktopSetup（BYOK）：
// 原生桥可用时仍读桥；否则经 Remote 扫描官方与可配置 provider 的凭据引用，判断是否已配置任一 API key
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type { CredentialInfo } from '@deepseek-ai/dsh-api-remotes/client'

/**
 * Read the same safe credential fact used by native login.
 * @param ctx - 客户端插件上下文，提供 settings/llm/credentials Remote 读取。
 * @returns configured API-key presence; rejects when neither the desktop bridge nor the credential directory is available.
 */
export async function readOnboardingApiKeyPresence(ctx: Context): Promise<boolean> {
  const bridge = (globalThis as typeof globalThis & {
    dshOnboarding?: { hasApiKey(): Promise<boolean> }
    dshDesktopSetup?: unknown
  }).dshOnboarding
  if (typeof bridge?.hasApiKey === 'function') return bridge.hasApiKey()
  if (!(globalThis as typeof globalThis & { dshDesktopSetup?: unknown }).dshDesktopSetup) {
    throw new Error('desktop login bridge unavailable')
  }
  // 防御式记录判定：Remote 应答形状不符时按错误处理，而非静默当作未配置。
  const record = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === 'object' && !Array.isArray(value)
  const [settings, providers] = await Promise.all([ctx.remote.settings.describe(), ctx.remote.llm.listConfigurableProviders()])
  if (!settings.ok || !record(settings.value) || !Array.isArray(settings.value.namespaces)
    || !providers.ok || !Array.isArray(providers.value)) throw new Error('desktop onboarding: credential directory unavailable')
  const namespaces = settings.value.namespaces
  const official = namespaces.find(item => record(item) && item.ns === 'llm-deepseek')
  if (official !== undefined && (!record(official.value) || typeof official.value.apiKeyEnv !== 'string')) {
    throw new Error('desktop onboarding: invalid official credential reference')
  }
  const refs: string[] = official === undefined ? [] : [(official.value as { apiKeyEnv: string }).apiKeyEnv]
  for (const provider of providers.value) {
    if (!record(provider) || typeof provider.settingsNs !== 'string' || !Array.isArray(provider.settingsPath)) {
      throw new Error('desktop onboarding: invalid provider address')
    }
    let value: unknown = namespaces.find(item => record(item) && item.ns === provider.settingsNs)?.value
    for (const key of provider.settingsPath) {
      if (typeof key !== 'string') throw new Error('desktop onboarding: invalid provider path')
      value = record(value) ? value[key] : undefined
    }
    if (record(value) && typeof value.apiKeyEnv === 'string') refs.push(value.apiKeyEnv)
  }
  const unique = [...new Set(refs)]
  const states: Record<string, CredentialInfo> = {}
  // credentials.describe 每次请求至多 64 个引用。
  for (let offset = 0; offset < unique.length; offset += 64) {
    const result = await ctx.remote.credentials.describe(unique.slice(offset, offset + 64))
    if (!result.ok || !record(result.value)) throw new Error('desktop onboarding: credential metadata unavailable')
    Object.assign(states, result.value)
  }
  for (const ref of unique) {
    if (!record(states[ref]) || typeof states[ref].configured !== 'boolean') {
      throw new Error('desktop onboarding: missing credential metadata')
    }
  }
  // 上方循环已保证每个引用都有元数据；可选链仅为满足 noUncheckedIndexedAccess。
  return unique.some(ref => states[ref]?.configured === true)
}
// AI-GENERATED-END