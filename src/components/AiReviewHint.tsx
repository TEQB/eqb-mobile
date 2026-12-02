import { View, Text } from "react-native";
import { AlertTriangle } from "lucide-react-native";

export function AiReviewHint() {
  return (
    <View className="flex-row items-start gap-2 mt-1 px-3 py-2 bg-amber-50 rounded-lg">
      <AlertTriangle size={14} color="#D4750A" style={{ marginTop: 1 }} />
      <Text className="text-xs text-amber-700 flex-1">
        Only <Text className="font-semibold">page 1</Text> is sent for AI review. Additional pages are stored as-is and displayed alongside it.
      </Text>
    </View>
  );
}
