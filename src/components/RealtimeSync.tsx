import { useEffect } from "react";
import { useAuth } from "@/providers/AuthProvider";
import { getSupabaseClient } from "@/lib/supabase/client";
import { uniqueChannelTopic } from "@/lib/utils";

interface RealtimeSyncProps {
  tables: string[];
}

export function RealtimeSync({ tables }: RealtimeSyncProps) {
  const { user } = useAuth();
  const supabase = getSupabaseClient();

  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(uniqueChannelTopic("upload-realtime"))
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: tables[0] },
        () => {} // Trigger parent refresh via key invalidation
      );

    for (let i = 1; i < tables.length; i++) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table: tables[i] },
        () => {}
      );
    }

    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, supabase, tables]);

  return null;
}
