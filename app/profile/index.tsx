import { useState } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator, ScrollView, Alert, TextInput, RefreshControl, FlatList } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "@/providers/AuthProvider";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabaseClient } from "@/lib/supabase/client";
import { Clock, MessageSquare, LogOut, ChevronRight, Mail, BookOpen, AlertCircle, Calendar } from "lucide-react-native";

export default function ProfileScreen() {
  const { user, signOut } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const supabase = getSupabaseClient();
  const [selectedLevel, setSelectedLevel] = useState<number | null>(null);
  const [savingLevel, setSavingLevel] = useState(false);

  const { data: profile, isLoading } = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("full_name, matric_number, current_level, last_upload_at, programmes(name, available_levels)")
        .eq("auth_user_id", user!.id)
        .single();
      if (error) throw error;
      return data as Record<string, any>;
    },
    enabled: !!user,
  });

  const { data: uploads } = useQuery({
    queryKey: ["profile-uploads", profile?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("past_questions")
        .select("id, year, semester, status, created_at, courses!inner(code)")
        .eq("uploaded_by", profile!.id)
        .order("created_at", { ascending: false })
        .limit(10);
      if (error) throw error;
      return data as any[];
    },
    enabled: !!profile?.id,
  });

  const { data: levelChangeEnabled } = useQuery({
    queryKey: ["public-settings", "level_change"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("platform_settings")
        .select("level_change_enabled")
        .single();
      if (error) return false;
      return (data as { level_change_enabled: boolean } | null)?.level_change_enabled ?? false;
    },
  });

  const availableLevels: number[] = profile?.programmes?.available_levels ?? [];
  const canChangeLevel = !!levelChangeEnabled && availableLevels.length > 0;

  const obligationDays = 30; // Default, should come from platform_settings
  const daysRemaining = profile?.last_upload_at
    ? Math.max(0, Math.ceil((new Date(profile.last_upload_at).getTime() + obligationDays * 86400000 - Date.now()) / 86400000))
    : 0;

  const handleSaveLevel = async () => {
    if (selectedLevel == null) return;
    setSavingLevel(true);
    try {
      const { error } = await supabase.rpc("update_student_level", { p_level: selectedLevel });
      if (error) throw error;
      Alert.alert("Level updated", `You are now in ${selectedLevel} Level.`);
      setSelectedLevel(null);
      queryClient.invalidateQueries({ queryKey: ["profile", user?.id] });
    } catch (err: any) {
      Alert.alert("Could not update level", err.message || "Please try again");
    } finally {
      setSavingLevel(false);
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-background"
      refreshControl={
        <RefreshControl
          refreshing={isLoading}
          onRefresh={() => {
            queryClient.invalidateQueries();
          }}
          tintColor="#7A1030"
          colors={["#7A1030"]}
        />
      }
    >
      <View className="items-center pt-8 pb-6 px-5">
        <View className="w-20 h-20 bg-primary rounded-full items-center justify-center mb-3 shadow-lg" style={{ shadowColor: "rgba(122,16,48,0.15)", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 1, shadowRadius: 24 }}>
          <Text className="text-3xl font-bold text-primary-foreground">
            {((profile?.full_name as string)?.charAt(0)) || "S"}
          </Text>
        </View>
        {isLoading ? (
          <ActivityIndicator />
        ) : (
          <>
            <Text className="text-xl font-bold text-foreground">{profile?.full_name as string}</Text>
            <View className="flex-row items-center mt-1">
              <Mail size={14} color="#6C5560" />
              <Text className="text-muted-foreground text-sm ml-1">{user?.email}</Text>
            </View>
            <View className="flex-row items-center mt-0.5">
              <Mail size={14} color="#6C5560" />
              <Text className="text-muted-foreground text-sm ml-1">{profile?.matric_number as string}</Text>
            </View>
            {profile?.programmes?.name && (
              <View className="flex-row items-center mt-0.5">
                <BookOpen size={14} color="#6C5560" />
                <Text className="text-muted-foreground text-sm ml-1">
                  {profile.programmes.name} · Level {profile.current_level}
                </Text>
              </View>
            )}
          </>
        )}
      </View>

      <View className="px-5 gap-3 pb-8">
        {(!profile?.matric_number || !(profile.matric_number as string).trim()) && !isLoading && (
          <View
            style={{ backgroundColor: "#FBE8D0", borderColor: "#D4750A", borderWidth: 1 }}
            className="rounded-2xl px-4 py-3 flex-row items-start gap-3"
          >
            <AlertCircle size={18} color="#D4750A" style={{ marginTop: 1 }} />
            <View className="flex-1">
              <Text className="text-sm font-semibold" style={{ color: "#7A1030" }}>Update your details</Text>
              <Text className="text-xs mt-0.5" style={{ color: "#7A1030" }}>
                You registered without a matric number. Update your matric number and
                school email when you receive them.
              </Text>
            </View>
          </View>
        )}

        <View className="bg-white/90 rounded-2xl p-4">
          <Text className="text-sm font-semibold text-foreground mb-2">Upload Obligation</Text>
          <Text className="text-sm text-muted-foreground">
            {profile?.last_upload_at
              ? `${daysRemaining} days remaining`
              : "No uploads yet — action required"}
          </Text>
        </View>

        {canChangeLevel && (
          <View
            style={{ backgroundColor: "#FFFDFB", borderColor: "#E5D7D0", borderWidth: 1 }}
            className="rounded-2xl p-4"
          >
            <Text className="text-sm font-semibold text-foreground mb-2">Change Level</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View className="flex-row gap-2">
                {availableLevels.map((lvl) => {
                  const active = (selectedLevel ?? (profile?.current_level as number)) === lvl;
                  return (
                    <TouchableOpacity
                      key={lvl}
                      className={`px-5 py-2.5 rounded-full ${active ? "bg-primary" : "bg-muted"}`}
                      onPress={() => setSelectedLevel(lvl)}
                    >
                      <Text className={active ? "text-primary-foreground font-medium text-sm" : "text-foreground text-sm"}>
                        Level {lvl}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
            {selectedLevel != null && selectedLevel !== (profile?.current_level as number) && (
              <TouchableOpacity
                className="mt-3 bg-primary py-3 rounded-xl items-center"
                onPress={handleSaveLevel}
                disabled={savingLevel}
              >
                {savingLevel ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <Text className="text-primary-foreground font-semibold text-sm">Save Level</Text>
                )}
              </TouchableOpacity>
            )}
          </View>
        )}

        <View className="bg-white/90 rounded-2xl p-4">
          <Text className="text-sm font-semibold text-foreground mb-3">Upload History</Text>
          {uploads && uploads.length > 0 ? (
            <View className="gap-2">
              {uploads.map((u: any) => (
                <TouchableOpacity
                  key={u.id}
                  className="bg-gray-50 rounded-xl p-3"
                  onPress={() => router.push(`/question/${u.id}`)}
                >
                  <View className="flex-row justify-between items-center">
                    <Text className="text-foreground font-medium text-sm">
                      {u.courses?.code || "Unknown"} — {u.year}/{u.year + 1} {u.semester === "first" ? "1st" : "2nd"} Sem
                    </Text>
                    <Text className={`text-xs font-medium ${
                      u.status === "published" ? "text-green-600" : u.status === "rejected" ? "text-red-600" : "text-yellow-600"
                    }`}>
                      {u.status}
                    </Text>
                  </View>
                  {u.created_at && (
                    <Text className="text-xs text-muted-foreground mt-1">
                      {new Date(u.created_at).toLocaleDateString()}
                    </Text>
                  )}
                </TouchableOpacity>
              ))}
            </View>
          ) : (
            <Text className="text-sm text-muted-foreground">You haven't uploaded any past questions yet.</Text>
          )}
        </View>

        <TouchableOpacity
          className="bg-white/90 p-4 rounded-2xl flex-row items-center"
          onPress={() => router.push("/(tabs)/my-work")}
        >
          <Clock size={22} color="#7A1030" />
          <Text className="flex-1 text-foreground font-medium ml-3">My Contributions</Text>
          <ChevronRight size={20} color="#9CA3AF" />
        </TouchableOpacity>

        <TouchableOpacity
          className="bg-white/90 p-4 rounded-2xl flex-row items-center"
          onPress={() => router.push("/feedback")}
        >
          <MessageSquare size={22} color="#D4750A" />
          <Text className="flex-1 text-foreground font-medium ml-3">Send Feedback</Text>
          <ChevronRight size={20} color="#9CA3AF" />
        </TouchableOpacity>

        <View className="h-px bg-border my-1" />

        <TouchableOpacity
          className="bg-white/90 p-4 rounded-2xl flex-row items-center"
          onPress={() => signOut().then(() => router.replace("/(auth)/login"))}
        >
          <LogOut size={22} color="#DC2626" />
          <Text className="flex-1 text-destructive font-medium ml-3">Sign Out</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}
