import assert from 'node:assert/strict';
import Module from 'node:module';
import { mock, test } from 'node:test';
import { act, createElement, type PropsWithChildren, type ReactNode } from 'react';
import { Window } from 'happy-dom';

import { Brand, NavigationBarColors } from '@/constants/theme';
import type * as SolidBackdrop from '@/components/ui/navigation-solid-backdrop';

test('nav bar backdrop: translucent maroon over blur, opaque header maroon under iOS Reduce Transparency', async () => {
  // Render with React's real client reconciler so the Reduce Transparency effect actually runs.
  const browser = new Window({ url: 'http://localhost' });
  const globals = { window: browser, document: browser.document, navigator: browser.navigator, IS_REACT_ACT_ENVIRONMENT: true };
  const previous = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  const { createRoot } = require('react-dom/client') as {
    createRoot: (container: unknown) => { render: (element: ReactNode) => void; unmount: () => void };
  };
  const container = browser.document.createElement('div');
  const root = createRoot(container);

  const platform = { OS: 'ios' };
  let systemSetting = false;
  let notify: ((value: boolean) => void) | undefined;
  const stubs = new Map<string, unknown>([
    ['react-native', {
      Platform: platform,
      StyleSheet: { absoluteFill: {}, create: (styles: unknown) => styles },
      // Each View exposes its solid fill and whether it lets touches through.
      View: ({ children, style, pointerEvents }: PropsWithChildren<{ style?: unknown; pointerEvents?: string }>) => {
        const fill = Object.assign({}, ...([style].flat() as object[]).filter(Boolean)) as { backgroundColor?: string };
        return createElement('div', { 'data-fill': fill.backgroundColor, 'data-pe': pointerEvents }, children);
      },
      AccessibilityInfo: {
        isReduceTransparencyEnabled: async () => systemSetting,
        addEventListener: (_event: string, listener: (value: boolean) => void) => {
          notify = listener;
          return { remove: () => { notify = undefined; } };
        },
      },
    }],
    ['expo-blur', {
      BlurTargetView: ({ children }: PropsWithChildren) => createElement('div', null, children),
      BlurView: ({ children, pointerEvents }: PropsWithChildren<{ pointerEvents?: string }>) =>
        createElement('div', { 'data-blur': true, 'data-pe': pointerEvents }, children),
    }],
    ['expo-glass-effect', { GlassView: () => null, isLiquidGlassAvailable: () => false, isGlassEffectAPIAvailable: () => false }],
    ['@/hooks/use-color-scheme', { useColorScheme: () => 'light' }],
    ['@/hooks/use-theme', { useTheme: () => ({}) }],
  ]);
  const loader = Module as unknown as { _load: (request: string, ...args: unknown[]) => unknown };
  const originalLoad = loader._load;
  const loadMock = mock.method(loader, '_load', (request: string, ...args: unknown[]) =>
    stubs.has(request) ? stubs.get(request) : Reflect.apply(originalLoad, loader, [request, ...args]));

  try {
    const { NavigationSolidBackdrop } = require('@/components/ui/navigation-solid-backdrop') as typeof SolidBackdrop;
    const mount = async () => {
      await act(async () => { root.render(createElement(NavigationSolidBackdrop)); await Promise.resolve(); });
    };

    // Step 1: default iOS — translucent header maroon layered on top of the blur, touch-through.
    await mount();
    const tint = container.querySelector('[data-blur] > [data-fill]');
    assert.equal(tint?.getAttribute('data-fill'), NavigationBarColors.background);
    assert.equal(container.querySelector('[data-blur]')?.getAttribute('data-pe'), 'none');

    // Step 2: turning Reduce Transparency on while the app is open swaps to opaque maroon, no blur.
    await act(async () => { notify?.(true); });
    assert.equal(container.querySelector('[data-blur]'), null, 'Reduce Transparency must remove the blur');
    const solid = container.querySelector('[data-fill]');
    assert.equal(solid?.getAttribute('data-fill'), Brand.maroon, 'must match the opaque header maroon');
    assert.equal(solid?.getAttribute('data-pe'), 'none', 'the opaque fill must not intercept tab presses');

    // Step 3: an already-enabled setting is honored on first mount.
    await act(() => root.unmount());
    assert.equal(notify, undefined, 'unmount must release the accessibility listener');
    systemSetting = true;
    const second = createRoot(container);
    await act(async () => { second.render(createElement(NavigationSolidBackdrop)); await Promise.resolve(); });
    assert.equal(container.querySelector('[data-blur]'), null);
    await act(() => second.unmount());

    // Step 4: Android has no such setting; it always keeps the blur without querying iOS APIs.
    platform.OS = 'android';
    const third = createRoot(container);
    await act(async () => { third.render(createElement(NavigationSolidBackdrop)); await Promise.resolve(); });
    assert.ok(container.querySelector('[data-blur]'));
    assert.equal(notify, undefined, 'Android must not subscribe to the iOS setting');
    await act(() => third.unmount());
  } finally {
    loadMock.mock.restore();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete (globalThis as Record<string, unknown>)[key];
    }
  }
});
