import { Navigator, router, usePathname } from 'expo-router';
import {
  TabContext,
  TabList,
  TabTrigger,
  Tabs,
} from 'expo-router/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  BackHandler,
  Dimensions,
  Keyboard,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { CampusMapContent } from '@/components/campus-map-content';
import { CampusMapNavigationProvider } from '@/context/campus-map-navigation-context';
import { usePhantomPage } from '@/hooks/use-phantom-page';
import { PostDetailView } from '@/components/post-detail-view';
import {
  openPostDetailRoute,
  PostDetailNavigationProvider,
  type PostDetailTarget,
} from '@/context/post-detail-navigation-context';

import { BottomBar, TabButton } from '@/components/bottom-tab-bar';
import { DiningActivityView } from '@/components/dining-activity';
import { ClubsDirectoryView } from '@/components/clubs-directory-view';
import { ClubDetailView } from '@/components/club-detail-view';
import { CompleteClubProfileView } from '@/components/complete-club-profile-view';
import { SwipeableAppHeader } from '@/components/ui/swipeable-app-header';
import { HeaderBackButton } from '@/components/ui/header-back-button';
import { HeaderOverlay } from '@/components/ui/header-overlay';
import { FloatingBackHeader } from '@/components/ui/floating-back-header';
import { NavigationBlurProvider, NavigationBlurTarget } from '@/components/ui/navigation-glass';
import { ParallaxStarfield } from '@/components/ui/starfield';
import { getTabHeader } from '@/constants/tab-headers';
import { PHANTOM_TABS, getBlankAfterSlot } from '@/constants/phantom-tabs';
import { DiningActivityProvider } from '@/context/dining-activity-context';
import { ClubsNavigationProvider } from '@/context/clubs-navigation-context';
import { TabPagerPriorityProvider } from '@/context/tab-pager-priority-context';
import { StarfieldContext } from '@/context/starfield-context';
import { getClubById } from '@/data/clubs';
import { useClubLeadership } from '@/context/club-leadership-context';

import {
  TabNavigationContext,
  useTabNavigation,
  type TabNavigationContextValue,
  type TabMeta,
} from '@/context/tab-navigation-context';

export {
  TabNavigationContext,
  useTabNavigation,
  type TabNavigationContextValue,
  type TabMeta,
};

/**
 * Standard 4-tab layout for regular campus students:
 * Knightly (Feed) -> Dining -> Safety -> Directory.
 */
const BASE_TABS: TabMeta[] = [
  {
    name: 'index',
    href: '/',
    label: 'Knightly',
    sf: 'sparkles',
    md: 'auto_awesome',
  },
  {
    name: 'dining',
    href: '/dining',
    label: 'Dining',
    sf: 'fork.knife',
    md: 'restaurant',
  },
  {
    name: 'safety',
    href: '/safety',
    label: 'Safety',
    sf: 'shield',
    sfActive: 'shield.fill',
    md: 'shield',
  },
  {
    name: 'directory',
    href: '/directory',
    label: 'Directory',
    sf: 'person.2',
    sfActive: 'person.2.fill',
    md: 'group',
  },
];

const POST_TAB: TabMeta = {
  name: 'post',
  href: '/post',
  label: 'Post',
  sf: 'plus.circle.fill',
  md: 'add_circle',
};

/**
 * Extended 5-tab layout unlocked for verified Club Leaders:
 * Appends the dedicated "Post" tab (`/post`) as Slot 4.
 */
const LEADER_TABS: TabMeta[] = [...BASE_TABS, POST_TAB];

/**
 * Programmatic animation easing curve (bidirectional ease-in-out cubic-bezier).
 *
 * ARCHITECTURAL CONTEXT & RATIONALE:
 * Previously, an ease-out-only curve `Easing.bezier(0.22, 1, 0.36, 1)` was used.
 * Ease-out curves have an initial derivative of ~4.54 at t=0, meaning they launch into motion
 * at peak velocity with zero acceleration ramp-up. Compounding this, when a Phantom Tab is opened
 * (Campus Clubs, Club Setup, Dining Activity, Photo Cropper), React and the native UI thread must
 * synchronously mount that slot's view hierarchy (cards, forms, search fields) on that exact
 * initial frame. That initial frame dropped under load, causing a visible 50–100px hitch/jolt.
 *
 * SOLUTION:
 * We use a balanced ease-in-out cubic-bezier: `Easing.bezier(0.40, 0.0, 0.20, 1.0)`.
 * 1. Initial derivative at t=0 is 0: The camera accelerates gently from rest over the first 30–50ms.
 * 2. Mounting tolerance: Any native layout pass completes during this near-zero-displacement phase,
 *    eliminating visual stuttering.
 * 3. Final derivative at t=1 is 0: The camera softly cushions to a halt into the target slot.
 * 4. Duration is set to 340ms to provide an exquisitely fluid, cinematic lateral glide.
 */
const CURVE = Easing.bezier(0.4, 0.0, 0.2, 1.0);
const DURATION = 340;

/**
 * Normalizes an Expo Router href pathname into an internal route name key.
 * Expo Router associates '/' with 'index' in its internal state.routes array.
 */
