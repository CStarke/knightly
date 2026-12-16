/**
 * ============================================================================
 * PHANTOM TABS ARCHITECTURE & REGISTRY
 * ============================================================================
 *
 * WHAT IS A "PHANTOM TAB"?
 * A Phantom Tab is an inline, full-height subpage that occupies an adjacent
 * horizontal slot within the primary swipeable tab pager (app-tabs.tsx) rather
 * than being pushed onto a traditional navigation stack or opened inside a Modal.
 *
 * WHY NOT USE A TRADITIONAL REACT NAVIGATION STACK PUSH (router.push)?
 * 1. Motion Continuity: In Knightly, the entire app exists over a unified,
 *    continuous parallax starfield canvas. Pushing a screen onto a stack breaks
 *    the coordinate system and replaces the starfield canvas with a blank screen transition.
 * 2. Instant 60 FPS Physical Gestures: Phantom Tabs sit in the same Reanimated
 *    horizontal pager track. Swiping back to the parent tab uses native worklet-driven
 *    finger tracking with zero latency, spring physics, and rubber-banding.
 * 3. Navigation History Integrity: Stack pushes alter browser history on web and
 *    create complex back-stack hierarchies on mobile. Phantom tabs cleanly live within
 *    the parent tab's domain without desynchronizing Expo Router's tab bar.
 *
 * WHY NOT USE REACT NATIVE <Modal>?
 * On iOS and Android, React Native's `<Modal>` spins up a separate native window
 * (`UIModalPresentationController` / `android.app.Dialog`). When dismissed, the OS
 * restores window focus to the underlying root view. In React Navigation, this unrouted
 * native focus restoration event triggers a fallback focus to the initial route (Index 0,
 * Knightly Home), desynchronizing the bottom tab bar and visual tab highlight from the active URL.
 * In-pager phantom tabs completely avoid native window creation.
 *
 * WHY TRAILING SLOT BLANKING (getBlankAfterSlot)?
 * The horizontal pager track renders all tabs side-by-side. If a user is on a Phantom
 * Tab (e.g. Slot 1 Campus Clubs) and drags left, elastic resistance pulls the track left,
 * which would reveal the tab at Slot 2 (Safety) or Slot 3 (Directory). To preserve the
 * mental model that the user is inside a dedicated subpage, all trailing slots to the right
 * are blanked out with empty, accessibility-hidden page frames.
 */

export type PhantomTabId =
  | 'complete-club-profile'
  | 'campus-clubs'
  | 'club-detail'
  | 'dining-activity'
  | 'campus-map'
  | 'post-detail'
  | 'club-post-detail';

export type PhantomTabMeta = {
  id: PhantomTabId;
  /** Human-readable display label for logging, analytics & testing */
  displayName: string;
  /** The root tab pathname this phantom tab attaches to */
  rootPath: '/' | '/dining' | '/safety';
  /** The horizontal slot index in the pager (0-indexed) */
  slotIndex: number;
  /** The slot index that navigating back / swiping right returns to */
  parentSlotIndex: number;
  /** Default header title or null if dynamically derived */
  defaultTitle?: string;
  /** Default header subtitle or null if dynamically derived */
  defaultSubtitle?: string;
  /** Accessibility label for the header back button */
  backA11yLabel: string;
};

export const PHANTOM_TABS: Record<PhantomTabId, PhantomTabMeta> = {
  'campus-map': {
    id: 'campus-map',
    displayName: 'Campus Map',
    rootPath: '/safety',
    slotIndex: 3,
    parentSlotIndex: 2,
    defaultTitle: 'Campus map',
    defaultSubtitle: 'Calvin University',
    backA11yLabel: 'Go back to Safety',
  },
  'complete-club-profile': {
    id: 'complete-club-profile',
    displayName: 'Complete Club Profile',
    rootPath: '/',
    slotIndex: 1,
    parentSlotIndex: 0,
    defaultTitle: 'Complete Profile',
    defaultSubtitle: 'CLAIM VERIFIED',
    backA11yLabel: 'Go back to feed',
  },
  'campus-clubs': {
    id: 'campus-clubs',
    displayName: 'Campus Clubs Directory',
    rootPath: '/',
    slotIndex: 1,
    parentSlotIndex: 0,
    defaultTitle: 'Campus Clubs',
    defaultSubtitle: 'Student orgs & communities',
    backA11yLabel: 'Go back to feed',
  },
  'club-detail': {
    id: 'club-detail',
    displayName: 'Club Detail',
    rootPath: '/',
    slotIndex: 2,
    parentSlotIndex: 1,
    backA11yLabel: 'Go back to clubs',
  },
  // WHY TWO POST ENTRIES: a post opens one slot to the right of wherever it was tapped. From the
  // feed (slot 0) that is slot 1; from Club Detail (slot 2) it is slot 3, so returning lands on the
  // club rather than jumping back to the feed. Both belong to the Knightly tab.
  'post-detail': {
    id: 'post-detail',
    displayName: 'Post Detail',
    rootPath: '/',
    slotIndex: 1,
    parentSlotIndex: 0,
    defaultTitle: 'Post',
    backA11yLabel: 'Go back to feed',
  },
  'club-post-detail': {
    id: 'club-post-detail',
    displayName: 'Club Post Detail',
    rootPath: '/',
    slotIndex: 3,
    parentSlotIndex: 2,
    defaultTitle: 'Post',
    backA11yLabel: 'Go back to club',
  },
  'dining-activity': {
    id: 'dining-activity',
    displayName: 'Dining Activity',
    rootPath: '/dining',
    slotIndex: 2,
    parentSlotIndex: 1,
    defaultTitle: 'Activity',
    defaultSubtitle: 'LAST 7 DAYS',
    backA11yLabel: 'Go back to Dining',
  },
};

