import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { isSubject } from '@/lib/subjects';
import ChatScreen from '@/components/ChatScreen';

export const dynamic = 'force-dynamic';

export default async function ChatPage({ params }: { params: Promise<{ subject: string }> }) {
  if (!(await getSession())) redirect('/login');
  const { subject } = await params;
  if (!isSubject(subject)) redirect('/');
  return <ChatScreen subject={subject} />;
}
