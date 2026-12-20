import { Redirect, router } from 'expo-router';
import { useEffect } from 'react';

import { HomeScreen } from '@/features/home/HomeScreen';
import { useLaunchTarget } from '@/features/home/launch';

/**
 * A launch that resumes the draft lands on P-Welcome and opens the flow over it. Replacing Home with
 * `(flows)` would make a full-screen modal the first screen of the root stack, which native stack
 * draws as a card and warns about; P-Welcome is also where closing the flow goes (launch.ts).
 */
function ResumeOverWelcome({ href }: { href: '/quiz' | '/reveal' }) {
  useEffect(() => {
    router.replace('/welcome');
    router.push(href);
  }, [href]);
  return null;
}

export default function HomeTab() {
  const target = useLaunchTarget();
  if (target === 'pending') return null;
  if (target === '/quiz' || target === '/reveal') return <ResumeOverWelcome href={target} />;
  if (target) return <Redirect href={target} />;
  return <HomeScreen />;
}
