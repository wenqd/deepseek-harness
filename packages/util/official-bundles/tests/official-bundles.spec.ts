/** Shipped profile templates, and the offline catalog that does not depend on installed provider packages or registry requests. */

import { describe, expect, it } from 'vitest'
import { OFFICIAL_ON_DEMAND_CATALOG, ON_DEMAND_BUNDLES, PROFILE_TEMPLATES } from '../src/index.ts'
//AI-GENERATED-BEGIN
// 溯源: app/patches/dsh-official-bundles@0.2.3-alpha.2.patch —— 桌面产品额外目录成员
import { DESKTOP_ON_DEMAND_CATALOG_EXTRA } from '../src/bundles.ts'
//AI-GENERATED-END

describe('Official on-demand catalog', () => {
  //AI-GENERATED-BEGIN
  // 溯源: dsh-official-bundles@0.2.3-alpha.2.patch —— 行为变更：目录在两个原生 subagent
  // 之外附加桌面随附的 7 个官方连接器（offer 而不默认列出）；ON_DEMAND_BUNDLES 本体不变。
  it('offers the two native subagent integrations plus the desktop connector catalog with offline localized metadata', () => {
    expect(ON_DEMAND_BUNDLES).toEqual(['@deepseek-ai/dsh-subagent-claude-code', '@deepseek-ai/dsh-subagent-codex'])
    expect(OFFICIAL_ON_DEMAND_CATALOG.map(entry => entry.packageName)).toEqual([...ON_DEMAND_BUNDLES, ...DESKTOP_ON_DEMAND_CATALOG_EXTRA])
    //AI-GENERATED-END
    for (const entry of OFFICIAL_ON_DEMAND_CATALOG) {
      expect(entry.meta.icon).toMatch(/^data:image\/svg\+xml;base64,/)
      for (const text of [entry.meta.title, entry.meta.description]) {
        if (typeof text === 'string') throw new Error('Official metadata requires both shipped languages')
        expect(text.en).toMatch(/\S/)
        expect(text.zh).toMatch(/\S/)
      }
      expect(entry).not.toHaveProperty('version')
    }
  })
})

describe('Shipped profile templates', () => {
  it('stack each mode bundle on base except the standalone minimal SDK', () => {
    expect(PROFILE_TEMPLATES).toEqual({
      acp: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-acp-app'] },
      web: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'] },
      headless: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-headless'] },
      sdk: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-sdk-app'] },
      'sdk-minimal': { bundles: ['@deepseek-ai/dsh-sdk-minimal'] },
    })
  })
})
