import { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, Modal, ScrollView, ActivityIndicator } from "react-native";
import { Search, ChevronDown, Check } from "lucide-react-native";

interface Course {
  id: string;
  code: string;
  title: string;
  level: number;
  scope: string;
  programme_id?: string;
}

interface CourseSelectProps {
  value: string;
  onChange: (courseId: string) => void;
  courses: Course[];
  joinableCourses?: Course[];
}

const SCOPE_LABELS: Record<string, string> = {
  departmental: "Programme",
  shared: "Shared",
  general: "General",
};

const SCOPE_COLORS: Record<string, string> = {
  general: "#E9D5FF",
  shared: "#DBEAFE",
  departmental: "#F3F4F6",
};

const SCOPE_TEXT_COLORS: Record<string, string> = {
  general: "#7C3AED",
  shared: "#2563EB",
  departmental: "#374151",
};

export function CourseSelect({ value, onChange, courses, joinableCourses = [] }: CourseSelectProps) {
  const [visible, setVisible] = useState(false);
  const [search, setSearch] = useState("");

  const allCourses = [...courses, ...joinableCourses];
  const selected = allCourses.find((c) => c.id === value);

  const filtered = allCourses.filter((c) => {
    const query = search.toLowerCase();
    return c.code.toLowerCase().includes(query) || c.title.toLowerCase().includes(query);
  });

  return (
    <>
      <TouchableOpacity
        className="flex-1 bg-white/90 rounded-xl px-3 py-2.5 flex-row items-center"
        onPress={() => setVisible(true)}
      >
        {selected ? (
          <View className="flex-1">
            <Text className="text-foreground font-medium">{selected.code}</Text>
            <Text className="text-xs text-muted-foreground">{selected.title}</Text>
          </View>
        ) : (
          <Text className="text-muted-foreground text-sm">Select a course</Text>
        )}
        <ChevronDown size={18} color="#9CA3AF" />
      </TouchableOpacity>

      <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)}>
        <View className="flex-1 bg-black/50">
          <View className="flex-1 mt-20 bg-white rounded-t-3xl overflow-hidden">
            <View className="px-4 pt-4 pb-3 border-b border-gray-200">
              <Text className="text-lg font-bold text-foreground">Select Course</Text>
              <View className="flex-row items-center bg-gray-100 rounded-lg px-3 py-2 mt-3">
                <Search size={18} color="#9CA3AF" />
                <TextInput
                  className="flex-1 ml-2 text-foreground"
                  placeholder="Search by code or title..."
                  placeholderTextColor="#9CA3AF"
                  value={search}
                  onChangeText={setSearch}
                />
              </View>
            </View>
            <ScrollView className="flex-1 px-4 py-2">
              {filtered.length === 0 ? (
                <Text className="text-center text-muted-foreground py-8">No courses found</Text>
              ) : (
                filtered.map((c) => (
                  <TouchableOpacity
                    key={c.id}
                    className="py-3 border-b border-gray-100 flex-row items-center"
                    onPress={() => {
                      onChange(c.id);
                      setVisible(false);
                      setSearch("");
                    }}
                  >
                    <View className="flex-1">
                      <View className="flex-row items-center gap-2">
                        <Text className="font-semibold text-foreground">{c.code}</Text>
                        <View
                          className="px-2 py-0.5 rounded-full"
                          style={{
                            backgroundColor: SCOPE_COLORS[c.scope] || "#F3F4F6",
                          }}
                        >
                          <Text
                            className="text-xs font-medium"
                            style={{ color: SCOPE_TEXT_COLORS[c.scope] || "#374151" }}
                          >
                            {SCOPE_LABELS[c.scope] || c.scope}
                          </Text>
                        </View>
                      </View>
                      <Text className="text-sm text-muted-foreground mt-0.5">{c.title}</Text>
                      <Text className="text-xs text-gray-400 mt-0.5">Level {c.level}</Text>
                    </View>
                    {value === c.id && <Check size={20} color="#7A1030" />}
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
            <View className="px-4 py-3 border-t border-gray-200">
              <TouchableOpacity
                className="bg-gray-100 py-3 rounded-xl items-center"
                onPress={() => setVisible(false)}
              >
                <Text className="text-foreground font-medium">Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}
