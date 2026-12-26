import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';

import { PostDetailView } from '@/components/post-detail-view';
import { FloatingBackHeader } from '@/components/ui/floating-back-header';
import { HeaderOverlay } from '@/components/ui/header-overlay';
import { ParallaxStarfield } from '@/components/ui/starfield';
import { StarfieldContext } from '@/context/starfield-context';
import { useTheme } from '@/hooks/use-theme';

/**
 * Extended Post screen (`/posts/[id]`), opened by tapping a post card.
 *
 * WHY A BACK BUTTON ONLY (NO MASTHEAD):
 * The post page reads like a social post, so it drops the maroon title banner and keeps just
 * a floating back button that stays visible while scrolling. The shell otherwise mirrors
 * `clubs/[id]`: starfield backdrop, and a back action that falls back to the feed when the page
 * was opened directly (deep link, web refresh) and there is no history to pop.
 */
export default function PostDetailScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();

  const translateX = useSharedValue(0);
  const scrollY = useSharedValue(0);

  // Step 1: Pop back to the previous screen, or land on the feed tab when there is no history.
  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  return (
    <StarfieldContext.Provider value={{ translateX, scrollY }}>
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <ParallaxStarfield translateX={translateX} scrollY={scrollY} />
        <HeaderOverlay
          scrollKey={id}
          fadeOnScroll={false}
          header={<FloatingBackHeader onPress={handleBack} accessibilityLabel="Go back" />}
        >
          <PostDetailView postId={id ?? ''} onBack={handleBack} />
        </HeaderOverlay>
      </View>
    </StarfieldContext.Provider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
  },
});
