import { useState } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator } from "react-native";
import { getApiBaseUrl } from "@/lib/env";
import { getSupabaseClient } from "@/lib/supabase/client";
import { toast } from "@/lib/toast";

interface JoinSharedCourseProps {
  courseId: string;
  courseCode: string;
  programmeName: string;
  onJoined?: (courseId: string) => void;
}

export function JoinSharedCourse({ courseId, courseCode, programmeName, onJoined }: JoinSharedCourseProps) {
  const [loading, setLoading] = useState(false);
  const [state, setState] = useState<"idle" | "joined" | "requested" | "pending">("idle");

  const handleJoin = async () => {
    setLoading(true);
    try {
      const supabase = getSupabaseClient();
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;

      const res = await fetch(`${getApiBaseUrl()}/api/courses/${courseId}/join-shared`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add course");

      if (data.message === "already_added") {
        setState("joined");
        toast.info(`${programmeName} already takes ${courseCode}`);
        onJoined?.(courseId);
      } else if (data.message === "request_pending") {
        setState("pending");
        toast.info(`Approval for ${courseCode} already requested`);
      } else if (data.message === "request_created") {
        setState("requested");
        toast.success(`Request sent — ${programmeName} needs 2 approvals to take ${courseCode}`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add course");
    } finally {
      setLoading(false);
    }
  };

  if (state === "joined") {
    return (
      <Text className="text-xs text-green-600 mt-1">{programmeName} is linked to this course.</Text>
    );
  }

  if (state === "requested" || state === "pending") {
    return (
      <Text className="text-xs text-amber-600 mt-1">Approval pending — waiting for your programme-mates to vote.</Text>
    );
  }

  return (
    <View className="mt-2 bg-blue-50 border border-blue-200 rounded-xl p-3">
      <Text className="text-sm text-blue-900">
        This is a shared course your programme is not yet linked to.
      </Text>
      <TouchableOpacity
        className="mt-2 bg-primary py-2 rounded-xl items-center"
        onPress={handleJoin}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="white" />
        ) : (
          <Text className="text-primary-foreground font-medium text-sm">
            {programmeName} also takes this course
          </Text>
        )}
      </TouchableOpacity>
    </View>
  );
}
