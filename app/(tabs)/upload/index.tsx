import { useState, useMemo, useEffect } from "react";
import {
  View, Text, TouchableOpacity, ActivityIndicator, Alert, Image, ScrollView, TextInput, Modal,
} from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "@/providers/AuthProvider";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabaseClient } from "@/lib/supabase/client";
import { getApiBaseUrl } from "@/lib/env";
import { useLockStatus } from "@/hooks/useLockStatus";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { X, Upload as UploadIcon, FileText, Image as ImageIcon, Camera, Plus } from "lucide-react-native";
import { CourseSelect } from "@/components/CourseSelect";
import { CreateCourseForm } from "@/components/CreateCourseForm";
import { JoinSharedCourse } from "@/components/JoinSharedCourse";
import { RealtimeSync } from "@/components/RealtimeSync";
import { RejectedState } from "@/components/RejectedState";
import { AiReviewHint } from "@/components/AiReviewHint";
import { toast } from "@/lib/toast";

function generateUUID(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

interface Course {
  id: string;
  code: string;
  title: string;
  level: number;
  scope: string;
  programme_id?: string;
}

interface Programme {
  id: string;
  name: string;
  faculty_id: string;
  faculty_name: string;
}

interface SelectedFile {
  uri: string;
  name: string;
  mimeType: string;
  size?: number;
}

const ALLOWED_MIME_TYPES = ["application/pdf", "image/jpeg", "image/png"];
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const MAX_PAGES = 6;

function validateFile(mimeType: string, size?: number): string | null {
  if (size && size > MAX_FILE_SIZE) return "File exceeds 10MB limit";
  if (!ALLOWED_MIME_TYPES.includes(mimeType)) return "Only PDF, JPG, and PNG files are allowed";
  return null;
}

function getFileType(mimeType: string): "pdf" | "image" {
  return mimeType === "application/pdf" ? "pdf" : "image";
}

type UploadState = "idle" | "uploading" | "reviewing" | "rejected";

export default function UploadTabScreen() {
  const { user } = useAuth();
  const supabase = getSupabaseClient();
  const API_BASE = getApiBaseUrl();
  const queryClient = useQueryClient();
  const { data: lockInfo } = useLockStatus();

  const [selectedFiles, setSelectedFiles] = useState<SelectedFile[]>([]);
  const [courseId, setCourseId] = useState("");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [semester, setSemester] = useState<"first" | "second">("first");
  const [examType, setExamType] = useState<"mid_semester" | "examination">("examination");
  const [uploadState, setUploadState] = useState<UploadState>("idle");
  const [rejectionReason, setRejectionReason] = useState("");
  const [showAddCourse, setShowAddCourse] = useState(false);

  // Load profile
  const { data: profile } = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: async () => {
      if (!user) return null;
      const { data, error } = await supabase
        .from("profiles")
        .select("id, programme_id, current_level, programme:programme_id(available_levels)")
        .eq("auth_user_id", user.id)
        .single();
      if (error) throw error;
      return data as {
        id: string;
        programme_id: string;
        current_level: number;
        programme: { available_levels: number[] } | null;
      } | null;
    },
    enabled: !!user,
  });

  const programmeId = profile?.programme_id;
  const currentLevel = profile?.current_level;
  const availableLevels = profile?.programme?.available_levels ?? [];

  // Load programmes
  const { data: programmes } = useQuery({
    queryKey: ["programmes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("programmes")
        .select("id, name, faculty_id, faculty:faculty_id(name)")
        .order("name");
      if (error) throw error;
      return ((data as unknown as Programme[]) ?? []).map((p) => ({
        id: p.id,
        name: p.name,
        faculty_id: p.faculty_id,
        faculty_name: p.faculty?.name ?? "",
      }));
    },
  });

  // Load courses
  const { data: courses } = useQuery({
    queryKey: ["courses", "upload", programmeId],
    queryFn: async () => {
      if (!programmeId) return [];

      const { data: ownCourses, error: ownErr } = await supabase
        .from("courses")
        .select("id, code, title, level, scope, programme_id")
        .or(`scope.eq.general,programme_id.eq.${programmeId}`)
        .order("level");
      if (ownErr) throw ownErr;

      const { data: links, error: linksErr } = await supabase
        .from("programme_courses")
        .select("course_id, course:course_id(id, code, title, level, scope, programme_id)")
        .eq("programme_id", programmeId);
      if (linksErr) throw linksErr;

      const linkedIds = new Set((links as any[] | null)?.map((l) => l.course_id) || []);
      const ownList = ((ownCourses as Course[] | null) || []).filter((c) => !linkedIds.has(c.id));
      const linkedList = ((links as any[] | null) || [])
        .map((l) => l.course as Course)
        .filter(Boolean);

      return [...ownList, ...linkedList].sort((a, b) => a.level - b.level);
    },
    enabled: !!programmeId,
  });

  // Load joinable shared courses
  const { data: joinableSharedCourses } = useQuery({
    queryKey: ["joinable-shared-courses", programmeId],
    queryFn: async () => {
      if (!programmeId) return [];
      const { data, error } = await supabase
        .from("shared_course_requests")
        .select("course_id, course:course_id(id, code, title, level, scope, programme_id)")
        .eq("programme_id", programmeId)
        .eq("status", "approved");
      if (error) throw error;
      return ((data as any[] | null) || [])
        .map((r) => r.course as Course)
        .filter(Boolean);
    },
    enabled: !!programmeId,
  });

  const allCourses = [...(courses || []), ...(joinableSharedCourses || [])];
  const selectedCourse = allCourses.find((c) => c.id === courseId);
  const needsJoin = !!selectedCourse && selectedCourse.scope === "shared" && joinableSharedCourses?.some((c) => c.id === selectedCourse.id);

  // Filter by level
  const isCourseVisible = (course: Course) => currentLevel == null || course.level === currentLevel;
  const visibleCourses = courses?.filter(isCourseVisible) ?? [];
  const visibleJoinable = joinableSharedCourses?.filter(isCourseVisible) ?? [];

  // Auto-derive semester
  useEffect(() => {
    if (!selectedCourse?.code) return;
    const digits = selectedCourse.code.replace(/\D/g, "");
    if (digits.length < 3) return;
    const lastDigit = Number(digits[digits.length - 1]);
    setSemester(lastDigit % 2 === 0 ? "second" : "first");
  }, [selectedCourse?.code]);

  const pickFromCamera = async () => {
    if (selectedFiles.length >= MAX_PAGES) {
      toast.warning(`Maximum ${MAX_PAGES} pages allowed`);
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      quality: 0.8,
      mediaTypes: ["images"],
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      const mimeType = asset.mimeType || "image/jpeg";
      const err = validateFile(mimeType, asset.fileSize);
      if (err) {
        toast.warning(err);
        return;
      }
      setSelectedFiles((prev) => [...prev, {
        uri: asset.uri,
        name: asset.fileName || `photo-${Date.now()}.jpg`,
        mimeType,
        size: asset.fileSize,
      }]);
    }
  };

  const pickFromGallery = async () => {
    if (selectedFiles.length >= MAX_PAGES) {
      toast.warning(`Maximum ${MAX_PAGES} pages allowed`);
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      quality: 0.8,
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      selectionLimit: MAX_PAGES - selectedFiles.length,
    });
    if (!result.canceled && result.assets.length > 0) {
      const newFiles: SelectedFile[] = [];
      for (const asset of result.assets) {
        const mimeType = asset.mimeType || "image/jpeg";
        const err = validateFile(mimeType, asset.fileSize);
        if (err) {
          toast.warning(`${asset.fileName || "File"}: ${err}`);
          continue;
        }
        newFiles.push({
          uri: asset.uri,
          name: asset.fileName || `photo-${Date.now()}.jpg`,
          mimeType,
          size: asset.fileSize,
        });
      }
      if (newFiles.length > 0) {
        setSelectedFiles((prev) => [...prev, ...newFiles].slice(0, MAX_PAGES));
      }
    }
  };

  const pickDocument = async () => {
    if (selectedFiles.length >= MAX_PAGES) {
      toast.warning(`Maximum ${MAX_PAGES} pages allowed`);
      return;
    }
    const result = await DocumentPicker.getDocumentAsync({
      type: ["application/pdf", "image/jpeg", "image/png"],
      copyToCacheDirectory: true,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      const mimeType = asset.mimeType || "application/pdf";
      const err = validateFile(mimeType, asset.size);
      if (err) {
        toast.warning(err);
        return;
      }
      setSelectedFiles((prev) => [...prev, {
        uri: asset.uri,
        name: asset.name,
        mimeType,
        size: asset.size,
      }]);
    }
  };

  const removeFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleUpload = async () => {
    if (selectedFiles.length === 0 || !courseId || !year || !selectedCourse) {
      toast.warning("Please select at least one file, course, and year");
      return;
    }

    if (needsJoin) {
      toast.warning("Link your programme to this shared course before uploading");
      return;
    }

    const yearNum = Number(year);
    const currentYear = new Date().getFullYear();
    if (!yearNum || yearNum < 1990 || yearNum > currentYear) {
      toast.warning(`Year must be between 1990 and ${currentYear}`);
      return;
    }

    if (!profile) {
      toast.error("Could not load profile. Please try again.");
      return;
    }

    setUploadState("uploading");
    let questionId: string | null = null;
    const uploadedPaths: string[] = [];

    try {
      questionId = generateUUID();
      const uploadedPages: { pageNumber: number; filePath: string; fileType: string }[] = [];

      for (let i = 0; i < selectedFiles.length; i++) {
        const file = selectedFiles[i];
        const fileType = getFileType(file.mimeType);
        const ext = fileType === "pdf" ? "pdf" : (file.name.split(".").pop() || "jpg");
        const filePath = `pending/${questionId}/page-${i + 1}.${ext}`;

        const fileBytes = await FileSystem.readAsStringAsync(file.uri, { encoding: "base64" });
        const fileBuffer = Uint8Array.from(atob(fileBytes), (c: string) => c.charCodeAt(0));

        const { error: uploadError } = await supabase.storage
          .from("pending")
          .upload(filePath, fileBuffer, { contentType: file.mimeType });

        if (uploadError) throw uploadError;
        uploadedPaths.push(filePath);
        uploadedPages.push({ pageNumber: i + 1, filePath, fileType });
      }

      const { error: insertError } = await supabase
        .from("past_questions")
        .insert({
          id: questionId,
          course_id: courseId,
          uploaded_by: profile.id,
          level: selectedCourse.level,
          file_url: uploadedPages[0].filePath,
          file_type: uploadedPages[0].fileType,
          year: yearNum,
          semester,
          exam_type: examType,
          status: "pending_review",
        } as any);

      if (insertError) throw insertError;

      const pagesToInsert = uploadedPages.map((p) => ({
        question_id: questionId!,
        page_number: p.pageNumber,
        file_url: p.filePath,
        file_type: p.fileType,
      }));

      const { error: pagesError } = await supabase
        .from("past_question_pages")
        .insert(pagesToInsert as any);

      if (pagesError) {
        await supabase.from("past_questions").delete().eq("id", questionId);
        await supabase.storage.from("pending").remove(uploadedPaths);
        throw new Error("Failed to save pages. Please try again.");
      }

      setUploadState("reviewing");

      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;

      const res = await fetch(`${API_BASE}/api/moderate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({
          questionId,
          courseCode: selectedCourse.code,
          courseName: selectedCourse.title,
        }),
      });

      const result = (await res.json()) as { pass: boolean; reason: string };

      if (result.pass) {
        queryClient.invalidateQueries({ queryKey: ["lock-status"] });
        toast.success("Upload approved — opening the question...");
        router.push(`/question/${questionId}`);
      } else {
        setRejectionReason(result.reason || "Upload rejected");
        setUploadState("rejected");
        toast.error(result.reason || "Upload rejected by AI review");
      }
    } catch (err: any) {
      if (questionId) {
        await supabase.from("past_questions").delete().eq("id", questionId);
      }
      if (uploadedPaths.length > 0) {
        await supabase.storage.from("pending").remove(uploadedPaths);
      }
      toast.error(err.message || "Upload failed");
      setUploadState("idle");
    }
  };

  const handleRetry = () => {
    setUploadState("idle");
    setRejectionReason("");
    setSelectedFiles([]);
  };

  const handleCourseCreated = (created: Course) => {
    queryClient.invalidateQueries({ queryKey: ["courses", "upload", programmeId] });
    setCourseId(created.id);
    setShowAddCourse(false);
  };

  const handleCourseJoined = (joinedCourseId: string) => {
    queryClient.invalidateQueries({ queryKey: ["courses", "upload", programmeId] });
    queryClient.invalidateQueries({ queryKey: ["joinable-shared-courses", programmeId] });
  };

  const years = useMemo(() => {
    const currentYear = new Date().getFullYear();
    return Array.from({ length: 11 }, (_, i) => currentYear - i);
  }, []);

  if (uploadState === "rejected") {
    return (
      <ScrollView className="flex-1 bg-background p-5">
        <RejectedState reason={rejectionReason} onRetry={handleRetry} />
      </ScrollView>
    );
  }

  return (
    <ScrollView className="flex-1 bg-background">
      <RealtimeSync tables={["courses", "programme_courses", "shared_course_requests"]} />
      <View className="px-5 pt-5 pb-2">
        <Text className="text-foreground text-2xl font-bold">Upload Question</Text>
        <Text className="text-muted-foreground text-sm mt-1">Share past questions with your peers</Text>
      </View>

      {lockInfo?.is_locked && (
        <View
          style={{ backgroundColor: "#FEF2F2", borderColor: "#FECACA", borderWidth: 1 }}
          className="mx-5 mb-3 rounded-2xl px-4 py-3"
        >
          <Text className="text-sm font-semibold" style={{ color: "#DC2626" }}>
            Your account access is restricted
          </Text>
          <Text className="text-sm mt-1" style={{ color: "#991B1B" }}>
            {lockInfo.lock_reason && lockInfo.lock_reason.trim()
              ? `${lockInfo.lock_reason.trim()} — upload a past question to regain full access to EQB.`
              : "You haven't uploaded a past question within the required period. Upload one to regain full access to EQB."}
          </Text>
        </View>
      )}

      <View className="px-5 pb-8 gap-4">
        {/* File picker */}
        <View>
          <Text className="text-sm font-semibold text-foreground mb-2">
            Pages {selectedFiles.length > 0 && `(${selectedFiles.length}/${MAX_PAGES})`}
          </Text>

          {selectedFiles.length > 0 && (
            <View className="gap-2 mb-3">
              {selectedFiles.map((file, index) => (
                <View key={`${file.uri}-${index}`} className="bg-white/90 rounded-2xl p-3 flex-row items-center">
                  {file.mimeType === "application/pdf" ? (
                    <FileText size={28} color="#7A1030" />
                  ) : (
                    <Image source={{ uri: file.uri }} className="w-10 h-10 rounded-xl" />
                  )}
                  <View className="flex-1 ml-3">
                    <Text className="text-foreground text-sm font-medium" numberOfLines={1}>
                      Page {index + 1}: {file.name}
                    </Text>
                    {file.size && (
                      <Text className="text-xs text-muted-foreground mt-0.5">
                        {(file.size / 1024 / 1024).toFixed(1)} MB
                      </Text>
                    )}
                  </View>
                  <TouchableOpacity className="p-1" onPress={() => removeFile(index)}>
                    <X size={18} color="#6C5560" />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}

          {selectedFiles.length < MAX_PAGES && (
            <View className="flex-row gap-3">
              <TouchableOpacity className="flex-1 bg-white/90 p-4 rounded-2xl items-center" onPress={pickFromCamera}>
                <Camera size={28} color="#7A1030" />
                <Text className="text-foreground text-sm font-medium mt-2">Camera</Text>
              </TouchableOpacity>
              <TouchableOpacity className="flex-1 bg-white/90 p-4 rounded-2xl items-center" onPress={pickFromGallery}>
                <ImageIcon size={28} color="#D4750A" />
                <Text className="text-foreground text-sm font-medium mt-2">Gallery</Text>
              </TouchableOpacity>
              <TouchableOpacity className="flex-1 bg-white/90 p-4 rounded-2xl items-center" onPress={pickDocument}>
                <FileText size={28} color="#3F2732" />
                <Text className="text-foreground text-sm font-medium mt-2">PDF</Text>
              </TouchableOpacity>
            </View>
          )}
          {selectedFiles.length > 1 && <AiReviewHint />}
          <Text className="text-xs text-muted-foreground mt-2 text-center">
            PDF, JPG, or PNG — max 10MB per page · up to {MAX_PAGES} pages
          </Text>
        </View>

        {/* Course selector */}
        <View>
          <Text className="text-sm font-semibold text-foreground mb-2">
            Course{currentLevel && ` (Level ${currentLevel})`}
          </Text>
          <View className="flex-row gap-2">
            <CourseSelect
              value={courseId}
              onChange={setCourseId}
              courses={visibleCourses}
              joinableCourses={visibleJoinable}
            />
            <TouchableOpacity
              className="shrink-0 bg-white/90 px-3 py-2.5 rounded-xl"
              onPress={() => setShowAddCourse(true)}
            >
              <Plus size={18} color="#7A1030" />
            </TouchableOpacity>
          </View>
          {selectedCourse && (
            <View className="mt-1.5 space-y-2">
              <Text className="text-xs text-muted-foreground">{selectedCourse.title}</Text>
              {needsJoin && profile?.programme?.name && (
                <JoinSharedCourse
                  courseId={selectedCourse.id}
                  courseCode={selectedCourse.code}
                  programmeName={profile.programme.name}
                  onJoined={handleCourseJoined}
                />
              )}
            </View>
          )}
        </View>

        {/* Year selector */}
        <View>
          <Text className="text-sm font-semibold text-foreground mb-2">Academic Year</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View className="flex-row gap-2">
              {years.map((y) => (
                <TouchableOpacity
                  key={y}
                  className={`px-4 py-2.5 rounded-full ${year === String(y) ? "bg-primary" : "bg-muted"}`}
                  onPress={() => setYear(String(y))}
                >
                  <Text className={year === String(y) ? "text-primary-foreground font-medium text-sm" : "text-foreground text-sm"}>
                    {y}/{y + 1}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        </View>

        {/* Semester selector */}
        <View>
          <Text className="text-sm font-semibold text-foreground mb-2">Semester</Text>
          <View className="flex-row gap-3">
            {(["first", "second"] as const).map((s) => (
              <TouchableOpacity
                key={s}
                className={`flex-1 py-3 rounded-xl items-center ${semester === s ? "bg-primary" : "bg-muted"}`}
                onPress={() => setSemester(s)}
              >
                <Text className={semester === s ? "text-primary-foreground font-medium" : "text-foreground"}>
                  {s.charAt(0).toUpperCase() + s.slice(1)} Semester
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Exam type selector */}
        <View>
          <Text className="text-sm font-semibold text-foreground mb-2">Exam Type</Text>
          <View className="flex-row gap-3">
            {([
              { value: "examination" as const, label: "Examination" },
              { value: "mid_semester" as const, label: "Mid-semester" },
            ]).map((t) => (
              <TouchableOpacity
                key={t.value}
                className={`flex-1 py-3 rounded-xl items-center ${examType === t.value ? "bg-primary" : "bg-muted"}`}
                onPress={() => setExamType(t.value)}
              >
                <Text className={examType === t.value ? "text-primary-foreground font-medium" : "text-foreground"}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Upload button */}
        {selectedFiles.length > 0 && courseId && year && selectedCourse && (
          <TouchableOpacity
            className="bg-primary py-4 rounded-2xl items-center mt-2"
            onPress={handleUpload}
            disabled={uploadState === "uploading" || uploadState === "reviewing" || needsJoin}
          >
            {uploadState === "uploading" ? (
              <ActivityIndicator color="white" />
            ) : uploadState === "reviewing" ? (
              <Text className="text-primary-foreground font-semibold">AI is reviewing...</Text>
            ) : (
              <View className="flex-row items-center">
                <UploadIcon size={20} color="white" />
                <Text className="text-primary-foreground font-semibold text-base ml-2">Upload for Review</Text>
              </View>
            )}
          </TouchableOpacity>
        )}
      </View>

      <Modal visible={showAddCourse} transparent animationType="slide" onRequestClose={() => setShowAddCourse(false)}>
        <CreateCourseForm
          programmes={programmes || []}
          onSuccess={handleCourseCreated}
          onCancel={() => setShowAddCourse(false)}
        />
      </Modal>
    </ScrollView>
  );
}
