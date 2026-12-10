/** Framework-hook projection into the desktop introduction's pure view. */
import { useEffect, useLayoutEffect, useState } from 'react'
// AI-GENERATED-BEGIN
// 溯源: app/patches/dsh-client-ui-settings-account@0.2.3-alpha.2.patch —— 扩展入口包装所需类型与样式/图标资源
import type { ReactNode } from 'react'
import type { HostObservable, InjectFace, PropsLocale, PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
// AI-GENERATED-END
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type { AccountSnapshot } from './AccountSection.tsx'
import type { DesktopOnboardingProps, DesktopOnboardingState } from './onboarding-contract.ts'
import { OnboardingSurface } from './OnboardingSurface.tsx'
import { DesktopOnboarding } from './DesktopOnboarding.tsx'
// AI-GENERATED-BEGIN
// 溯源: app/patches/dsh-client-ui-settings-account@0.2.3-alpha.2.patch —— 扩展导航复用官方流程的样式与返回图标
import type { AccountKey } from './locales.ts'
import backIcon from './assets/onboarding-back.svg'
import css from './DesktopOnboarding.module.css'
// AI-GENERATED-END

/** Observable sources and actions supplied by the account plugin's apply closure. */
export interface DesktopOnboardingInjected extends Omit<DesktopOnboardingProps, 'state' | 'account' | 't' | 'exiting' | 'locale'> {
  /** Publish whether onboarding covers the workspace. @param visible - includes loading, saving, and exit animation. */
  setVisible: (visible: boolean) => void
  // AI-GENERATED-BEGIN
  // 溯源: app/patches/dsh-client-ui-settings-account@0.2.3-alpha.2.patch —— 扩展槽位的 openLogin 走桌面登录弹窗
  /** Open the shared desktop sign-in dialog for the extension surface. */
  openDesktopLogin: () => void
  // AI-GENERATED-END
  hooks: {
    onboarding: HostObservable<DesktopOnboardingState>
    account: HostObservable<AccountSnapshot>
  }
}

// AI-GENERATED-BEGIN
// 溯源: app/patches/dsh-client-ui-settings-account@0.2.3-alpha.2.patch —— 官方入口更名为 OfficialDesktopOnboardingEntry，
// 由新的 DesktopOnboardingEntry 包装经 onboarding.desktop.before 槽位交给桌面扩展（BYOK）接管
/**
 * Read shared state through framework hooks; sessions do not control activation.
 * @param props - shell overlay bindings and account-owned actions.
 * @returns the unfinished flow, retained briefly after successful completion unless motion is reduced.
 */
function OfficialDesktopOnboardingEntry({ useOnboarding, useAccount, setVisible, ...props }:
  PropsRuntime<'shell.overlay'> & PropsLocale<'settings.account'> & InjectFace<DesktopOnboardingInjected>) {
// AI-GENERATED-END
  const locale = props.t('onboardingArtworkLocale')
  const state = useOnboarding(value => value)
  const account = useAccount(value => value)
  useLayoutEffect(() => {
    if (!state.visible) return
    const bridge = (globalThis as typeof globalThis & {
      dshOnboarding?: { setActive(active: boolean): void }
    }).dshOnboarding
    bridge?.setActive(true)
    return () => { bridge?.setActive(false) }
  }, [state.visible])
  const [lastVisible, setLastVisible] = useState(state.visible ? state : null)
  const done = !state.visible && state.progress.step === 'done'
    && account.view?.status === 'credential-stored'
  const pendingCompletion = done && state.status === 'saving'
  const completed = done && state.status === 'ready'
  const exiting = completed && lastVisible !== null
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches

  useLayoutEffect(() => {
    if (state.visible) setLastVisible(state)
    else if (!completed && !pendingCompletion) setLastVisible(null)
  }, [state, completed, pendingCompletion])
  useEffect(() => {
    if (!exiting) return
    // Matches OnboardingSurface's exit animation; cleanup also covers sign-out.
    const timer = window.setTimeout(() => { setLastVisible(null) }, 180)
    return () => { window.clearTimeout(timer) }
  }, [exiting])

  const displayed = state.visible ? state : exiting || pendingCompletion ? lastVisible : null
  const visible = displayed !== null || state.status === 'loading'
  useLayoutEffect(() => { setVisible(visible) }, [setVisible, visible])
  if (displayed === null) return state.status === 'loading'
    ? <OnboardingSurface><div role="status">{props.t('onboardingLoading')}</div></OnboardingSurface> : null
  return <DesktopOnboarding {...props} locale={locale} state={pendingCompletion ? { ...displayed, status: 'saving' } : displayed}
    account={account} exiting={exiting} />
}

// AI-GENERATED-BEGIN
// 溯源: app/patches/dsh-client-ui-settings-account@0.2.3-alpha.2.patch —— 注入扩展 onboarding 的导航/续页/入口包装组件

/** 扩展槽位 renderNavigation 的选项：busy 与返回/跳过回调（返回可缺省）。 */
interface DesktopOnboardingNavigationOptions {
  busy: boolean
  onBack?: (() => void) | undefined
  onSkip(): void
}

/**
 * 扩展续页底部的导航条：复用官方流程样式，但取消绝对定位让其随内容流式排布。
 * @param props - 忙碌态、翻译函数与返回/跳过回调。
 * @returns 静态定位的 footer 导航。
 */
function DesktopOnboardingNavigation({ busy, t, onBack, onSkip }: DesktopOnboardingNavigationOptions & { t: (key: AccountKey) => string }) {
  return (
    <footer className={css.navigation} style={{ position: 'static', transform: 'none', width: 'auto' }}>
      {onBack
        ? (
          <button type="button" disabled={busy} onClick={onBack}>
            <span className={css.backIcon} style={{ maskImage: `url(${backIcon})` }} aria-hidden="true" />
            {t('onboardingBack')}
          </button>
        )
        : <span />}
      <button type="button" disabled={busy} onClick={onSkip}>{t('onboardingSkip')}</button>
    </footer>
  )
}

/**
 * 扩展内容的续页表面：挂载期间声明 onboarding 覆盖工作区并点亮桌面桥，卸载时复位。
 * @param props.children - 扩展注入的页面内容。
 * @param props.setVisible - 向账户插件发布覆盖态。
 * @returns  body 传送的 onboarding 表面，内容占满舞台。
 */
function DesktopOnboardingContinuationPage({ children, setVisible }: { children: ReactNode; setVisible: (visible: boolean) => void }) {
  useLayoutEffect(() => {
    setVisible(true)
    const bridge = (globalThis as typeof globalThis & {
      dshOnboarding?: { setActive(active: boolean): void }
    }).dshOnboarding
    bridge?.setActive(true)
    return () => { setVisible(false); bridge?.setActive(false) }
  }, [setVisible])
  return (
    <OnboardingSurface>
      <div className="dshDesktopOnboardingContent" data-desktop-onboarding="desktop-extension" style={{ width: '100%', height: '100%' }}>
        {children}
      </div>
    </OnboardingSurface>
  )
}

/** 包装入口的完整 props：shell overlay 运行时 + 语言 + 扩展子槽位渲染 + 账户注入面。 */
export type DesktopOnboardingEntryProps = PropsRuntime<'shell.overlay'> & PropsLocale<'settings.account'>
  & PropsRenderSlots<'onboarding.desktop.before'> & InjectFace<DesktopOnboardingInjected>

/**
 * 桌面 onboarding 入口：先把 onboarding.desktop.before 槽位交给桌面扩展（BYOK 引导），
 * 无扩展接管时回退——存在 dshDesktopSetup 桥则显示加载态，否则走官方流程。
 * @param props - shell overlay 绑定与账户动作。
 * @returns 扩展槽位渲染结果或官方入口回退。
 */
export function DesktopOnboardingEntry(props: DesktopOnboardingEntryProps) {
  const account = props.useAccount(value => value)
  const renderNext = () => <OfficialDesktopOnboardingEntry {...props} />
  const renderSurface = (children: ReactNode) => (
    <DesktopOnboardingContinuationPage setVisible={props.setVisible}>{children}</DesktopOnboardingContinuationPage>
  )
  const renderLoading = () => renderSurface(<div role="status">{props.t('onboardingLoading')}</div>)
  return props.renderSlot('onboarding.desktop.before', {
    accountStatus: account.view?.status ?? (account.failed ? 'error' : 'loading'),
    openLogin: props.openDesktopLogin,
    renderSurface,
    renderNavigation: options => <DesktopOnboardingNavigation {...options} t={props.t} />,
    renderLoading,
    renderNext,
  }, {
    fallback: (globalThis as typeof globalThis & { dshDesktopSetup?: unknown }).dshDesktopSetup ? renderLoading() : renderNext(),
  })
}
// AI-GENERATED-END
