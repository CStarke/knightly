import assert from 'node:assert/strict';
import Module from 'node:module';
import { mock, test } from 'node:test';
import { act, createElement, type PropsWithChildren, type ReactNode } from 'react';
import { Window } from 'happy-dom';

import { Colors } from '@/constants/theme';
import type { ModalDialogProps, ModalHeaderProps } from '@/components/ui/modal-dialog';
import type { AuthContextType } from '@/context/auth-context';
import type { StudentProfile, UpdateDirectoryPreferenceParams } from '@/services/student-api';

/** A controllable profile request reproduces pending, failed and out-of-order login responses. */
function deferredProfile() {
  let resolve!: (profile: StudentProfile) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<StudentProfile>((accept, fail) => { resolve = accept; reject = fail; });
  return { promise, resolve, reject };
}

test('FERPA prompt appears without waiting for profile loading and respects session lifecycle', async (t) => {
  // Render the real provider and prompt; replace network and native/template boundaries only.
  const browser = new Window({ url: 'http://localhost' });
  const globals = { window: browser, document: browser.document, navigator: browser.navigator, IS_REACT_ACT_ENVIRONMENT: true };
  const previous = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  const { createRoot } = require('react-dom/client') as {
    createRoot: (container: unknown) => { render: (element: ReactNode) => void; unmount: () => void };
  };
  const container = browser.document.createElement('div');
  const root = createRoot(container);
  const requests: ReturnType<typeof deferredProfile>[] = [];
  const saves: UpdateDirectoryPreferenceParams[] = [];
  let dialogProps: ModalDialogProps | undefined;
  let headerHasClose = false;
  const view = ({ children }: PropsWithChildren) => createElement('div', null, children);
  const uiStubs = new Map<string, unknown>([
    ['react-native', {
      View: view,
      Pressable: ({ children, onPress }: PropsWithChildren<{ onPress?: () => void }>) => createElement('button', { onClick: onPress }, children),
      StyleSheet: { create: (styles: unknown) => styles },
    }],
    ['@/hooks/use-theme', { useTheme: () => Colors.light }],
    ['@/components/themed-text', { ThemedText: view }],
    ['@/components/ui/icon', { Icon: () => null }],
    ['@/components/ui/button', {
      Button: ({ label, onPress }: { label: string; onPress: () => void }) => createElement('button', { onClick: onPress }, label),
    }],
    ['@/components/ui/modal-dialog', {
      ModalDialog: (props: ModalDialogProps) => {
        dialogProps = props;
        return props.visible ? view(props) : null;
      },
      ModalHeader: (props: ModalHeaderProps) => {
        headerHasClose = !!props.onClose;
        return createElement('h1', null, props.title);
      },
    }],
  ]);
  const loader = Module as unknown as { _load: (request: string, ...args: unknown[]) => unknown };
  const originalLoad = loader._load;
  const loadMock = mock.method(loader, '_load', (request: string, ...args: unknown[]) => {
    if (uiStubs.has(request)) return uiStubs.get(request);
    if (request === '@/services/student-api') return {
      fetchStudentProfile: () => {
        const pending = deferredProfile();
        requests.push(pending);
        return pending.promise;
      },
      updateDirectoryPreferenceApi: async (params: UpdateDirectoryPreferenceParams) => {
        saves.push(params);
        return { success: true };
      },
    };
    return Reflect.apply(originalLoad, loader, [request, ...args]);
  });
  try {
    const { AuthProvider, useAuth } = require('@/context/auth-context') as typeof import('@/context/auth-context');
    const { DirectoryOnboardingModal } = require('@/components/directory-onboarding-modal') as typeof import('@/components/directory-onboarding-modal');
    let auth!: AuthContextType;
    const Observer = () => {
      auth = useAuth();
      return auth.isAuthenticated && auth.showDirectoryPrompt ? createElement(DirectoryOnboardingModal, {
        visible: true,
        onComplete: prefs => { void auth.updateDirectoryPreferences(prefs.directoryOptIn, prefs.directoryVisibleFields); },
      }) : null;
    };
    let mount = 0;
    const reset = async () => {
      requests.length = 0;
      saves.length = 0;
      await act(() => root.render(createElement(AuthProvider, { key: ++mount }, createElement(Observer))));
    };
    const signIn = async (username = 'student.one') => {
      await act(() => { assert.equal(auth.signIn(username, 'password'), true); });
      return requests.at(-1)!;
    };
    // Only the fields consumed by AuthProvider matter to these profile transitions.
    const profile = (directoryPrompted: boolean, id = 'database-student-id') => ({
      id, studentId: '2400001', firstName: 'Student', lastName: 'One',
      directoryPrompted, directoryOptIn: false, directoryVisibleFields: { email: true, phone: false },
    } as StudentProfile);

    await t.test('pending and failed profile requests cannot suppress the prompt', async () => {
      await reset();
      await act(() => { assert.equal(auth.signIn('', ''), false); });
      assert.equal(auth.showDirectoryPrompt, false, 'Invalid sign-in never opens onboarding');
      const pending = await signIn();
      assert.equal(auth.isAppMounted, true);
      assert.equal(auth.showDirectoryPrompt, true, 'The prompt must render before the profile resolves');
      assert.equal(auth.user?.directoryOptIn, false, 'Displaying a prompt never opts the student in');
      await act(async () => { pending.reject(new Error('offline')); await Promise.resolve(); });
      assert.equal(auth.showDirectoryPrompt, true, 'Profile rejection leaves the choice available');
    });

    await t.test('profile responses cannot close an unfinished prompt, including previously confirmed preferences', async () => {
      await reset();
      const pending = await signIn();
      await act(async () => { pending.resolve(profile(false)); });
      assert.equal(auth.showDirectoryPrompt, true);
      await act(() => auth.signOut());
      const returning = await signIn();
      await act(async () => { returning.resolve(profile(true)); });
      assert.equal(auth.showDirectoryPrompt, true, 'Server history cannot complete the visible prompt');
      assert.equal(auth.user?.directoryPrompted, true);
      assert.ok(container.textContent.includes('Save Preferences'), 'The dialog remains mounted');
    });

    await t.test('saving before a profile arrives uses its database ID and preserves the new choice', async () => {
      await reset();
      const pending = await signIn();
      let saving!: Promise<boolean>;
      await act(() => { saving = auth.updateDirectoryPreferences(true, { email: false, phone: true }); });
      assert.equal(auth.showDirectoryPrompt, false);
      assert.equal(saves.length, 0, 'Wait for the database identity instead of saving a provisional ID');
      await act(async () => { pending.resolve(profile(false)); assert.equal(await saving, true); });
      assert.equal(auth.showDirectoryPrompt, false, 'An older profile cannot reopen a completed prompt');
      assert.equal(auth.user?.directoryOptIn, true);
      assert.equal(auth.user?.directoryPrompted, true);
      assert.deepEqual(auth.user?.directoryVisibleFields, { email: false, phone: true });
      assert.deepEqual(saves, [{ studentId: 'database-student-id', directoryOptIn: true, directoryVisibleFields: { email: false, phone: true } }]);
    });

    await t.test('dismiss requests cannot close the prompt; Save Preferences completes it', async () => {
      await reset();
      const pending = await signIn();
      assert.equal(headerHasClose, false, 'The prompt must not offer a close button');
      assert.equal(dialogProps?.dismissOnBackdropPress, false, 'Backdrop taps must not dismiss onboarding');
      await act(() => { (dialogProps?.onRequestClose ?? dialogProps?.onClose)?.(); });
      assert.equal(auth.showDirectoryPrompt, true, 'Android Back cannot complete onboarding');
      await act(async () => { pending.resolve({ ...profile(true), directoryOptIn: true }); });
      assert.equal(auth.showDirectoryPrompt, true, 'A completed server profile cannot dismiss the current choice');
      assert.equal(saves.length, 0);
      const save = Array.from(container.querySelectorAll('button')).find(button => button.textContent === 'Save Preferences');
      assert.ok(save);
      await act(async () => { save.click(); });
      assert.equal(auth.showDirectoryPrompt, false);
      assert.equal(container.textContent, '', 'Saving removes the dialog');
      assert.equal(auth.user?.directoryOptIn, false, 'The default private choice is preserved on completion');
      assert.equal(saves.length, 1);
    });

    await t.test('signed-out and previous-account responses cannot reopen or overwrite the active session', async () => {
      await reset();
      const first = await signIn('first.student');
      await act(() => auth.signOut());
      await act(async () => { first.resolve(profile(false, 'first-id')); });
      assert.equal(auth.showDirectoryPrompt, false);
      const signedOutUser = auth.user;
      assert.equal(signedOutUser, null);
      const second = await signIn('second.student');
      let saving!: Promise<boolean>;
      await act(() => { saving = auth.updateDirectoryPreferences(false, { email: false, phone: false }); });
      await act(() => auth.signOut());
      const third = await signIn('third.student');
      await act(async () => { second.resolve(profile(false, 'second-id')); assert.equal(await saving, false); });
      assert.equal(auth.user?.username, 'third.student');
      assert.equal(saves.length, 0, 'A signed-out account cannot submit a delayed save');
      await act(async () => { third.resolve(profile(true, 'third-id')); });
      assert.equal(auth.user?.id, 'third-id');
      assert.equal(auth.showDirectoryPrompt, true);
    });
  } finally {
    await act(() => root.unmount());
    loadMock.mock.restore();
    await browser.happyDOM.close();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
