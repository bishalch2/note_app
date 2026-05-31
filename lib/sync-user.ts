import "server-only";

import { currentUser } from "@clerk/nextjs/server";
import { db, users } from "@/db";

function isDynamicServerUsageError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    error.digest === "DYNAMIC_SERVER_USAGE"
  );
}

export async function syncCurrentUser() {
  try {
    const user = await currentUser();

    if (!user) {
      return null;
    }

    const primaryEmail =
      user.primaryEmailAddress?.emailAddress ?? user.emailAddresses[0]?.emailAddress;

    if (!primaryEmail) {
      return null;
    }

    const name = [user.firstName, user.lastName].filter(Boolean).join(" ") || null;
    const now = new Date();

    const [syncedUser] = await db
      .insert(users)
      .values({
        clerkUserId: user.id,
        email: primaryEmail,
        name,
        imageUrl: user.imageUrl,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: users.clerkUserId,
        set: {
          email: primaryEmail,
          name,
          imageUrl: user.imageUrl,
          updatedAt: now,
        },
      })
      .returning();

    return syncedUser;
  } catch (error) {
    if (isDynamicServerUsageError(error)) {
      throw error;
    }

    console.error("Failed to sync Clerk user to database", error);
    return null;
  }
}