function getRouteName(href: string): string {
  if (href === '/') return 'index';
  return href.replace(/^\//, '');
}

/** Utility to dismiss virtual keyboard when horizontal swipes initiate */
const dismissKeyboard = () => {
  Keyboard.dismiss();
};

/**
 * Global Tab Navigation & Synchronization Context
 *
 * ARCHITECTURAL CONTEXT & RATIONALE:
 * Coordinates bottom bar taps and horizontal swipe gestures through a unified controller.
 * Bypasses Expo Router's `<TabTrigger>` `!trigger.isFocused` click lockout bug (where React
 * Navigation's state.index === 0 causes Knightly taps to be discarded as already focused).
 * Shields the active tab selection and screen interactivity against spurious unrouted
 * resume intent drops to '/' triggered by Android native activities (e.g. ImagePicker).
 */

export default function AppTabs() {
  const bottomBarTranslateY = useSharedValue(0);
  const { isLeader } = useClubLeadership();
  const tabs = isLeader ? LEADER_TABS : BASE_TABS;
  const pathname = usePathname();
  const initialIndex = tabs.findIndex((tab) => tab.href === pathname);
  const [activeTabIndex, setActiveTabIndex] = useState(() => (initialIndex >= 0 ? initialIndex : 0));
  const activeTabIndexRef = useRef(activeTabIndex);
  activeTabIndexRef.current = activeTabIndex;
  const pagerNavigateRef = useRef<((index: number, href?: string) => void) | null>(null);

  // Reconcile Expo Router route pathname whenever it diverges from master activeTabIndex
  useEffect(() => {
    // If activeTabIndex is out of bounds (e.g. leadership revoked and tabs shortened), clamp it
    if (activeTabIndex >= tabs.length) {
      setActiveTabIndex(Math.max(0, tabs.length - 1));
      return;
    }

    const currentTab = tabs[activeTabIndex];
    const isTabRoute = tabs.some((t) => t.href === pathname) || pathname === '/' || pathname === '';
    if (isTabRoute && currentTab && pathname !== currentTab.href) {
      try {
        router.replace(currentTab.href as any);
      } catch {}
    }
  }, [pathname, activeTabIndex, tabs]);

  const navigateToTab = useCallback(
    (targetIndex: number, targetHref?: string) => {
      if (pagerNavigateRef.current) {
        pagerNavigateRef.current(targetIndex, targetHref);
      } else {
        setActiveTabIndex(targetIndex);
        const href = targetHref || tabs[targetIndex]?.href;
        if (href) router.navigate(href as any);
      }
    },
    [tabs]
  );

  const tabNavValue = useMemo(
    () => ({
      activeTabIndex,
      setActiveTabIndex,
      navigateToTab,
      tabs,
    }),
    [activeTabIndex, navigateToTab, tabs]
  );

  return (
    <TabNavigationContext.Provider value={tabNavValue}>
      <NavigationBlurProvider>
        <Tabs options={{ backBehavior: 'none' }}>
          <NavigationBlurTarget style={{ flex: 1 }}>
            <SwipeableTabPager
              bottomBarTranslateY={bottomBarTranslateY}
              tabs={tabs}
              pagerNavigateRef={pagerNavigateRef}
              activeTabIndex={activeTabIndex}
              setActiveTabIndex={setActiveTabIndex}
            />
          </NavigationBlurTarget>

          <TabList asChild>
            <BottomBar translateY={bottomBarTranslateY}>
              {tabs.map((meta, index) => (
                <TabTrigger key={meta.name} name={meta.name} href={meta.href} asChild>
                  <TabButton meta={meta} index={index} activeTabIndex={activeTabIndex} />
                </TabTrigger>
              ))}
            </BottomBar>
          </TabList>
        </Tabs>
      </NavigationBlurProvider>
    </TabNavigationContext.Provider>
  );
}

/**
 * Interactive follow-my-finger horizontal pager for tab navigation and inline sub-pages.
 * All tabs and sub-pages sit side-by-side in an animated track that moves 1:1 with finger drag,
 * rubber-bands at the outer edges, and smoothly snaps with physics on release.
 */
function SwipeableTabPager({
  bottomBarTranslateY,
  tabs,
  pagerNavigateRef,
  activeTabIndex,
  setActiveTabIndex,
}: {
  bottomBarTranslateY: SharedValue<number>;
  tabs: TabMeta[];
  pagerNavigateRef: React.MutableRefObject<((index: number, href?: string) => void) | null>;
  activeTabIndex: number;
  setActiveTabIndex: (index: number) => void;
}) {
  const { state, descriptors, navigation } = Navigator.useContext();
  const pathname = usePathname();
  const { width } = useWindowDimensions();

  // Mount only the active tab and its neighbors initially; retain visited tabs to preserve form/scroll state.
  const [visitedTabs, setVisitedTabs] = useState(() => new Set([activeTabIndex]));
  useEffect(() => {
    setVisitedTabs((previous) => {
      const next = new Set(previous);
      for (let index = Math.max(0, activeTabIndex - 1); index <= Math.min(tabs.length - 1, activeTabIndex + 1); index++) next.add(index);
      return next.size === previous.size ? previous : next;
    });
  }, [activeTabIndex, tabs.length]);

  /**
   * Fallback dimension calculator protecting against transient 0 or NaN measurements
   * during native Android/iOS activity resume passes.
   */
  const getEffectiveWidth = useCallback(() => {
    if (width > 0) return width;
    try {
      const windowWidth = Dimensions.get('window').width;
      if (windowWidth > 0) return windowWidth;
    } catch {}
    return 390; // Standard phone viewport fallback
  }, [width]);

  const activeTabIndexRef = useRef(activeTabIndex);
  activeTabIndexRef.current = activeTabIndex;

  const initialEffectiveWidth = getEffectiveWidth();
  const translateX = useSharedValue(-activeTabIndex * initialEffectiveWidth);
  const scrollY = useSharedValue(0);
  const startX = useSharedValue(0);
  const isGestureActive = useSharedValue(false);
  const lastGestureTarget = useSharedValue<number | null>(null);

  // Map uses the same track as Safety, but only its header accepts pager drags.
  const mapMeta = PHANTOM_TABS['campus-map'];
  const campusMap = usePhantomPage({
    activeIndex: activeTabIndex,
    parentSlot: mapMeta.parentSlotIndex,
    slot: mapMeta.slotIndex,
    width: getEffectiveWidth(),
    translateX,
    bottomBarTranslateY,
  });
  const { isMountedShared: isMapMountedShared, reset: resetMap } = campusMap;
  const mapNavigationValue = useMemo(() => ({ openCampusMap: campusMap.open }), [campusMap.open]);

  // Extended Post phantom pages. A post opens one slot right of the page it was tapped on:
  // from the feed (slot 0 -> 1), or from Club Detail (slot 2 -> 3, keeping the bottom bar hidden
  // on return because Club Detail hides it too). Both are owned by the Knightly tab (index 0).
  const feedPostMeta = PHANTOM_TABS['post-detail'];
  const clubPostMeta = PHANTOM_TABS['club-post-detail'];
  const feedPost = usePhantomPage({
    activeIndex: activeTabIndex,
    parentSlot: feedPostMeta.parentSlotIndex,
    slot: feedPostMeta.slotIndex,
    width: getEffectiveWidth(),
    translateX,
    bottomBarTranslateY,
  });
  const clubPost = usePhantomPage({
    activeIndex: activeTabIndex,
    tabIndex: 0,
    parentSlot: clubPostMeta.parentSlotIndex,
    slot: clubPostMeta.slotIndex,
    width: getEffectiveWidth(),
    translateX,
    bottomBarTranslateY,
    parentBottomBarOffset: 120,
  });
  const { isMountedShared: isFeedPostMountedShared, reset: resetFeedPost } = feedPost;
  const { isMountedShared: isClubPostMountedShared, reset: resetClubPost } = clubPost;
  // The post being shown. Kept after close so the page stays filled during its exit slide.
  const [activePost, setActivePost] = useState<PostDetailTarget | null>(null);
  const isPostMounted = feedPost.mounted || clubPost.mounted;
  const postPage = clubPost.mounted ? clubPost : feedPost;
  const postMeta = clubPost.mounted ? clubPostMeta : feedPostMeta;
  // Header mode follows the logical open state: the back-only header shows while a post is open,
  // and the parent's masthead returns as soon as closing starts, during the slide back.
  const isPostOpen = feedPost.isOpen || clubPost.isOpen;
  const { open: openClubPost, close: closeClubPost } = clubPost;

  // Leadership claim setup state
  // Why useSharedValue alongside React state? Reanimated worklets running on the
  // native UI thread cannot read React state synchronously without crossing the JS bridge.
  // We mirror the boolean state into a shared value so gesture worklets make zero-latency routing decisions.
  const { claimSetupState, cancelClaimSetup, completeClaimSetup } = useClubLeadership();
  const isClubSetupOpenShared = useSharedValue(false);

  useEffect(() => {
    isClubSetupOpenShared.value = claimSetupState.isOpen;
  }, [claimSetupState.isOpen, isClubSetupOpenShared]);

  // Activity view state (inline sub-page next to Dining)
  // WHY TWO STATES (isActivityOpen vs showActivity)?
  // 1. `isActivityOpen`: Logical state driving active gesture bounds and URL header updates.
  // 2. `showActivity`: Render persistence flag. When backing out, the camera takes 320ms to slide.
  //    If unmounted immediately, the user would see an empty/black hole during the slide.
  //    `showActivity` keeps the component rendered until the slide finishes, preventing visual flash.
  const [isActivityOpen, setIsActivityOpen] = useState(false);
  const [showActivity, setShowActivity] = useState(false);
  const isActivityOpenShared = useSharedValue(false);

  // Clubs navigation state (inline sub-pages on Knightly Home)
  // Hierarchical Depth Architecture:
  // Level 0: Knightly Home feed (Slot 0)
  // Level 1: Campus Clubs directory (Slot 1)
  // Level 2: Individual Club detail (Slot 2)
  // Panning between levels is 1:1 with finger touch, preserving continuous starfield canvas.
  const [clubsLevel, setClubsLevel] = useState<0 | 1 | 2>(0);
  const [showClubsDirectory, setShowClubsDirectory] = useState(false);
  const [showClubDetail, setShowClubDetail] = useState(false);
  const [showClubSetup, setShowClubSetup] = useState(false);
  const [cachedSetupCode, setCachedSetupCode] = useState<string>('');
  const [activeClubId, setActiveClubId] = useState<string | null>(null);
  const clubsLevelShared = useSharedValue<number>(0);

  const navigateToTab = useCallback(
    (targetIndex: number, targetHref?: string) => {
      const target = tabs[targetIndex];
      if (!target) return;

      resetMap();
      resetFeedPost();
      resetClubPost();

      if (claimSetupState.isOpen) {
        cancelClaimSetup();
      }
      if (isActivityOpenShared.value) {
        isActivityOpenShared.value = false;
        setIsActivityOpen(false);
        setShowActivity(false);
        bottomBarTranslateY.value = withTiming(0, { duration: 200, easing: CURVE });
      }
      if (clubsLevelShared.value > 0) {
        clubsLevelShared.value = 0;
        setClubsLevel(0);
        setShowClubsDirectory(false);
        setShowClubDetail(false);
        setActiveClubId(null);
        bottomBarTranslateY.value = withTiming(0, { duration: 200, easing: CURVE });
      }

      cancelAnimation(translateX);
      isGestureActive.value = false;

      const targetX = -targetIndex * width;
      lastGestureTarget.value = targetIndex;
      translateX.value = withTiming(targetX, { duration: DURATION, easing: CURVE });

      setActiveTabIndex(targetIndex);

      const href = targetHref || target.href;
      if (pathname !== href) {
        router.navigate(href as any);
      }
      try {
        navigation?.dispatch({
          type: 'JUMP_TO',
          payload: { name: getRouteName(target.href) },
        });
      } catch {}
    },
    [
      tabs,
      resetMap,
      resetFeedPost,
      resetClubPost,
      claimSetupState.isOpen,
      cancelClaimSetup,
      isActivityOpenShared,
      bottomBarTranslateY,
      clubsLevelShared,
      translateX,
      isGestureActive,
      width,
      lastGestureTarget,
      setActiveTabIndex,
      pathname,
      navigation,
    ]
  );

  useEffect(() => {
    pagerNavigateRef.current = navigateToTab;
    return () => {
      pagerNavigateRef.current = null;
    };
  }, [navigateToTab, pagerNavigateRef]);

  // Unified single source of truth: Drive horizontal camera and subpage lifecycle strictly from activeTabIndex
  const prevActiveIndex = useRef(activeTabIndex);
  useEffect(() => {
    const isIndexChange = prevActiveIndex.current !== activeTabIndex;
    prevActiveIndex.current = activeTabIndex;

    if (lastGestureTarget.value === activeTabIndex) {
      lastGestureTarget.value = null;
      return;
    }
    lastGestureTarget.value = null;

    // When navigated to any tab other than Dining, Activity must be completely closed
    if (activeTabIndex !== 1 && isActivityOpenShared.value) {
      isActivityOpenShared.value = false;
      setIsActivityOpen(false);
      setShowActivity(false);
      bottomBarTranslateY.value = 0;
    }
    // When navigated to any tab other than Knightly, Clubs sub-pages & setup must be completely closed
    if (activeTabIndex !== 0 && (clubsLevelShared.value > 0 || claimSetupState.isOpen)) {
      if (claimSetupState.isOpen) {
        cancelClaimSetup();
      }
      clubsLevelShared.value = 0;
      setClubsLevel(0);
      setShowClubsDirectory(false);
      setShowClubDetail(false);
      setActiveClubId(null);
      bottomBarTranslateY.value = 0;
    }

    // Subpage-aware camera positioning:
    // Only animate translateX to -activeTabIndex * width if an actual tab change occurred
    // OR if no inline subpages (Campus Clubs, Complete Profile, Activity) are currently active.
    const isSubpageOpen =
      (activeTabIndex === 0 && (clubsLevelShared.value > 0 || claimSetupState.isOpen || isFeedPostMountedShared.value)) ||
      (activeTabIndex === 1 && isActivityOpenShared.value) ||
      (activeTabIndex === mapMeta.parentSlotIndex && isMapMountedShared.value);

    if (!isSubpageOpen || isIndexChange) {
      const validWidth = getEffectiveWidth();
      const targetX = -activeTabIndex * validWidth;
      if (Math.abs(translateX.value - targetX) >= 1) {
        cancelAnimation(translateX);
        isGestureActive.value = false;
        translateX.value = withTiming(targetX, { duration: DURATION, easing: CURVE });
      }
    }

    // Keep React Navigation internal state in sync with master activeTabIndex
    const currentTab = tabs[activeTabIndex];
    if (currentTab) {
      try {
        navigation?.dispatch({
          type: 'JUMP_TO',
          payload: { name: getRouteName(currentTab.href) },
        });
      } catch {}
    }
  }, [
    activeTabIndex,
    getEffectiveWidth,
    width,
    translateX,
    isGestureActive,
    isActivityOpenShared,
    isMapMountedShared,
    isFeedPostMountedShared,
    mapMeta.parentSlotIndex,
    clubsLevelShared,
    claimSetupState.isOpen,
    cancelClaimSetup,
    bottomBarTranslateY,
    lastGestureTarget,
    tabs,
    navigation,
  ]);

  const blankAfterSlot = getBlankAfterSlot({
    pathname,
    activeIndex: activeTabIndex,
    isClaimSetupOpen: claimSetupState.isOpen,
    showClubSetup,
    clubsLevel,
    showClubsDirectory,
    showClubDetail,
    isActivityOpen,
    showActivity,
    hasActiveClubId: !!activeClubId,
    isMapOpen: campusMap.isOpen,
    showMap: campusMap.mounted,
    isPostOpen: feedPost.isOpen || clubPost.isOpen,
    postSlot: isPostMounted ? postMeta.slotIndex : null,
  });

  // Priority coordination for inner horizontal scrollable content (e.g. tag filter chips)
  const isInnerScrollActive = useSharedValue(false);

  const setInnerScrollActive = useCallback(
    (active: boolean) => {
      'worklet';
      isInnerScrollActive.value = active;
    },
    [isInnerScrollActive]
  );

  const tabPagerPriorityValue = useMemo(
    () => ({
      isInnerScrollActive,
      setInnerScrollActive,
    }),
    [isInnerScrollActive, setInnerScrollActive]
  );

  // Keep translateX in sync on screen rotation, resize, or insets recalculation
  const prevWidth = useRef(width);
  useEffect(() => {
    const validWidth = getEffectiveWidth();
    if (validWidth > 0 && prevWidth.current !== validWidth) {
      prevWidth.current = validWidth;
      const targetIndex = activeTabIndexRef.current;
      if (targetIndex === mapMeta.parentSlotIndex && isMapMountedShared.value) return;
      // usePhantomPage re-anchors an open post on resize, including the club-post case.
      if (targetIndex === 0 && (isFeedPostMountedShared.value || isClubPostMountedShared.value)) return;
      if (targetIndex === 0) {
        if (claimSetupState.isOpen || clubsLevelShared.value === 1) {
          translateX.value = -1 * validWidth;
        } else if (clubsLevelShared.value === 2) {
          translateX.value = -2 * validWidth;
        } else {
          translateX.value = 0;
        }
      } else if (targetIndex === 1) {
        translateX.value = isActivityOpenShared.value ? -2 * validWidth : -1 * validWidth;
      } else {
        translateX.value = -targetIndex * validWidth;
      }
    }
  }, [width, getEffectiveWidth, translateX, isActivityOpenShared, clubsLevelShared, claimSetupState.isOpen, isMapMountedShared, isFeedPostMountedShared, isClubPostMountedShared, mapMeta.parentSlotIndex]);

  // ATOMIC THREE-WAY SYNCHRONIZATION BARRIER:
  // Coordinates AppState backgrounding and foregrounding to guarantee Content === Header === BottomBar congruence.
  // 1. Backgrounding: Flushes home-indicator touch bleed, cancels animations, and pre-locks camera to active tab.
  // 2. Foregrounding: Resolves valid screen width, re-anchors camera, clears stuck gesture flags, and synchronizes routes.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      const effectiveW = getEffectiveWidth();
      const targetIndex = activeTabIndexRef.current;
      const currentTab = tabs[targetIndex];
      const isSubpageOpen =
        (targetIndex === 0 && (clubsLevelShared.value > 0 || claimSetupState.isOpen || isFeedPostMountedShared.value)) ||
        (targetIndex === 1 && isActivityOpenShared.value) ||
        (targetIndex === mapMeta.parentSlotIndex && isMapMountedShared.value);

      // STEP 1: BACKGROUND TRANSITION GUARD
      // When the user swipes up to go home or switches apps, cancel animations and lock camera
      // before the JS runtime suspends, purging any touch bleed across the bottom bezel.
      if (nextState === 'inactive' || nextState === 'background') {
        isGestureActive.value = false;
        cancelAnimation(translateX);
        if (!isSubpageOpen) {
          translateX.value = -targetIndex * effectiveW;
        }
        return;
      }

      // STEP 2: FOREGROUND RESUME RECOVERY BARRIER
      if (nextState === 'active') {
        isGestureActive.value = false;
        cancelAnimation(translateX);

        // Re-anchor camera to master activeTabIndex using validated screen width
        if (!isSubpageOpen) {
          translateX.value = -targetIndex * effectiveW;
        }

        // Reconcile Expo Router route pathname and React Navigation state
        if (currentTab && pathname !== currentTab.href) {
          try {
            navigation?.dispatch({
              type: 'JUMP_TO',
              payload: { name: getRouteName(currentTab.href) },
            });
          } catch {}
          try {
            router.replace(currentTab.href as any);
          } catch {}
        }
      }
    });
    return () => sub.remove();
  }, [
    getEffectiveWidth,
    translateX,
    isGestureActive,
    clubsLevelShared,
    claimSetupState.isOpen,
    isActivityOpenShared,
    isMapMountedShared,
    isFeedPostMountedShared,
    mapMeta.parentSlotIndex,
    tabs,
    pathname,
    navigation,
  ]);

  // Open Activity with a smooth horizontal slide identical to switching tabs from Dining to Safety
  const openActivity = useCallback(() => {
    setShowActivity(true);
    setIsActivityOpen(true);
    isActivityOpenShared.value = true;
    cancelAnimation(translateX);
    isGestureActive.value = false;

    // Animate bottom bar down off-screen, keeping Dining as the selected tab
    bottomBarTranslateY.value = withTiming(120, { duration: 260, easing: CURVE });

    // Animate pager track to index 2 (Activity position)
    translateX.value = withTiming(-2 * width, { duration: DURATION, easing: CURVE });
  }, [width, translateX, isGestureActive, isActivityOpenShared, bottomBarTranslateY]);

  // Close Activity and slide back to Dining smoothly
  const closeActivity = useCallback(() => {
    isActivityOpenShared.value = false;
    setIsActivityOpen(false);
    isGestureActive.value = false;

    // Animate bottom bar back up into view
    bottomBarTranslateY.value = withTiming(0, { duration: 260, easing: CURVE });

    // Animate pager track back to Dining (-1 * width)
    const targetX = -1 * width;
    cancelAnimation(translateX);
    translateX.value = withTiming(targetX, { duration: DURATION, easing: CURVE }, () => {
      runOnJS(setShowActivity)(false);
    });
  }, [width, translateX, isGestureActive, isActivityOpenShared, bottomBarTranslateY]);

  const closeActivityFromGesture = useCallback(() => {
    isActivityOpenShared.value = false;
    setIsActivityOpen(false);
    isGestureActive.value = false;

    bottomBarTranslateY.value = withTiming(0, { duration: 260, easing: CURVE });

    setTimeout(() => {
      setShowActivity(false);
    }, 350);
  }, [isActivityOpenShared, isGestureActive, bottomBarTranslateY]);

  // Clubs Sub-page navigation callbacks
  const openClubsDirectory = useCallback(() => {
    setShowClubsDirectory(true);
    setClubsLevel(1);
    clubsLevelShared.value = 1;
    cancelAnimation(translateX);
    isGestureActive.value = false;

    // Animate bottom bar down off-screen
    bottomBarTranslateY.value = withTiming(120, { duration: 260, easing: CURVE });

    // Animate pager track to index 1 (Campus Clubs position)
    translateX.value = withTiming(-1 * width, { duration: DURATION, easing: CURVE });
  }, [width, translateX, isGestureActive, clubsLevelShared, bottomBarTranslateY]);

  const closeClubsDirectory = useCallback(() => {
    clubsLevelShared.value = 0;
    setClubsLevel(0);
    isGestureActive.value = false;

    // Animate bottom bar back up into view
    bottomBarTranslateY.value = withTiming(0, { duration: 260, easing: CURVE });

    // Animate pager track back to Knightly Home (0)
    cancelAnimation(translateX);
    translateX.value = withTiming(0, { duration: DURATION, easing: CURVE }, () => {
      runOnJS(setShowClubsDirectory)(false);
      runOnJS(setActiveClubId)(null);
    });
  }, [translateX, isGestureActive, clubsLevelShared, bottomBarTranslateY]);

  const closeClubsDirectoryFromGesture = useCallback(() => {
    clubsLevelShared.value = 0;
    setClubsLevel(0);
    isGestureActive.value = false;

    bottomBarTranslateY.value = withTiming(0, { duration: 260, easing: CURVE });

    setTimeout(() => {
      setShowClubsDirectory(false);
      setActiveClubId(null);
    }, 350);
  }, [clubsLevelShared, isGestureActive, bottomBarTranslateY]);

  const openClubDetail = useCallback(
    (clubId: string) => {
      setActiveClubId(clubId);
      setShowClubDetail(true);
      setClubsLevel(2);
      clubsLevelShared.value = 2;
      cancelAnimation(translateX);
      isGestureActive.value = false;

      // Animate pager track to index 2 (Club Detail position)
      translateX.value = withTiming(-2 * width, { duration: DURATION, easing: CURVE });
    },
    [width, translateX, isGestureActive, clubsLevelShared]
  );

  const closeClubDetail = useCallback(() => {
    clubsLevelShared.value = 1;
    setClubsLevel(1);
    isGestureActive.value = false;

    // Animate pager track back to Campus Clubs (-1 * width)
    const targetX = -1 * width;
    cancelAnimation(translateX);
    translateX.value = withTiming(targetX, { duration: DURATION, easing: CURVE }, () => {
      runOnJS(setShowClubDetail)(false);
    });
  }, [width, translateX, isGestureActive, clubsLevelShared]);

  const closeClubDetailFromGesture = useCallback(() => {
    clubsLevelShared.value = 1;
    setClubsLevel(1);
    isGestureActive.value = false;

    setTimeout(() => {
      setShowClubDetail(false);
    }, 350);
  }, [clubsLevelShared, isGestureActive]);

  // Camera Pan effect when setup is activated
  useEffect(() => {
    if (claimSetupState.isOpen && claimSetupState.code) {
      setShowClubSetup(true);
      setCachedSetupCode(claimSetupState.code);
      if (claimSetupState.source === 'profile') {
        // Opened from HeaderAvatar on Knightly Home (slot 0)
        // Camera smoothly pans right to Slot 1, bottom bar slides down off-screen!
        clubsLevelShared.value = 1;
        setClubsLevel(1);
        cancelAnimation(translateX);
        isGestureActive.value = false;
        bottomBarTranslateY.value = withTiming(120, { duration: 260, easing: CURVE });
        translateX.value = withTiming(-1 * width, { duration: DURATION, easing: CURVE });
      } else if (claimSetupState.source === 'banner') {
        // Opened from Campus Clubs directory (which is already in Slot 1 at -1 * width)
        // Camera is already at -1 * width; bottom bar is already hidden.
        // Lock camera firmly at Slot 1 (-1 * width) without jarring pan or bounce back!
        clubsLevelShared.value = 1;
        setClubsLevel(1);
        cancelAnimation(translateX);
        isGestureActive.value = false;
        translateX.value = -1 * width;
      }
    }
  }, [
    claimSetupState.isOpen,
    claimSetupState.code,
    claimSetupState.source,
    width,
    translateX,
    isGestureActive,
    clubsLevelShared,
    bottomBarTranslateY,
  ]);

  const handleBackFromSetup = useCallback(() => {
    const source = claimSetupState.source;
    if (source === 'banner') {
      // Returns cleanly to Campus Clubs directory at Slot 1
      clubsLevelShared.value = 1;
      setClubsLevel(1);
      cancelClaimSetup();
      setShowClubSetup(false);
    } else {
      // Step: Smoothly glide back to Knightly Home (Slot 0)
      // WHY SYNCHRONOUS cancelClaimSetup:
      // Invoking cancelClaimSetup() immediately rather than delaying until the Reanimated completion
      // callback guarantees the top AppHeader title switches back to "Knightly" instantly on user tap,
      // eliminating perceptible header lag while the camera smoothly glides back to Slot 0.
      clubsLevelShared.value = 0;
      setClubsLevel(0);
      cancelClaimSetup();
      isGestureActive.value = false;
      bottomBarTranslateY.value = withTiming(0, { duration: 260, easing: CURVE });
      cancelAnimation(translateX);
      translateX.value = withTiming(0, { duration: DURATION, easing: CURVE }, () => {
        runOnJS(setShowClubSetup)(false);
      });
    }
  }, [claimSetupState.source, cancelClaimSetup, clubsLevelShared, bottomBarTranslateY, translateX, isGestureActive]);

  const handleDismissSetupFromGesture = useCallback(() => {
    clubsLevelShared.value = 0;
    setClubsLevel(0);
    cancelClaimSetup();
    isGestureActive.value = false;
    bottomBarTranslateY.value = withTiming(0, { duration: 260, easing: CURVE });
    setTimeout(() => {
      setShowClubSetup(false);
    }, DURATION);
  }, [cancelClaimSetup, clubsLevelShared, isGestureActive, bottomBarTranslateY]);

  const handleSuccessFromSetup = useCallback(() => {
    // Step 1: Synchronously commit setup completion so the header title switches back to "Knightly" immediately
    // WHY ZERO-LATENCY completeClaimSetup:
    // Previously, completeClaimSetup() was deferred inside the withTiming completion callback. Because DURATION
    // is 340ms and Reanimated worklet -> JS runOnJS bridge dispatch incurs an additional tick, the AppHeader title
    // was stuck on "Complete Profile" long after the student tapped "Got it" on the success modal.
    // Triggering completeClaimSetup() synchronously instantly restores headerProps to "Knightly",
    // while the underlying Slot 1 CompleteClubProfileView stays safely mounted via showClubSetup until the glide completes.
    clubsLevelShared.value = 0;
    setClubsLevel(0);
    setShowClubsDirectory(false);
    setShowClubDetail(false);
    setActiveClubId(null);
    completeClaimSetup();
    isGestureActive.value = false;

    // Step 2: Animate bottom navigation bar back up into view
    bottomBarTranslateY.value = withTiming(0, { duration: 260, easing: CURVE });

    // Step 3: Glide camera back to Slot 0 (Knightly Home)
    cancelAnimation(translateX);
    translateX.value = withTiming(0, { duration: DURATION, easing: CURVE }, () => {
      runOnJS(setShowClubSetup)(false);
    });
  }, [completeClaimSetup, clubsLevelShared, bottomBarTranslateY, translateX, isGestureActive]);

  const forceCloseSubpageStates = useCallback(() => {
    setIsActivityOpen(false);
    setShowActivity(false);
    isActivityOpenShared.value = false;

    if (claimSetupState.isOpen) {
      cancelClaimSetup();
    }
    setShowClubSetup(false);

    setClubsLevel(0);
    setShowClubsDirectory(false);
    setShowClubDetail(false);
    setActiveClubId(null);
    clubsLevelShared.value = 0;

    bottomBarTranslateY.value = withTiming(0, { duration: 200, easing: CURVE });
  }, [bottomBarTranslateY, isActivityOpenShared, clubsLevelShared, claimSetupState.isOpen, cancelClaimSetup]);

  // Intercept Android hardware back button when Activity, Clubs, or Setup are open
  useEffect(() => {
    if (!isActivityOpen && clubsLevel === 0 && !claimSetupState.isOpen) return;

    const onBackPress = () => {
      // A post opened from Club Detail sits above it; close the post, never the club underneath.
      // (usePhantomPage also listens; whichever runs first consumes the press.)
      if (isClubPostMountedShared.value) {
        closeClubPost();
        return true;
      }
      if (claimSetupState.isOpen) {
        handleBackFromSetup();
        return true;
      }
      if (clubsLevel === 2) {
        closeClubDetail();
        return true;
      }
      if (clubsLevel === 1) {
        closeClubsDirectory();
        return true;
      }
      if (isActivityOpen) {
        closeActivity();
        return true;
      }
      return false;
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [isActivityOpen, clubsLevel, claimSetupState.isOpen, handleBackFromSetup, closeClubDetail, closeClubsDirectory, closeActivity, isClubPostMountedShared, closeClubPost]);

  const activityContextValue = useMemo(
    () => ({
      isActivityOpen,
      openActivity,
      closeActivity,
    }),
    [isActivityOpen, openActivity, closeActivity]
  );

  const clubsNavigationValue = useMemo(
    () => ({
      clubsLevel,
      activeClubId,
      openClubsDirectory,
      openClubDetail,
      closeClubDetail,
      closeClubsDirectory,
    }),
    [clubsLevel, activeClubId, openClubsDirectory, openClubDetail, closeClubDetail, closeClubsDirectory]
  );

  const { open: openFeedPost } = feedPost;

  /**
   * Opens the Extended Post page beside the page the card was tapped on.
   *
   * Routing rules:
   * - Knightly feed (clubs level 0): feed post phantom page at slot 1.
   * - Club Detail (clubs level 2): club post phantom page at slot 3.
   * - Anywhere else (other tabs, Clubs directory, profile setup): the `/posts/[id]` route, so a
   *   post never takes over a slot another subpage is using.
   */
  const openPostDetail = useCallback(
    (post: PostDetailTarget) => {
      if (activeTabIndexRef.current !== 0 || claimSetupState.isOpen) {
        openPostDetailRoute(post);
        return;
      }
      const level = clubsLevelShared.value;
      if (level === 0) {
        setActivePost(post);
        openFeedPost();
      } else if (level === 2) {
        setActivePost(post);
        openClubPost();
      } else {
        openPostDetailRoute(post);
      }
    },
    [claimSetupState.isOpen, clubsLevelShared, openFeedPost, openClubPost]
  );

  const postNavigationValue = useMemo(() => ({ openPostDetail }), [openPostDetail]);

  // From a club's post, "View club" for that same club slides back instead of stacking a copy.
  const handlePostOpenClub = useCallback(
    (clubId: string) => {
      if (clubPost.mounted && clubId === activeClubId) {
        closeClubPost();
        return;
      }
      router.push({ pathname: '/clubs/[id]', params: { id: clubId } });
    },
    [clubPost.mounted, activeClubId, closeClubPost]
  );

  const onTabChange = useCallback(
    (targetIndex: number) => {
      navigateToTab(targetIndex);
    },
    [navigateToTab]
  );

  /**
   * Primary Follow-My-Finger Horizontal Pan Gesture
   *
   * WHY GESTURE-BASED RATHER THAN SWIPE-ACTION-ONLY?
   * Modern mobile UX standards (iOS PageViewController, Android ViewPager2) require
   * 1:1 tactile responsiveness: the screen must track the user's finger continuously
   * during the drag, not simply detect a swipe after release.
   *
   * WHY POINTER LOCKING (minPointers=1, maxPointers=1)?
   * Rejects two-finger pinches (used in image zoom, photo crop, maps) so zooming
   * an image never accidentally drags the screen horizontally.
   *
   * WHY OFFSET AND FAIL THRESHOLDS?
   * - activeOffsetX([-20, 20]): Requires 20dp intentional horizontal movement before capturing.
   * - failOffsetY([-15, 15]): If the finger moves 15dp vertically first, this horizontal
   *   gesture immediately FAILS. This gives priority to vertical ScrollViews (feed, forms,
   *   dining schedules) so vertical scrolling feels fluid and never hitches on subtle angle drags.
   */
  const pan = useMemo(
    () =>
      Gesture.Pan()
        // Disable the content gesture for the whole map lifecycle, including its exit slide.
        // Posts swipe back through their own body gesture, so the pager yields to them as well.
        .enabled(!campusMap.mounted && !isPostMounted)
        .minPointers(1)
        .maxPointers(1)
        .activeOffsetX([-20, 20])
        .failOffsetY([-15, 15])
        .onStart((event) => {
          'worklet';
          // Disqualify if another finger touched down or if an inner horizontal responder
          // (such as category tag chips or the photo crop box) claimed priority.
          if (event.numberOfPointers > 1 || isInnerScrollActive.value) {
            isGestureActive.value = false;
            return;
          }
          // Cancel any in-flight settling spring to allow catching the screen mid-flight
          cancelAnimation(translateX);
          startX.value = translateX.value;
          isGestureActive.value = true;
          runOnJS(dismissKeyboard)();
          if (!isActivityOpenShared.value && clubsLevelShared.value === 0) {
            runOnJS(forceCloseSubpageStates)();
          }
        })
        .onUpdate((event) => {
          'worklet';
          if (event.numberOfPointers > 1 || isInnerScrollActive.value || !isGestureActive.value) return;

          const raw = startX.value + event.translationX;
          let minX = -(tabs.length - 1) * width;
          let maxX = 0;

          // Restrict horizontal camera bounds when inside Phantom Tab subpages:
          // Users inside a subpage can only stay on that subpage or swipe backwards to its parent.
          if (isActivityOpenShared.value) {
            minX = -2 * width; // Slot 2 Activity
            maxX = -1 * width; // Slot 1 Dining
          } else if (clubsLevelShared.value === 2) {
            minX = -2 * width; // Slot 2 Club Detail
            maxX = -1 * width; // Slot 1 Campus Clubs
          } else if (clubsLevelShared.value === 1) {
            minX = -1 * width; // Slot 1 Campus Clubs
            maxX = 0;          // Slot 0 Knightly Home
          }

          // Tactile rubber-banding physics:
          // When pulling beyond the defined boundaries (e.g. left of Home or right of the last tab),
          // apply a 0.28 resistance coefficient matching iOS UIKit UIScrollView spring tension.
          if (raw > maxX) {
            const over = raw - maxX;
            translateX.value = maxX + over * 0.28;
          } else if (raw < minX) {
            const over = raw - minX;
            translateX.value = minX + over * 0.28;
          } else {
            translateX.value = raw;
          }
        })
        .onEnd((event) => {
          'worklet';
          if (isInnerScrollActive.value || !isGestureActive.value) return;
          isGestureActive.value = false;

          const currentX = translateX.value;
          const rawIndex = -currentX / width;
          const vx = event.velocityX;

          if (isActivityOpenShared.value) {
            // In Activity mode, user can drag right back to Dining (index 1)
            let targetIndex = 2; // stay on Activity
            if (vx > 400 || rawIndex < 1.6) {
              targetIndex = 1; // back to Dining
            }

            const targetX = -targetIndex * width;
            translateX.value = withSpring(targetX, {
              damping: 26,
              stiffness: 240,
              mass: 0.9,
              velocity: event.velocityX,
            });

            if (targetIndex === 1) {
              runOnJS(closeActivityFromGesture)();
            }
            return;
          }

          if (clubsLevelShared.value === 2) {
            // In Club Detail mode, user can drag right back to Campus Clubs (index 1)
            let targetIndex = 2; // stay on Club Detail
            if (vx > 400 || rawIndex < 1.6) {
              targetIndex = 1; // back to Campus Clubs
            }

            const targetX = -targetIndex * width;
            translateX.value = withSpring(targetX, {
              damping: 26,
              stiffness: 240,
              mass: 0.9,
              velocity: event.velocityX,
            });

            if (targetIndex === 1) {
              runOnJS(closeClubDetailFromGesture)();
            }
            return;
          }

          if (clubsLevelShared.value === 1) {
            // In Campus Clubs mode, user can drag right back to Knightly Home (index 0)
            let targetIndex = 1; // stay on Campus Clubs
            if (vx > 400 || rawIndex < 0.6) {
              targetIndex = 0; // back to Knightly Home
            }

            const targetX = -targetIndex * width;
            translateX.value = withSpring(targetX, {
              damping: 26,
              stiffness: 240,
              mass: 0.9,
              velocity: event.velocityX,
            });

            if (targetIndex === 0) {
              if (isClubSetupOpenShared.value) {
                runOnJS(handleDismissSetupFromGesture)();
              } else {
                runOnJS(closeClubsDirectoryFromGesture)();
              }
            }
            return;
          }

          let targetIndex = Math.round(rawIndex);

          // Natural flick handling in direction of velocity
          if (vx < -400 && Math.floor(rawIndex) < tabs.length - 1) {
            targetIndex = Math.floor(rawIndex) + 1;
          } else if (vx > 400 && Math.ceil(rawIndex) > 0) {
            targetIndex = Math.ceil(rawIndex) - 1;
          }

          targetIndex = Math.max(0, Math.min(tabs.length - 1, targetIndex));
          const targetX = -targetIndex * width;

          translateX.value = withSpring(targetX, {
            damping: 26,
            stiffness: 240,
            mass: 0.9,
            velocity: event.velocityX,
          });

          runOnJS(onTabChange)(targetIndex);
        })
        .onFinalize(() => {
          'worklet';
          isGestureActive.value = false;
        }),
    [
      width,
      tabs,
      onTabChange,
      closeActivityFromGesture,
      campusMap.mounted,
      isPostMounted,
      closeClubDetailFromGesture,
      closeClubsDirectoryFromGesture,
      handleDismissSetupFromGesture,
      forceCloseSubpageStates,
      translateX,
      startX,
      isGestureActive,
      isInnerScrollActive,
      isActivityOpenShared,
      clubsLevelShared,
      isClubSetupOpenShared,
    ]
  );

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const activeClub = activeClubId ? getClubById(activeClubId) : undefined;

  // Keep the header outside the moving track; its contents follow the active destination.
  const currentTab = tabs[activeTabIndex] ?? tabs[0];
  const headerInfo = getTabHeader(currentTab.name);

  const headerProps = useMemo(() => {
    if (activeTabIndex === mapMeta.parentSlotIndex && campusMap.mounted) {
      return {
        title: mapMeta.defaultTitle ?? mapMeta.displayName,
        subtitle: mapMeta.defaultSubtitle,
        left: <HeaderBackButton onPress={campusMap.close} accessibilityLabel={mapMeta.backA11yLabel} />,
        right: undefined,
      };
    }
    // Single Source of Truth: Top header is a pure projection of activeTabIndex and its child subpages
    if (activeTabIndex === 0) {
      if (claimSetupState.isOpen) {
        return {
          title: 'Complete Profile',
          subtitle: 'CLAIM VERIFIED',
          left: (
            <HeaderBackButton
              onPress={handleBackFromSetup}
              accessibilityLabel={claimSetupState.source === 'banner' ? 'Go back to clubs' : 'Go back to feed'}
            />
          ),
          right: undefined,
        };
      }

      if (clubsLevel === 2) {
        // WHY STANDARD "View Club" HEADER:
        // Club names can be exceptionally long (e.g. "Knightly Robotics & Autonomous Vehicle Engineering"),
        // which overflows the top masthead. Standardizing the title to "View Club" while showing the
        // concise category in the subtitle keeps the header clean and uniform, letting the club's full
        // identity shine in the hero card below.
        return {
          title: 'View Club',
          subtitle: activeClub ? activeClub.category : 'Details',
          left: (
            <HeaderBackButton
              onPress={closeClubDetail}
              accessibilityLabel="Go back to clubs"
            />
          ),
          right: undefined,
        };
      }

      if (clubsLevel === 1) {
        return {
          title: 'Campus Clubs',
          subtitle: 'Student orgs & communities',
          left: (
            <HeaderBackButton
              onPress={closeClubsDirectory}
              accessibilityLabel="Go back to feed"
            />
          ),
          right: undefined,
        };
      }
    }

    // Only allow Dining Activity to take over the top header if active tab is Slot 1 (Dining)
    if (activeTabIndex === 1 && isActivityOpen) {
      return {
        title: 'Activity',
        subtitle: 'LAST 7 DAYS',
        left: (
          <HeaderBackButton
            onPress={closeActivity}
            accessibilityLabel="Go back to Dining"
          />
        ),
        right: undefined,
      };
    }

    return {
      title: headerInfo.title,
      subtitle: headerInfo.subtitle,
      left: undefined,
      right: headerInfo.right,
    };
  }, [
    activeTabIndex,
    claimSetupState.isOpen,
    claimSetupState.source,
    handleBackFromSetup,
    clubsLevel,
    activeClub,
    closeClubDetail,
    closeClubsDirectory,
    isActivityOpen,
    closeActivity,
    headerInfo,
    mapMeta,
    campusMap.mounted,
    campusMap.close,
  ]);

  // Memoized starfield context value preventing background screens from re-rendering on camera pan
  const starfieldContextValue = useMemo(
    () => ({ translateX, scrollY }),
    [translateX, scrollY]
  );

  return (
    <CampusMapNavigationProvider value={mapNavigationValue}>
      <PostDetailNavigationProvider value={postNavigationValue}>
      <DiningActivityProvider value={activityContextValue}>
        <ClubsNavigationProvider value={clubsNavigationValue}>
          <TabPagerPriorityProvider value={tabPagerPriorityValue}>
            <StarfieldContext.Provider value={starfieldContextValue}>
              <View style={styles.pagerContainer}>
                {/* Parallax Starfield with 3 depth layers reacting to both horizontal and vertical scrolling */}
                <ParallaxStarfield translateX={translateX} scrollY={scrollY} />

                <HeaderOverlay
                  scrollKey={`${activeTabIndex}:${clubsLevel}:${activeClubId}:${claimSetupState.isOpen}:${showClubSetup}:${isActivityOpen}:${isPostMounted ? activePost?.id : ''}`}
                  // The post page keeps its back button visible while reading (no fade on scroll).
                  fadeOnScroll={!isPostOpen}
                  header={isPostOpen ? (
                    // Post pages drop the masthead: only a floating back button. Swipe-back is
                    // handled by the post body's own content gesture.
                    <FloatingBackHeader onPress={postPage.close} accessibilityLabel={postMeta.backA11yLabel} />
                  ) : (
                    <SwipeableAppHeader
                      gesture={campusMap.headerGesture}
                      title={headerProps.title}
                      subtitle={headerProps.subtitle}
                      left={headerProps.left}
                      right={headerProps.right}
                    />
                  )}>

                <GestureDetector gesture={pan}>
                  {/*
                    Horizontal Pager Track
                    Width is strictly width * tabs.length (4 for students, 5 for club leaders).
                  */}
                  <Animated.View style={[styles.pagerTrack, { width: width * tabs.length }, style]}>
                    {tabs.map((tab, i) => {
                      const routeName = getRouteName(tab.href);
                      const route =
                        state.routes.find((r) => r.name === routeName || r.name === tab.name) ??
                        state.routes[i];
                      const descriptor = route ? descriptors[route.key] : undefined;

                      // TRAILING SLOT BLANKING:
                      // When a Phantom Tab is open (e.g. Campus Clubs in Slot 1), dragging past the right
                      // boundary rubber-bands the track leftward. If slots 2, 3, etc. remained populated,
                      // the user would catch glimpses of Safety or Directory. We replace trailing slots with
                      // an empty frame to ensure only the continuous starfield canvas is visible during overscroll.
                      const isSlotBlanked = blankAfterSlot !== null && i > blankAfterSlot;
                      if (isSlotBlanked) {
                        return (
                          <View
                            key={tab.name}
                            style={[styles.page, { width }]}
                            aria-hidden={true}
                            accessibilityElementsHidden={true}
                            importantForAccessibility="no-hide-descendants"
                          />
                        );
                      }

                      // DYNAMIC SLOT SWAPPING:
                      // Slot 1 is hijacked for CompleteClubProfileView or ClubsDirectoryView when activated from Home.
                      const isShowingClubSetup =
                        i === 1 && (claimSetupState.isOpen || showClubSetup) && activeTabIndex === 0;

                      const isShowingClubs =
                        i === 1 && showClubsDirectory && !claimSetupState.isOpen && !showClubSetup && activeTabIndex === 0;

                      // Slot 2 is hijacked for ClubDetailView (from Clubs) or DiningActivityView (from Dining).
                      const isShowingClubDetail =
                        i === 2 && showClubDetail && activeTabIndex === 0 && !!activeClubId;

                      const isShowingActivity =
                        i === 2 && showActivity && activeTabIndex === 1;

                      const isShowingMap = i === mapMeta.slotIndex && campusMap.mounted
                        && activeTabIndex === mapMeta.parentSlotIndex;

                      // Slot 1 (from the feed) or slot 3 (from Club Detail) is hijacked for the post page.
                      const isShowingPost = activeTabIndex === 0 && !!activePost && isPostMounted
                        && i === postMeta.slotIndex;

                      // ACCESSIBILITY & FOCUS DETERMINATION:
                      // Only the visually active page should receive screen reader focus and allow tab-stops.
                      let isCurrentPage = false;
                      if (activeTabIndex === mapMeta.parentSlotIndex && campusMap.mounted) {
                        isCurrentPage = i === mapMeta.slotIndex;
                      } else if (activeTabIndex === 0 && isPostMounted) {
                        isCurrentPage = i === postMeta.slotIndex;
                      } else if (activeTabIndex === 0) {
                        if (claimSetupState.isOpen || showClubSetup) isCurrentPage = i === 1;
                        else if (clubsLevel === 2) isCurrentPage = i === 2;
                        else if (clubsLevel === 1) isCurrentPage = i === 1;
                        else isCurrentPage = i === 0;
                      } else if (activeTabIndex === 1) {
                        if (isActivityOpen) isCurrentPage = i === 2;
                        else isCurrentPage = i === 1;
                      } else {
                        isCurrentPage = activeTabIndex === i;
                      }

                      return (
                        <View
                          key={tab.name}
                          style={[styles.page, { width }]}
                          pointerEvents={campusMap.mounted || isPostMounted ? (isCurrentPage ? 'auto' : 'none') : (isCurrentPage || activeTabIndex === i ? 'auto' : 'none')}
                          aria-hidden={!isCurrentPage}
                          accessibilityElementsHidden={!isCurrentPage}
                          importantForAccessibility={isCurrentPage ? 'auto' : 'no-hide-descendants'}>
                          {isShowingMap ? (
                            <CampusMapContent />
                          ) : isShowingPost ? (
                            // The body carries its own swipe-back gesture (the pager pan is disabled).
                            <GestureDetector gesture={postPage.contentGesture}>
                              <View style={styles.page}>
                                <PostDetailView
                                  postId={activePost!.id}
                                  onBack={postPage.close}
                                  onOpenClub={clubPost.mounted ? handlePostOpenClub : undefined}
                                />
                              </View>
                            </GestureDetector>
                          ) : isShowingClubSetup ? (
                            <CompleteClubProfileView
                              code={claimSetupState.code ?? cachedSetupCode}
                              onBack={handleBackFromSetup}
                              onSuccess={handleSuccessFromSetup}
                            />
                          ) : isShowingClubDetail ? (
                            <ClubDetailView clubId={activeClubId!} />
                          ) : isShowingClubs ? (
                            <ClubsDirectoryView />
                          ) : isShowingActivity ? (
                            <DiningActivityView />
                          ) : descriptor && (visitedTabs.has(i) || Math.abs(i - activeTabIndex) <= 1) ? (
                            <TabContext.Provider value={descriptor.options}>
                              {descriptor.render()}
                            </TabContext.Provider>
                          ) : null}
                        </View>
                      );
                    })}
                  </Animated.View>
                </GestureDetector>
                </HeaderOverlay>
              </View>
            </StarfieldContext.Provider>
          </TabPagerPriorityProvider>
        </ClubsNavigationProvider>
      </DiningActivityProvider>
      </PostDetailNavigationProvider>
    </CampusMapNavigationProvider>
  );
}

const styles = StyleSheet.create({
  pagerContainer: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: '#0B0C0E',
  },
  pagerTrack: {
    flex: 1,
    flexDirection: 'row',
  },
  page: {
    flex: 1,
    height: '100%',
  },
});
