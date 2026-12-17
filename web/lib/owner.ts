import "server-only";
import { currentSession } from "./session";

/**
 * The Polpi team: Discord accounts allowed into /<lang>/admin (same OWNER_ID as the bot,
 * several separated by commas). Discord IDs are public, so the founder's is the default.
 */
const OWNER_IDS = (process.env.OWNER_ID || "1549373069318029345")
  .split(",")
  .map((id) => id.trim())
  .filter(Boolean);

export const isOwner = (userId: string | null | undefined) => !!userId && OWNER_IDS.includes(userId);

/** The signed-in person if they are on the Polpi team, else null. */
export async function ownerSession() {
  const session = await currentSession();
  return session && isOwner(session.userId) ? session : null;
}
