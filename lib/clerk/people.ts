/**
 * Who sent each prompt in a team chat (plan 09). Clerk owns names and photos, so they're
 * read when the chat loads and never copied into our database (AGENTS.md: Identity).
 *
 * One Backend API call per team chat load, for the distinct senders, after the database
 * read and outside any transaction (invariant 5), with a 3 s timeout (invariant 10). If
 * Clerk is slow or refuses, the chat still loads and others' prompts say "Teammate".
 */
import { clerkClient } from "@clerk/nextjs/server";
import { z } from "zod";
import type { Session } from "@/lib/auth";
import type { Chat, Sender } from "@/lib/data/types";

const LOOKUP_TIMEOUT_MS = 3000;

/** The fields we read from Clerk's User, checked at the boundary (invariant 9). */
const profileSchema = z.object({
  id: z.string(),
  firstName: z.string().nullable(),
  hasImage: z.boolean(),
  imageUrl: z.string(),
  emailAddresses: z.array(z.object({ emailAddress: z.string() })),
});

type Profile = { name: string; image: string | null; known: boolean };

const UNKNOWN: Profile = { name: "Teammate", image: null, known: false };
/** A sender Clerk no longer knows: their account was deleted. Their prompts stay with the team. */
const FORMER: Profile = { name: "Former member", image: null, known: false };

function profileOf(user: z.infer<typeof profileSchema>): Profile {
  const emailName = user.emailAddresses[0]?.emailAddress.split("@")[0];
  const name = user.firstName?.trim() || emailName;
  return name ? { name, image: user.hasImage ? user.imageUrl : null, known: true } : UNKNOWN;
}

function timeout(ms: number): Promise<never> {
  return new Promise((_, reject) => setTimeout(() => reject(new Error(`Clerk lookup took over ${ms} ms`)), ms));
}

/** Names and photos by user id, or null when Clerk couldn't answer in time. */
export async function senderProfiles(userIds: string[]): Promise<Map<string, Profile> | null> {
  if (userIds.length === 0) return new Map();
  try {
    const client = await clerkClient();
    const { data } = await Promise.race([client.users.getUserList({ userId: userIds, limit: userIds.length }), timeout(LOOKUP_TIMEOUT_MS)]);
    const profiles = new Map<string, Profile>();
    for (const user of data) {
      const parsed = profileSchema.safeParse(user);
      if (parsed.success) profiles.set(parsed.data.id, profileOf(parsed.data));
    }
    return profiles;
  } catch (error) {
    console.error("senderProfiles: Clerk lookup failed; showing Teammate", error);
    return null;
  }
}

/**
 * The chat with each prompt's sender filled in, for a team chat. A Personal chat comes
 * back as it is: every prompt in it is the viewer's.
 */
export async function withSenders(chat: Chat, session: Session): Promise<Chat> {
  if (!session.isTeam) return chat;
  const others = [...new Set(chat.messages.map((m) => m.senderId))].filter((id) => id !== session.userId);
  const profiles = await senderProfiles(others);

  const senderOf = (senderId: string): Sender => {
    if (senderId === session.userId) return { name: "You", image: null, isYou: true, known: true };
    const profile = profiles === null ? UNKNOWN : (profiles.get(senderId) ?? FORMER);
    return { ...profile, isYou: false };
  };
  return { ...chat, messages: chat.messages.map((message) => ({ ...message, sender: senderOf(message.senderId) })) };
}
