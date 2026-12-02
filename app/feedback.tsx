import { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, Alert, ActivityIndicator, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { api } from "@/lib/api";
import { getSupabaseClient } from "@/lib/supabase/client";
import { useAuth } from "@/providers/AuthProvider";
import { useQuery } from "@tanstack/react-query";
import { MessageSquare } from "lucide-react-native";

export default function FeedbackScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const supabase = getSupabaseClient();
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const { data: recentFeedback } = useQuery({
    queryKey: ["feedback-history", user?.id],
    queryFn: async () => {
      const { data: profile } = await supabase
        .from("profiles")
        .select("id")
        .eq("auth_user_id", user!.id)
        .single();
      if (!profile) return [];
      const { data, error } = await supabase
        .from("feedback_messages")
        .select("id, message, created_at")
        .eq("sender_id", profile.id)
        .order("created_at", { ascending: false })
        .limit(5);
      if (error) throw error;
      return data as any[];
    },
    enabled: !!user,
  });

  const handleSubmit = async () => {
    if (message.length < 10) {
      Alert.alert("Too short", "Please write at least 10 characters");
      return;
    }
    if (message.length > 2000) {
      Alert.alert("Too long", "Please keep feedback under 2000 characters");
      return;
    }

    setSending(true);
    try {
      // Get access token for Bearer auth
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        Alert.alert("Error", "Please log in again.");
        return;
      }

      const res = await fetch(`${process.env.EXPO_PUBLIC_API_BASE_URL || "https://www.eqb.info"}/api/feedback`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ message }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as any)?.error || `Request failed (${res.status})`);
      }

      Alert.alert("Thank you!", "Your feedback has been submitted.", [
        { text: "OK", onPress: () => router.back() },
      ]);
      setMessage("");
    } catch (err: any) {
      Alert.alert("Error", err.message || "Failed to submit feedback");
    } finally {
      setSending(false);
    }
  };

  return (
    <View className="flex-1 bg-white">
      <View className="px-6 pt-14 pb-4">
        <TouchableOpacity onPress={() => router.back()}>
          <Text className="text-primary mb-2">← Back</Text>
        </TouchableOpacity>
        <View className="flex-row items-center gap-2">
          <MessageSquare size={24} color="#DC2626" />
          <Text className="text-2xl font-bold text-gray-900">Send Feedback</Text>
        </View>
        <Text className="text-gray-500 mt-1">
          Share anything that would make EQB better. Your message goes to the admin team and your admin contacts stay private.
        </Text>
      </View>

      <View className="px-6">
        <TextInput
          className="border border-gray-300 rounded-lg px-4 py-3 text-base min-h-[160px]"
          placeholder="Write your feedback here..."
          multiline
          textAlignVertical="top"
          value={message}
          onChangeText={setMessage}
          maxLength={2000}
        />
        <Text className="text-gray-400 text-sm mt-1 text-right">
          {message.length}/2000
        </Text>

        <TouchableOpacity
          className="bg-primary py-3.5 rounded-lg items-center mt-4"
          onPress={handleSubmit}
          disabled={sending}
        >
          {sending ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text className="text-white font-semibold text-base">Submit Feedback</Text>
          )}
        </TouchableOpacity>
      </View>

      <View className="px-6 mt-8 pb-8">
        <Text className="text-sm font-semibold text-gray-700 mb-3">Your Recent Feedback</Text>
        {recentFeedback && recentFeedback.length > 0 ? (
          <View className="gap-3">
            {recentFeedback.map((item: any) => (
              <View key={item.id} className="bg-gray-50 rounded-xl p-4">
                <Text className="text-sm text-gray-700">{item.message}</Text>
                <Text className="text-xs text-gray-400 mt-2">
                  {item.created_at ? new Date(item.created_at).toLocaleString() : "Recently"}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <View className="bg-gray-50 rounded-xl p-4">
            <Text className="text-sm text-gray-500">You have not sent any feedback yet.</Text>
          </View>
        )}
      </View>
    </View>
  );
}
