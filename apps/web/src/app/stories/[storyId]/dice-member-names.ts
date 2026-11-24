import 'server-only';

export function diceMemberNames(members: { userId: string; username: string | null; role: string }[]): Record<string, string> {
  return Object.fromEntries(members.map(member => [member.userId, member.username || member.role]));
}
