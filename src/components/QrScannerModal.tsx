import { useEffect } from "react";
import {
  View, Text, TouchableOpacity, Modal, KeyboardAvoidingView, Platform,
} from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { X } from "lucide-react-native";

interface QrScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onCodeScanned: (code: string) => void;
}

export function QrScannerModal({ visible, onClose, onCodeScanned }: QrScannerModalProps) {
  const [permission, requestPermission] = useCameraPermissions();

  // Request permission when modal opens
  useEffect(() => {
    if (!visible || permission?.granted) return;
    let cancelled = false;
    (async () => {
      const result = await requestPermission();
      if (cancelled) return;
      if (!result.granted) onClose();
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const handleScan = ({ data }: { data: string }) => {
    const code = data.trim().toUpperCase();
    if (code.length >= 4) {
      onCodeScanned(code);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView className="flex-1 bg-black" behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View className="flex-row items-center justify-between px-4 pt-12 pb-3">
          <Text className="text-white text-lg font-semibold">Scan QR code</Text>
          <TouchableOpacity onPress={onClose}>
            <X size={24} color="white" />
          </TouchableOpacity>
        </View>
        <View className="flex-1">
          {permission?.granted ? (
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              onBarcodeScanned={handleScan}
            />
          ) : (
            <View className="flex-1 items-center justify-center">
              <Text className="text-white/70 text-sm">Requesting camera permission…</Text>
            </View>
          )}
          <View className="absolute inset-0 items-center justify-center pointer-events-none">
            <View className="w-64 h-64 border-2 border-white/80 rounded-2xl" />
          </View>
        </View>
        <View className="p-4">
          <Text className="text-white/70 text-center text-sm">
            Point your camera at a study group QR code to join.
          </Text>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
