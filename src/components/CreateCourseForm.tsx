import { useState, useEffect } from "react";
import { View, Text, TextInput, TouchableOpacity, Modal, ScrollView, ActivityIndicator } from "react-native";
import { X, Search, Check } from "lucide-react-native";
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
  initialCode?: string;
  initialTitle?: string;
}

function deriveLevelAndSemesterFromCode(code: string): { level: number; semester: "first" | "second" } | null {
  const digits = code.replace(/\D/g, "");
  if (digits.length < 3) return null;
  const level = Number(digits[0]) * 100;
  const semester = Number(digits[digits.length - 1]) % 2 === 0 ? "second" : "first";
  return { level, semester };
}

export function CreateCourseForm({ onSuccess, onCancel, programmes, initialCode = "", initialTitle = "" }: CreateCourseFormProps) {
  const { user } = useAuth();
  const supabase = getSupabaseClient();
  const API_BASE = getApiBaseUrl();

  const [code, setCode] = useState(initialCode);
  const [title, setTitle] = useState(initialTitle);
  const [ownership, setOwnership] = useState<"general" | string>("general");
  const [programmeSearch, setProgrammeSearch] = useState("");
  const [scope, setScope] = useState<"general" | "shared" | "programme_specific">("programme_specific");
  const [sharedProgrammeIds, setSharedProgrammeIds] = useState<string[]>([]);
  const [sharedProgrammeSearch, setSharedProgrammeSearch] = useState("");
  const [programmeDropdownOpen, setProgrammeDropdownOpen] = useState(false);
  const [derivedLevel, setDerivedLevel] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const isGeneralOwnership = ownership === "general";
  const selectedProgrammeId = isGeneralOwnership ? "" : ownership;
  const selectedProgramme = programmes.find((p) => p.id === selectedProgrammeId);

  const filteredProgrammes = programmes.filter((p) => {
    const query = programmeSearch.trim().toLowerCase();
    if (!query) return true;
    return p.name.toLowerCase().includes(query) || p.faculty_name.toLowerCase().includes(query);
  });

  const filteredSharedProgrammes = programmes
    .filter((p) => p.id !== selectedProgrammeId)
    .filter((p) => {
      const query = sharedProgrammeSearch.trim().toLowerCase();
      if (!query) return true;
      return p.name.toLowerCase().includes(query) || p.faculty_name.toLowerCase().includes(query);
    });

  useEffect(() => {
    setCode(initialCode);
    setTitle(initialTitle);
  }, [initialCode, initialTitle]);

  useEffect(() => {
    if (code.length >= 3) {
      const result = deriveLevelAndSemesterFromCode(code);
      if (result) {
        setDerivedLevel(result.level);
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

    if (!isGeneralOwnership && !selectedProgrammeId) {
      setError("Please select a programme");
      toast.warning("Please select a programme");
      return;
    }

    if (scope === "shared" && sharedProgrammeIds.length === 0) {
      setError("Select at least one programme for shared scope");
      toast.warning("Select at least one programme for shared scope");
      return;
    }

    setLoading(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;

      const body: any = {
        code: code.trim(),
        title: title.trim(),
        level: derivedLevel,
      };

      if (isGeneralOwnership) {
        body.standAlone = true;
        body.scope = "general";
        body.programmeIds = [];
      } else {
        body.programme_id = selectedProgrammeId;
        body.scope = scope;
        if (scope === "shared") {
          body.programmeIds = [selectedProgrammeId, ...sharedProgrammeIds];
        } else {
          body.programmeIds = [];
        }
      }

      const res = await fetch(`${API_BASE}/api/courses`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Failed to create course (${res.status})`);

      onSuccess?.(data.course);
      toast.success("Course created successfully");
      resetForm();
    } catch (err: any) {
      setError(err.message || "Something went wrong");
      toast.error(err.message || "Failed to create course");
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setCode(initialCode);
    setTitle(initialTitle);
    setOwnership("general");
    setProgrammeSearch("");
    setScope("programme_specific");
    setSharedProgrammeIds([]);
    setSharedProgrammeSearch("");
    setDerivedLevel(null);
    setError("");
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
                onChangeText={(text) => setCode(text.toUpperCase())}
                autoCapitalize="characters"
                autoCorrect={false}
              />
              {derivedLevel !== null && (
                <View className="bg-blue-50 border border-blue-200 rounded-lg px-3 py-2 mt-2">
                  <Text className="text-xs text-blue-700">Detected level: {derivedLevel}</Text>
                </View>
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
              <Text className="text-sm font-semibold text-foreground mb-2">Ownership</Text>
              <TouchableOpacity
                className="bg-gray-100 rounded-xl px-3 py-3 flex-row items-center justify-between"
                onPress={() => setProgrammeDropdownOpen(true)}
              >
                <Text className={isGeneralOwnership ? "text-gray-600" : "text-foreground"}>
                  {isGeneralOwnership ? "General (no owner)" : selectedProgramme ? `${selectedProgramme.name} (${selectedProgramme.faculty_name})` : "Select programme"}
                </Text>
                <Text className="text-gray-400">▼</Text>
              </TouchableOpacity>
            </View>

            {!isGeneralOwnership && selectedProgrammeId && (
              <>
                <View>
                  <Text className="text-sm font-semibold text-foreground mb-2">Scope</Text>
                  <View className="gap-2">
                    {(["programme_specific", "shared", "general"] as const).map((s) => (
                      <TouchableOpacity
                        key={s}
                        className={`px-4 py-2.5 rounded-xl ${scope === s ? "bg-primary" : "bg-gray-100"}`}
                        onPress={() => {
                          setScope(s);
                          if (s !== "shared") {
                            setSharedProgrammeIds([]);
                            setSharedProgrammeSearch("");
                          }
                        }}
                      >
                        <Text className={scope === s ? "text-primary-foreground font-medium text-sm" : "text-foreground text-sm"}>
                          {s === "programme_specific" ? "Programme Specific" : s === "shared" ? "Shared" : "General (platform-wide)"}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                {scope === "shared" && (
                  <View>
                    <Text className="text-sm font-semibold text-foreground mb-2">
                      Share with Additional Programmes
                    </Text>
                    <View className="flex-row items-center bg-gray-100 rounded-lg px-3 py-2 mb-2">
                      <Search size={16} color="#9CA3AF" />
                      <TextInput
                        className="flex-1 ml-2 text-foreground"
                        placeholder="Search programmes..."
                        placeholderTextColor="#9CA3AF"
                        value={sharedProgrammeSearch}
                        onChangeText={setSharedProgrammeSearch}
                      />
                    </View>
                    <ScrollView className="bg-gray-50 rounded-xl p-3 gap-2 max-h-48">
                      {filteredSharedProgrammes.length === 0 ? (
                        <Text className="text-sm text-gray-500">No programmes match your search.</Text>
                      ) : (
                        filteredSharedProgrammes.map((p) => (
                          <TouchableOpacity
                            key={p.id}
                            className="flex-row items-center gap-2"
                            onPress={() => {
                              if (sharedProgrammeIds.includes(p.id)) {
                                setSharedProgrammeIds(sharedProgrammeIds.filter((id) => id !== p.id));
                              } else {
                                setSharedProgrammeIds([...sharedProgrammeIds, p.id]);
                              }
                            }}
                          >
                            <View className={`w-5 h-5 rounded border-2 ${sharedProgrammeIds.includes(p.id) ? "bg-primary border-primary" : "border-gray-400"}`}>
                              {sharedProgrammeIds.includes(p.id) && <Check size={14} color="white" />}
                            </View>
                            <Text className="text-sm text-gray-700">
                              {p.name} {p.faculty_name ? `(${p.faculty_name})` : ""}
                            </Text>
                          </TouchableOpacity>
                        ))
                      )}
                    </ScrollView>
                    <Text className="text-xs text-gray-500 mt-2">
                      The owning programme ({selectedProgramme?.name}) is automatically included.
                    </Text>
                  </View>
                )}
              </>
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
              onPress={() => {
                resetForm();
                onCancel?.();
              }}
            >
              <Text className="text-foreground font-medium">Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <Modal visible={programmeDropdownOpen} transparent animationType="fade" onRequestClose={() => setProgrammeDropdownOpen(false)}>
        <View className="flex-1 bg-black/50">
          <View className="flex-1 mt-20 bg-white rounded-t-3xl overflow-hidden">
            <View className="px-4 pt-4 pb-3 border-b border-gray-200">
              <Text className="text-lg font-bold text-foreground">Select Ownership</Text>
              <View className="flex-row items-center bg-gray-100 rounded-lg px-3 py-2 mt-3">
                <Search size={18} color="#9CA3AF" />
                <TextInput
                  className="flex-1 ml-2 text-foreground"
                  placeholder="Search programmes..."
                  placeholderTextColor="#9CA3AF"
                  value={programmeSearch}
                  onChangeText={setProgrammeSearch}
                />
              </View>
            </View>
            <ScrollView className="flex-1 px-4 py-2">
              <TouchableOpacity
                className={`py-3 border-b border-gray-100 flex-row items-center ${isGeneralOwnership ? "bg-blue-50" : ""}`}
                onPress={() => {
                  setOwnership("general");
                  setScope("programme_specific");
                  setSharedProgrammeIds([]);
                  setProgrammeDropdownOpen(false);
                  setProgrammeSearch("");
                }}
              >
                <View className="flex-1">
                  <Text className="font-semibold text-foreground">General (no owner)</Text>
                </View>
                {isGeneralOwnership && <Check size={20} color="#7A1030" />}
              </TouchableOpacity>
              {filteredProgrammes.map((p) => (
                <TouchableOpacity
                  key={p.id}
                  className={`py-3 border-b border-gray-100 flex-row items-center ${ownership === p.id ? "bg-blue-50" : ""}`}
                  onPress={() => {
                    setOwnership(p.id);
                    setScope("programme_specific");
                    setSharedProgrammeIds([]);
                    setProgrammeDropdownOpen(false);
                    setProgrammeSearch("");
                  }}
                >
                  <View className="flex-1">
                    <Text className="font-semibold text-foreground">{p.name}</Text>
                    <Text className="text-sm text-muted-foreground">{p.faculty_name}</Text>
                  </View>
                  {ownership === p.id && <Check size={20} color="#7A1030" />}
                </TouchableOpacity>
              ))}
            </ScrollView>
            <View className="px-4 py-3 border-t border-gray-200">
              <TouchableOpacity
                className="bg-gray-100 py-3 rounded-xl items-center"
                onPress={() => setProgrammeDropdownOpen(false)}
              >
                <Text className="text-foreground font-medium">Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </Modal>
  );
}
