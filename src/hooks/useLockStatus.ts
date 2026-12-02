import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/providers/AuthProvider";
import { uniqueChannelTopic } from "@/lib/utils";

export interface LockStatus {
  is_locked: boolean;
  lock_reason: string | null;
}

/**
 * Reads the current student's lock status. Used by the tab layout (to lock
 * navigation to the Upload tab) and the upload screen (to show the banner).
 *
 * Subscribes to realtime profile changes so admin unlocks/locks apply
 * instantly without restarting the app. Timed locks (lock_expires_at) are
 * treated as unlocked once expired.
 */
export function useLockStatus() {
  const { user, supabase } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(uniqueChannelTopic(`lock-status-${user.id}`))
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "profiles",
          filter: `auth_user_id=eq.${user.id}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ["lock-status", user.id] });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, supabase, queryClient]);

  return useQuery({
    queryKey: ["lock-status", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("auth_user_id", user!.id)
        .single();
      if (error) return { is_locked: false, lock_reason: null } as LockStatus;
      const row = data as {
        is_locked: boolean;
        lock_reason: string | null;
        lock_expires_at: string | null;
      };
      const expired =
        row.lock_expires_at != null &&
        new Date(row.lock_expires_at).getTime() <= Date.now();
      return {
        is_locked: row.is_locked && !expired,
        lock_reason: row.lock_reason,
      } as LockStatus;
    },
    enabled: !!user,
    staleTime: 0,
  });
}
