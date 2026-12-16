import assert from 'node:assert/strict';
import Module from 'node:module';
import { mock, test } from 'node:test';
import { act, createContext, createElement, useContext, useRef, type PropsWithChildren, type ReactNode } from 'react';
import { Window } from 'happy-dom';

import { BottomTabBarSizing, Colors, NavigationBarBlur, NavigationBarColors } from '@/constants/theme';
import type { TabMeta, TabNavigationContextValue } from '@/context/tab-navigation-context';
import type * as NavigationComponents from '@/components/bottom-tab-bar';

const tabs: TabMeta[] = [
  { name: 'index', href: '/', label: 'Knightly', sf: 'sparkles', md: 'auto_awesome' },
  { name: 'dining', href: '/dining', label: 'Dining', sf: 'fork.knife', md: 'restaurant' },
  { name: 'safety', href: '/safety', label: 'Safety', sf: 'shield', sfActive: 'shield.fill', md: 'shield' },
  { name: 'directory', href: '/directory', label: 'Directory', sf: 'person.2', md: 'group' },
];

test('tab switches reuse glyphs and the backdrop while preserving selection, themes and lifecycle', async (t) => {
  // Use React's real client reconciler so render counts include actual memo bailouts.
  const browser = new Window({ url: 'http://localhost' });
  const globals = { window: browser, document: browser.document, navigator: browser.navigator, IS_REACT_ACT_ENVIRONMENT: true };
  const previous = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  const { createRoot } = require('react-dom/client') as {
    createRoot: (container: unknown) => { render: (element: ReactNode) => void; unmount: () => void };
  };
  const container = browser.document.createElement('div');
  browser.document.body.append(container);
  const root = createRoot(container);
  const ThemeContext = createContext<typeof Colors.light | typeof Colors.dark>(Colors.light);
  let glyphRenders = 0;
  let backdropRenders = 0;
  let animatedStyles = 0;
  let routerTriggerCalls = 0;
  let currentState = 'active';
  const listeners = new Set<() => void>();
  const navigations: Array<[number, string | undefined]> = [];
  let visibleTabs = tabs;
  // Views expose any solid fill so the test can read the backdrop's maroon tint.
  const view = ({ children, style }: PropsWithChildren<{ style?: unknown }>) => {
    const fill = Object.assign({}, ...([style].flat() as object[]).filter(Boolean)) as { backgroundColor?: string };
    return createElement('div', { 'data-fill': fill.backgroundColor }, children);
  };
  let blurProps: Record<string, unknown> | undefined;
  // Selected-page title. Its visibility is a UI-thread opacity animation, so the stub only marks it.
  const text = ({ children }: PropsWithChildren) => createElement('span', { 'data-tab-label': '' }, children);
  const stubs = new Map<string, unknown>([
    ['react-native', {
      Platform: { OS: 'android' }, View: view,
      StyleSheet: { create: (styles: unknown) => styles, absoluteFill: {} },
      Pressable: (props: PropsWithChildren<Record<string, unknown>>) => createElement('button', {
        onClick: props.onPress,
        'aria-label': props.accessibilityLabel,
        'aria-selected': (props.accessibilityState as { selected: boolean }).selected,
      }, props.children),
      AppState: {
        get currentState() { return currentState; },
        addEventListener: (_event: string, listener: () => void) => {
          listeners.add(listener);
          return { remove: () => listeners.delete(listener) };
        },
      },
    }],
    ['react-native-reanimated', {
      __esModule: true, default: { View: view, Text: text },
      useSharedValue: (value: number) => {
        const ref = useRef<{ value: number } | null>(null);
        return ref.current ?? (ref.current = { value });
      },
      useAnimatedStyle: (factory: () => unknown) => { animatedStyles++; return factory(); },
      cancelAnimation: () => {},
      withSpring: (value: number) => value,
      interpolate: (value: number, _input: number[], output: number[]) => output[0] + value * (output[1] - output[0]),
    }],
    ['react-native-safe-area-context', { useSafeAreaInsets: () => ({ bottom: 20 }) }],
    ['expo-symbols/androidWeights/bold', { name: 'bold', font: 0 }],
    ['expo-symbols', { SymbolView: (props: Record<string, unknown>) => {
      glyphRenders++;
      return createElement('span', { 'data-color': props.tintColor, 'data-size': props.size });
    } }],
    // The nav bar's blur layer: count its renders to prove tab/theme changes reuse the backdrop.
    ['expo-blur', { BlurTargetView: view, BlurView: (props: PropsWithChildren<Record<string, unknown>>) => {
      backdropRenders++;
      blurProps = props;
      return createElement('div', { 'data-blur': true }, props.children);
    } }],
    ['expo-glass-effect', { GlassView: view, isLiquidGlassAvailable: () => false, isGlassEffectAPIAvailable: () => false }],
    ['@/hooks/use-theme', { useTheme: () => useContext(ThemeContext) }],
    ['@/hooks/use-color-scheme', { useColorScheme: () => useContext(ThemeContext) === Colors.dark ? 'dark' : 'light' }],
  ]);
  const loader = Module as unknown as { _load: (request: string, ...args: unknown[]) => unknown };
  const originalLoad = loader._load;
  const loadMock = mock.method(loader, '_load', (request: string, ...args: unknown[]) =>
    stubs.has(request) ? stubs.get(request) : Reflect.apply(originalLoad, loader, [request, ...args]));
  try {
    const { BottomBar, TabButton } = require('@/components/bottom-tab-bar') as typeof NavigationComponents;
    const { NavigationBlurProvider } = require('@/components/ui/navigation-glass');
    const { TabNavigationContext } = require('@/context/tab-navigation-context');
    const navigateToTab = (index: number, href?: string) => navigations.push([index, href]);
    const setActiveTabIndex = () => {};
    const onRouterPress = () => { routerTriggerCalls++; };
    const render = async (activeTabIndex: number, theme = Colors.light as typeof Colors.light | typeof Colors.dark) => {
      const value: TabNavigationContextValue = { activeTabIndex, tabs: visibleTabs, navigateToTab, setActiveTabIndex };
      await act(() => root.render(createElement(ThemeContext.Provider, { value: theme },
        createElement(TabNavigationContext.Provider, { value },
          createElement(NavigationBlurProvider, null,
            createElement(BottomBar, null, ...visibleTabs.map((meta, index) =>
              createElement(TabButton, { key: meta.name, meta, index, activeTabIndex, onPress: onRouterPress }))))))));
    };

    await render(0);
    assert.equal(glyphRenders, tabs.length * 2);
    assert.equal(listeners.size, tabs.length);
    const initialGlyphs = glyphRenders;
    const initialBackdrop = backdropRenders;
    const initialStyles = animatedStyles;
    await render(1);
    t.diagnostic(`one switch: ${glyphRenders - initialGlyphs} glyph renders, ${backdropRenders - initialBackdrop} backdrop renders, ${animatedStyles - initialStyles} animation-style evaluations`);
    assert.equal(glyphRenders, initialGlyphs, 'unchanged glyph props must not rerender the font views');
    assert.equal(backdropRenders, initialBackdrop, 'selection changes must reuse the backdrop');
    assert.equal(animatedStyles - initialStyles, 9, 'only the previous/new icon + title animations and bar placement need reevaluation');
    assert.equal(container.querySelector('[aria-selected="true"]')?.getAttribute('aria-label'), 'Dining');
    // Every tab carries its page title; the selection spring fades in only the selected one.
    assert.deepEqual([...container.querySelectorAll('[data-tab-label]')].map(node => node.textContent), tabs.map(tab => tab.label));

    for (const index of [2, 3, 0, 1, 2, 0]) await render(index);
    assert.equal(glyphRenders, initialGlyphs);
    assert.equal(backdropRenders, initialBackdrop);
    await act(() => container.querySelector('[aria-label="Safety"]')!.dispatchEvent(new browser.MouseEvent('click', { bubbles: true })));
    assert.deepEqual(navigations, [[2, '/safety']]);
    assert.equal(routerTriggerCalls, 0, 'tab clicks must not dispatch duplicate router actions');

    await render(0, Colors.dark);
    // The bar is header maroon in both themes, so a theme change does not redraw the backdrop.
    // (Glyphs may still redraw: the shared Icon template reads the theme for its default color.)
    assert.equal(backdropRenders, initialBackdrop, 'the maroon backdrop must not depend on the theme');
    // Maroon tint sits inside (on top of) the blur, which never intercepts tab presses.
    assert.equal(container.querySelector('[data-blur] > [data-fill]')?.getAttribute('data-fill'), NavigationBarColors.background);
    assert.equal(blurProps?.pointerEvents, 'none');
    assert.equal(blurProps?.intensity, NavigationBarBlur.intensity, 'retain the complete blur effect');
    assert.equal(blurProps?.tint, NavigationBarBlur.tint, 'use the deep dark frost');
    assert.ok(container.querySelector(`[data-color="${NavigationBarColors.iconSelected}"]`));
    assert.ok(container.querySelector(`[data-color="${NavigationBarColors.icon}"]`));
    assert.ok([...container.querySelectorAll('[data-size]')].every(node => node.getAttribute('data-size') === String(BottomTabBarSizing.iconSize)));
    const darkGlyphs = glyphRenders;
    const darkBackdrop = backdropRenders;
    await render(3, Colors.dark);
    assert.equal(glyphRenders, darkGlyphs, 'dark-mode switches must also reuse glyphs');
    assert.equal(backdropRenders, darkBackdrop, 'dark-mode switches must reuse the backdrop');

    visibleTabs = [...tabs, { name: 'post', href: '/post', label: 'Post', sf: 'plus.circle.fill', md: 'add_circle' }];
    await render(4, Colors.dark);
    assert.equal(container.querySelectorAll('button').length, 5);
    assert.equal(container.querySelector('[aria-selected="true"]')?.getAttribute('aria-label'), 'Post');
    assert.equal(listeners.size, 5, 'leadership adds the fifth tab with its lifecycle listener');
    await act(() => { container.querySelector('[aria-label="Post"]')!.dispatchEvent(new browser.MouseEvent('click', { bubbles: true })); });
    assert.deepEqual(navigations.at(-1), [4, '/post']);
    visibleTabs = tabs;
    await render(0, Colors.dark);
    assert.equal(container.querySelectorAll('button').length, 4);
    assert.equal(listeners.size, 4, 'removing the leader tab must release its listener');

    currentState = 'background';
    await act(() => listeners.forEach(listener => listener()));
    await render(1, Colors.dark);
    currentState = 'active';
    await act(() => listeners.forEach(listener => listener()));
    assert.equal(listeners.size, tabs.length, 'tab changes must not add lifecycle subscriptions');
    assert.equal(container.querySelector('[aria-selected="true"]')?.getAttribute('aria-label'), 'Dining');
  } finally {
    await act(() => root.unmount());
    assert.equal(listeners.size, 0);
    loadMock.mock.restore();
    await browser.happyDOM.close();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