export type PhantomTabState = {
  pathname: string;
  activeIndex: number;
  isClaimSetupOpen: boolean;
  showClubSetup?: boolean;
  clubsLevel: 0 | 1 | 2;
  showClubsDirectory: boolean;
  showClubDetail: boolean;
  isActivityOpen: boolean;
  showActivity: boolean;
  hasActiveClubId: boolean;
  isMapOpen?: boolean;
  showMap?: boolean;
  /** True while a post page is open (not while it slides closed). */
  isPostOpen?: boolean;
  /** Slot of the post page while it is mounted, including its closing slide; null/undefined when closed. */
  postSlot?: number | null;
};

/**
 * Determines which Phantom Tab is currently active, if any.
 */
export function getActivePhantomTab(state: PhantomTabState): PhantomTabMeta | null {
  if (state.pathname === '/safety' && state.activeIndex === 2 && state.isMapOpen) {
    return PHANTOM_TABS['campus-map'];
  }

  if (state.pathname === '/' && state.activeIndex === 0) {
    // A post sits above whichever Knightly page opened it, so it wins over the clubs levels.
    if (state.isPostOpen && state.postSlot != null) {
      return state.postSlot === PHANTOM_TABS['club-post-detail'].slotIndex
        ? PHANTOM_TABS['club-post-detail']
        : PHANTOM_TABS['post-detail'];
    }
    if (state.isClaimSetupOpen || state.showClubSetup) {
      return PHANTOM_TABS['complete-club-profile'];
    }
    if (state.clubsLevel === 2 && state.hasActiveClubId) {
      return PHANTOM_TABS['club-detail'];
    }
    if (state.clubsLevel === 1) {
      return PHANTOM_TABS['campus-clubs'];
    }
  }

  if (state.pathname === '/dining') {
    if (state.isActivityOpen) {
      return PHANTOM_TABS['dining-activity'];
    }
  }

  return null;
}

/**
 * Calculates the rightmost slot index that should remain visible/loaded.
 * Any slot with index > blankAfterSlot will be blanked out (unloaded) so that
 * elastic overscroll past the right boundary displays clean parallax starfield
 * canvas rather than exposing subsequent tabs.
 *
 * Crucially accounts for exit transitions (`showClubDetail`, `showActivity`, `showClubsDirectory`, `showClubSetup`)
 * so that a closing phantom tab remains smoothly visible during its back-slide animation.
 */
export function getBlankAfterSlot(state: PhantomTabState): number | null {
  // Keep the map visible until its closing slide finishes; hide the leader-only Post slot.
  if (state.pathname === '/safety' && state.activeIndex === 2 && (state.isMapOpen || state.showMap)) {
    return PHANTOM_TABS['campus-map'].slotIndex;
  }

  if (state.pathname === '/' && state.activeIndex === 0) {
    // A mounted post (open or sliding closed) keeps its own slot and blanks everything after it.
    if (state.postSlot != null) {
      return state.postSlot;
    }
    // If Club Detail is active OR transitioning out, slot 2 must be preserved, but slot 3+ blanked
    if ((state.clubsLevel === 2 || state.showClubDetail) && state.hasActiveClubId) {
      return 2;
    }
    // If Complete Profile is open/transitioning out OR Campus Clubs is open/transitioning out, slot 1 preserved, slot 2+ blanked
    if (state.isClaimSetupOpen || state.showClubSetup || state.clubsLevel === 1 || state.showClubsDirectory) {
      return 1;
    }
  }

  if (state.pathname === '/dining') {
    // If Dining Activity is open OR transitioning out, slot 2 preserved, slot 3+ blanked
    if (state.isActivityOpen || state.showActivity) {
      return 2;
    }
  }

  // Normal bottom tab navigation — all slots render normally
  return null;
}

