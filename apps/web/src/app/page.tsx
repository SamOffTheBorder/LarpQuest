import { redirect } from 'next/navigation';
import type { Metadata } from 'next';

import { getUser } from '@/lib/auth';
import { LandingPage } from '@/app/landing-page';

export const metadata: Metadata = {
  title: 'Collaborative storytelling for any universe',
  description: 'Build long-running, multiplayer stories with a structured AI game master.',
};

export default async function Home() {
  const user = await getUser();

  if (user !== null) {
    redirect('/stories');
  }

  return <LandingPage />;
}
