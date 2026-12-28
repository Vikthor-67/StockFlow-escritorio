import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const CREDENTIALS_KEY = "inventory_biometric_credentials";

export type BiometricCredentials = {
  email: string;
  password: string;
};

export async function saveBiometricCredentials(
  credentials: BiometricCredentials,
) {
  if (Platform.OS === "web") return;
  await SecureStore.setItemAsync(CREDENTIALS_KEY, JSON.stringify(credentials));
}

export async function getBiometricCredentials() {
  if (Platform.OS === "web") return null;
  const value = await SecureStore.getItemAsync(CREDENTIALS_KEY);
  if (!value) return null;

  try {
    return JSON.parse(value) as BiometricCredentials;
  } catch {
    await deleteBiometricCredentials();
    return null;
  }
}

export async function deleteBiometricCredentials() {
  if (Platform.OS === "web") return;
  await SecureStore.deleteItemAsync(CREDENTIALS_KEY);
}
