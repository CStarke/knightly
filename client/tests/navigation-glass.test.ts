import assert from 'node:assert/strict';
import Module from 'node:module';
import { mock, test } from 'node:test';
import { createElement, type PropsWithChildren, type ReactElement } from 'react';

import { Colors, NavigationGlass } from '@/constants/theme';
import type * as NavigationMaterial from '@/components/ui/navigation-glass';

// Use the runtime already supplied by the client without adding declaration-only dependencies.
const { renderToStaticMarkup } = require('react-dom/server') as {
  renderToStaticMarkup: (element: ReactElement) => string;
};

test('navigation glass captures Android content separately and guards native iOS availability', () => {
  const platform = { OS: 'android' };
  let compiledGlass = true;
  let runtimeGlass = true;
  let availabilityChecks = 0;
  let scheme: 'light' | 'dark' = 'dark';
  let targetRef: unknown;
  let blurProps: Record<string, unknown> | undefined;
  let glassProps: Record<string, unknown> | undefined;
  let solidProps: Record<string, unknown> | undefined;

  const stubs = new Map<string, unknown>([
    ['react-native', {
      Platform: platform,
      View: (props: PropsWithChildren<Record<string, unknown>>) => {
        solidProps = props;
        return createElement('span', null, props.children);
      },
      StyleSheet: { absoluteFill: { position: 'absolute', inset: 0 } },
    }],
    ['expo-blur', {
      BlurTargetView: (props: PropsWithChildren<{ ref?: unknown }>) => {
        targetRef = props.ref;
        return createElement('div', { 'data-capture': true }, props.children);
      },
      BlurView: (props: PropsWithChildren<Record<string, unknown>>) => {
        blurProps = props;
        return createElement('div', { 'data-blur': true }, props.children);
      },
    }],
    ['expo-glass-effect', {
      GlassView: (props: Record<string, unknown>) => {
        glassProps = props;
        return createElement('div', { 'data-glass': true });
      },
      isLiquidGlassAvailable: () => { availabilityChecks++; return compiledGlass; },
      isGlassEffectAPIAvailable: () => { availabilityChecks++; return runtimeGlass; },
    }],
    ['@/constants/theme', { NavigationGlass }],
    ['@/hooks/use-color-scheme', { useColorScheme: () => scheme }],
    ['@/hooks/use-theme', { useTheme: () => Colors[scheme] }],
  ]);
  const loader = Module as unknown as { _load: (request: string, ...args: unknown[]) => unknown };
  const originalLoad = loader._load;
  const loadMock = mock.method(loader, '_load', (request: string, ...args: unknown[]) =>
    stubs.has(request) ? stubs.get(request) : Reflect.apply(originalLoad, loader, [request, ...args]));

  try {
    const { NavigationBlurProvider, NavigationBlurTarget, NavigationGlassBackdrop } =
      require('@/components/ui/navigation-glass') as typeof NavigationMaterial;
    const render = () => {
      blurProps = undefined;
      glassProps = undefined;
      solidProps = undefined;
      return renderToStaticMarkup(createElement(NavigationBlurProvider, null,
        createElement(NavigationBlurTarget, null, 'page content'),
        createElement(NavigationGlassBackdrop)));
    };

    const android = render();
    assert.equal(availabilityChecks, 0, 'Android must never call iOS-only capability APIs');
    assert.ok(targetRef, 'the scene must register a stable capture ref');
    assert.equal(blurProps?.blurTarget, targetRef, 'the blur must sample the registered scene');
    assert.equal(blurProps?.blurMethod, 'dimezisBlurViewSdk31Plus', 'older Android keeps the efficient translucent fallback');
    assert.equal(blurProps?.pointerEvents, 'none', 'the backdrop must not intercept tab presses');
    assert.ok(android.indexOf('page content</div>') < android.indexOf('data-blur'), 'the blur must be outside the captured subtree');

    platform.OS = 'ios';
    runtimeGlass = false;
    render();
    assert.ok(blurProps, 'iOS runtimes missing the glass API must use blur');
    assert.equal(glassProps, undefined);

    runtimeGlass = true;
    render();
    assert.equal(blurProps, undefined);
    const nativeGlass = glassProps as Record<string, unknown> | undefined;
    assert.ok(nativeGlass);
    assert.equal(nativeGlass.glassEffectStyle, 'regular');
    assert.equal(nativeGlass.pointerEvents, 'none');

    compiledGlass = false;
    render();
    assert.ok(blurProps, 'older iOS builds must use blur even when the runtime is newer');
    assert.equal(glassProps, undefined);

    platform.OS = 'web';
    const previousChecks = availabilityChecks;
    render();
    assert.ok(blurProps, 'web must receive the CSS backdrop blur implementation');
    assert.equal(availabilityChecks, previousChecks);

    // Light mode must bypass both native glass and blur, even when glass is available.
    scheme = 'light';
    compiledGlass = true;
    runtimeGlass = true;
    for (const os of ['android', 'ios', 'web']) {
      platform.OS = os;
      render();
      assert.equal(blurProps, undefined, `${os} light mode must not render blur`);
      assert.equal(glassProps, undefined, `${os} light mode must not render glass`);
      const solid = solidProps as Record<string, unknown> | undefined;
      assert.ok(solid);
      assert.equal(solid.pointerEvents, 'none');
      assert.ok((solid.style as object[]).some(style =>
        'backgroundColor' in style && style.backgroundColor === Colors.light.backgroundElement));
    }
    assert.equal(availabilityChecks, previousChecks, 'light mode must bypass glass capability checks');
  } finally {
    loadMock.mock.restore();
  }
});
