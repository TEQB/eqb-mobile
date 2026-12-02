import { useEffect, useState } from "react";
import { View, Text, FlatList, TouchableOpacity, ActivityIndicator, ScrollView } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabaseClient } from "@/lib/supabase/client";
import { uniqueChannelTopic } from "@/lib/utils";
import { MessageCircle, Upload } from "lucide-react-native";
import { useLockGuard } from "@/hooks/useLockGuard";

interface Course {
  id: string;
  code: string;
  title: string;
  level: number;
  scope?: string;
  programme_id?: string;
  programme?: { name: string } | null;
}

interface Question {
  id: string;
  year: number;
  semester: string;
  exam_type?: string;
  status: string;
  created_at: string;
}

export default function CourseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const supabase = getSupabaseClient();
  const queryClient = useQueryClient();
  useLockGuard();

  const [selectedYear, setSelectedYear] = useState<string>("");
  const [selectedSemester, setSelectedSemester] = useState<string>("");
  const [visibleCount, setVisibleCount] = useState(20);

  const { data: course } = useQuery({
    queryKey: ["course", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courses")
        .select("*, programme:programme_id(name)")
        .eq("id", id)
        .single();
      if (error) throw error;
      return data as Course;
    },
  });

  const { data: profile } = useQuery({
    queryKey: ["profile-course", id],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;
      const { data, error } = await supabase
        .from("profiles")
        .select("id, programme_id, programme:programme_id(name)")
        .eq("auth_user_id", user.id)
        .single();
      if (error) throw error;
      return data as { id: string; programme_id: string; programme: { name: string } | null };
    },
  });

  const isLinkedShared = course?.scope === "shared" && profile?.programme_id && course.programme_id !== profile.programme_id;

  const { data: questions, isLoading } = useQuery({
    queryKey: ["questions", "course", id, selectedYear, selectedSemester],
    queryFn: async () => {
      let query = supabase
        .from("past_questions")
        .select("id, year, semester, exam_type, status, created_at")
        .eq("course_id", id)
        .eq("status", "published")
        .order("year", { ascending: false });

      if (selectedYear) query = query.eq("year", parseInt(selectedYear));
      if (selectedSemester) query = query.eq("semester", selectedSemester);

      const { data, error } = await query;
      if (error) throw error;
      return (data as Question[]) || [];
    },
    enabled: !!id,
  });

  const filteredQuestions = questions?.slice(0, visibleCount) || [];
  const hasMore = (questions?.length || 0) > visibleCount;

  // Realtime subscriptions for course questions and study groups
  useEffect(() => {
    if (!id) return;
    const channel = supabase
      .channel(uniqueChannelTopic(`course-${id}`))
      .on("postgres_changes", { event: "*", schema: "public", table: "past_questions", filter: `course_id=eq.${id}` }, () => {
        queryClient.invalidateQueries({ queryKey: ["questions", "course", id] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "study_groups", filter: `course_id=eq.${id}` }, () => {
        queryClient.invalidateQueries({ queryKey: ["study-groups-course", id] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "solutions" }, () => {
        // Solutions affect question counts indirectly
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, supabase, queryClient]);

  return (
    <View className="flex-1 bg-gray-50">
      <View className="bg-white px-6 pt-14 pb-4">
        <TouchableOpacity onPress={() => router.back()}>
          <Text className="text-primary mb-2">← Back</Text>
        </TouchableOpacity>
        <Text className="text-2xl font-bold text-gray-900">{course?.code || "Loading..."}</Text>
        <Text className="text-gray-600 mt-1">{course?.title}</Text>
        {course?.programme?.name && (
          <Text className="text-sm text-gray-500 mt-1">{course.programme.name}</Text>
        )}
        <Text className="text-sm text-gray-500 mt-1">
          Level {course?.level} · {questions?.length || 0} past question{questions?.length !== 1 ? "s" : ""}
        </Text>
        {isLinkedShared && profile?.programme?.name && (
          <TouchableOpacity
            className="mt-3 bg-red-50 border border-red-200 rounded-xl px-4 py-2 self-start"
            onPress={() => router.push(`/group/course/${id}`)}
          >
            <Text className="text-red-600 text-sm font-medium">Leave shared course</Text>
          </TouchableOpacity>
        )}
        <View className="mt-3 flex-row gap-2">
          <TouchableOpacity
            className="flex-1 bg-primary rounded-xl px-4 py-2.5 flex-row items-center justify-center"
            onPress={() => router.push(`/group/course/${id}`)}
          >
            <MessageCircle size={18} color="white" />
            <Text className="text-primary-foreground font-semibold text-sm ml-2">Study Group</Text>
          </TouchableOpacity>
          <TouchableOpacity
            className="flex-1 bg-secondary rounded-xl px-4 py-2.5 flex-row items-center justify-center"
            onPress={() => router.push(`/(tabs)/upload?courseId=${id}`)}
          >
            <Upload size={18} color="white" />
            <Text className="text-white font-semibold text-sm ml-2">Upload</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Filters */}
      <View className="px-6 pt-4 pb-2">
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View className="flex-row gap-2">
            <TouchableOpacity
              className={`px-4 py-2 rounded-full ${selectedYear === "" ? "bg-primary" : "bg-gray-200"}`}
              onPress={() => setSelectedYear("")}
            >
              <Text className={selectedYear === "" ? "text-white text-sm font-medium" : "text-gray-700 text-sm"}>All Years</Text>
            </TouchableOpacity>
            {Array.from({ length: 10 }, (_, i) => new Date().getFullYear() - i).map((year) => (
              <TouchableOpacity
                key={year}
                className={`px-4 py-2 rounded-full ${selectedYear === String(year) ? "bg-primary" : "bg-gray-200"}`}
                onPress={() => setSelectedYear(String(year))}
              >
                <Text className={selectedYear === String(year) ? "text-white text-sm font-medium" : "text-gray-700 text-sm"}>{year}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
        <View className="flex-row gap-2 mt-2">
          <TouchableOpacity
            className={`px-4 py-2 rounded-full ${selectedSemester === "" ? "bg-primary" : "bg-gray-200"}`}
            onPress={() => setSelectedSemester("")}
          >
            <Text className={selectedSemester === "" ? "text-white text-sm font-medium" : "text-gray-700 text-sm"}>All Semesters</Text>
          </TouchableOpacity>
          <TouchableOpacity
            className={`px-4 py-2 rounded-full ${selectedSemester === "first" ? "bg-primary" : "bg-gray-200"}`}
            onPress={() => setSelectedSemester("first")}
          >
            <Text className={selectedSemester === "first" ? "text-white text-sm font-medium" : "text-gray-700 text-sm"}>1st Semester</Text>
          </TouchableOpacity>
          <TouchableOpacity
            className={`px-4 py-2 rounded-full ${selectedSemester === "second" ? "bg-primary" : "bg-gray-200"}`}
            onPress={() => setSelectedSemester("second")}
          >
            <Text className={selectedSemester === "second" ? "text-white text-sm font-medium" : "text-gray-700 text-sm"}>2nd Semester</Text>
          </TouchableOpacity>
        </View>
      </View>

      {isLoading ? (
        <ActivityIndicator size="large" className="mt-10" />
      ) : (
        <FlatList
          className="px-6 pt-2"
          data={filteredQuestions}
          keyExtractor={(item: Question) => item.id}
          contentContainerStyle={{ paddingBottom: 24 }}
          ListEmptyComponent={
            <Text className="text-gray-500 text-center mt-10">
              No questions found for this course
            </Text>
          }
          ListFooterComponent={
            hasMore ? (
              <TouchableOpacity
                className="bg-gray-200 py-3 rounded-xl items-center mt-4"
                onPress={() => setVisibleCount((prev) => prev + 20)}
              >
                <Text className="text-gray-700 font-medium">Load more</Text>
              </TouchableOpacity>
            ) : null
          }
          renderItem={({ item }: { item: Question }) => (
            <TouchableOpacity
              className="bg-white p-4 rounded-xl mb-3"
              onPress={() => router.push(`/question/${item.id}`)}
            >
              <Text className="text-gray-800 font-medium">
                {item.year}/{item.year + 1}
              </Text>
              <Text className="text-gray-400 text-sm capitalize">{item.semester} semester</Text>
              {item.exam_type && (
                <Text className="text-gray-400 text-sm capitalize">{item.exam_type.replace("_", " ")}</Text>
              )}
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}
