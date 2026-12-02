import { useState, useEffect } from "react";
import { View, Text, TextInput, TouchableOpacity, Modal, ScrollView, ActivityIndicator, Alert } from "react-native";
import { X } from "lucide-react-native";
import { getApiBaseUrl } from "@/lib/env";
import { getSupabaseClient } from "@/lib/supabase/client";
import { useAuth } from "@/providers/AuthProvider";
import { toast } from "@/lib/toast";

interface Programme {
  id: string;
  name: string;
  faculty_id: string;
  faculty_name: string;
}

interface CreateCourseFormProps {
  onSuccess?: (course: { id: string; code: string; title: string; level: number; scope: string }) => void;
  onCancel?: () => void;
  programmes: Programme[];
}

const SCOPE_OPTIONS = [
  { value: "programme_specific", label: "Programme-specific" },
  { value: "shared", label: "Shared" },
  { value: "general", label: "General" },
];

export function CreateCourseForm({ onSuccess, onCancel, programmes }: CreateCourseFormProps) {
  const { user } = useAuth();
  const supabase = getSupabaseClient();
  const API_BASE = getApiBaseUrl();

  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [scope, setScope] = useState<"programme_specific" | "shared" | "general">("programme_specific");
  const [ownership, setOwnership] = useState<"general" | string>("general");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [derivedLevel, setDerivedLevel] = useState<number | null>(null);

  const isGeneralOwnership = ownership === "general";
  const selectedProgramme = programmes.find((p) => p.id === ownership);

  useEffect(() => {
    if (code.length >= 3) {
      const digits = code.replace(/\D/g, "");
      if (digits.length >= 3) {
        const level = Number(digits[digits.length - 3]);
        if (level >= 1 && level <= 6) {
          setDerivedLevel(level);
        } else {
          setDerivedLevel(null);
        }
      } else {
        setDerivedLevel(null);
      }
    } else {
      setDerivedLevel(null);
    }
  }, [code]);

  const handleSubmit = async () => {
    setError("");

    if (!code.trim() || !title.trim()) {
      setError("Course code and title are required");
      toast.warning("Course code and title are required");
      return;
    }

    if (derivedLevel === null) {
      setError("Could not detect level from course code. Please enter a valid course code (e.g., CSC301)");
      toast.warning("Invalid course code format");
      return;
    }

    if (!isGeneralOwnership && !ownership) {
      setError("Please select a programme");
      toast.warning("Please select a programme");
      return;
    }

    setLoading(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;

      const body: any = {
        code: code.toUpperCase(),
        title: title.trim(),
        level: derivedLevel,
        scope,
      };

      if (scope === "programme_specific") {
        body.programme_id = isGeneralOwnership ? ownership : ownership;
      } else if (scope === "shared") {
        body.programme_id = isGeneralOwnership ? null : ownership;
      }

      const res = await fetch(`${API_BASE}/api/courses`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
      });

      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Failed to create course");

      onSuccess?.(result);
      toast.success("Course created successfully");
      setCode("");
      setTitle("");
      setScope("programme_specific");
      setOwnership("general");
      setDerivedLevel(null);
    } catch (err: any) {
      setError(err.message || "Something went wrong");
      toast.error(err.message || "Failed to create course");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={true} transparent animationType="slide" onRequestClose={onCancel}>
      <View className="flex-1 bg-black/50">
        <View className="flex-1 mt-10 bg-white rounded-t-3xl overflow-hidden">
          <View className="px-4 pt-4 pb-3 border-b border-gray-200 flex-row items-center justify-between">
            <Text className="text-lg font-bold text-foreground">Add New Course</Text>
            <TouchableOpacity onPress={onCancel}>
              <X size={24} color="#6C5560" />
            </TouchableOpacity>
          </View>

          <ScrollView className="flex-1 px-4 py-4 gap-4">
            {error && (
              <View className="bg-red-50 border border-red-200 rounded-xl p-3">
                <Text className="text-sm text-red-600">{error}</Text>
              </View>
            )}

            <View>
              <Text className="text-sm font-semibold text-foreground mb-2">Course Code</Text>
              <TextInput
                className="bg-gray-100 rounded-xl px-3 py-3 text-foreground"
                placeholder="e.g., CSC301"
                placeholderTextColor="#9CA3AF"
                value={code}
                onChangeText={setCode}
                autoCapitalize="characters"
                autoCorrect={false}
              />
              {derivedLevel && (
                <Text className="text-xs text-green-600 mt-1">Detected level: {derivedLevel}</Text>
              )}
            </View>

            <View>
              <Text className="text-sm font-semibold text-foreground mb-2">Course Title</Text>
              <TextInput
                className="bg-gray-100 rounded-xl px-3 py-3 text-foreground"
                placeholder="e.g., Introduction to Computer Science"
                placeholderTextColor="#9CA3AF"
                value={title}
                onChangeText={setTitle}
              />
            </View>

            <View>
              <Text className="text-sm font-semibold text-foreground mb-2">Scope</Text>
              <View className="flex-row gap-2 flex-wrap">
                {SCOPE_OPTIONS.map((opt) => (
                  <TouchableOpacity
                    key={opt.value}
                    className={`px-4 py-2.5 rounded-full ${scope === opt.value ? "bg-primary" : "bg-gray-100"}`}
                    onPress={() => setScope(opt.value as any)}
                  >
                    <Text className={scope === opt.value ? "text-primary-foreground font-medium text-sm" : "text-foreground text-sm"}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {scope !== "general" && (
              <View>
                <Text className="text-sm font-semibold text-foreground mb-2">
                  {scope === "shared" ? "Owner Programme" : "Programme"}
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View className="flex-row gap-2">
                    <TouchableOpacity
                      className={`px-4 py-2.5 rounded-full ${ownership === "general" ? "bg-primary" : "bg-gray-100"}`}
                      onPress={() => setOwnership("general")}
                    >
                      <Text className={ownership === "general" ? "text-primary-foreground font-medium text-sm" : "text-foreground text-sm"}>
                        General
                      </Text>
                    </TouchableOpacity>
                    {programmes.map((p) => (
                      <TouchableOpacity
                        key={p.id}
                        className={`px-4 py-2.5 rounded-full ${ownership === p.id ? "bg-primary" : "bg-gray-100"}`}
                        onPress={() => setOwnership(p.id)}
                      >
                        <Text className={ownership === p.id ? "text-primary-foreground font-medium text-sm" : "text-foreground text-sm"}>
                          {p.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </ScrollView>
              </View>
            )}
          </ScrollView>

          <View className="px-4 py-3 border-t border-gray-200 gap-2">
            <TouchableOpacity
              className="bg-primary py-3 rounded-xl items-center"
              onPress={handleSubmit}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text className="text-primary-foreground font-semibold">Create Course</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              className="bg-gray-100 py-3 rounded-xl items-center"
              onPress={onCancel}
            >
              <Text className="text-foreground font-medium">Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}
