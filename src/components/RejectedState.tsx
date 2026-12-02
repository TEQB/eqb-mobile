import { View, Text, TouchableOpacity } from "react-native";
import { AlertCircle } from "lucide-react-native";

interface RejectedStateProps {
  reason: string;
  onRetry: () => void;
}

export function RejectedState({ reason, onRetry }: RejectedStateProps) {
  return (
    <View className="bg-red-50 border border-red-200 rounded-2xl p-6 items-center">
      <AlertCircle size={32} color="#DC2626" />
      <Text className="text-sm font-semibold text-red-600 mt-3 text-center">
        Upload rejected{reason ? ` — ${reason}` : ""}
      </Text>
      <TouchableOpacity
        className="mt-4 bg-red-600 py-3 rounded-xl items-center px-6"
        onPress={onRetry}
      >
        <Text className="text-white font-medium">Try again</Text>
      </TouchableOpacity>
    </View>
  );
}
