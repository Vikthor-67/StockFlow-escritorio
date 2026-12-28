import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { supabase } from "./supabase";

const PUSH_TOKEN_STORAGE_KEY = "inventory_push_token";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function registerPushNotifications(): Promise<boolean> {
  if (Platform.OS === "web") return false;

  if (
    Platform.OS === "android" &&
    !Constants.expoConfig?.android?.googleServicesFile
  ) {
    throw new Error(
      "Falta configurar Firebase Cloud Messaging para Android. Agrega google-services.json de com.victor.inventory, configura android.googleServicesFile en app.json y genera un build nuevo.",
    );
  }

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("stock_alerts", {
      name: "Alertas de inventario",
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#2563EB",
    });
  }

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") {
    ({ status } = await Notifications.requestPermissionsAsync());
  }
  if (status !== "granted") return false;

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId;
  if (!projectId) throw new Error("No se encontró el ID del proyecto Expo.");

  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  const previousToken = await AsyncStorage.getItem(PUSH_TOKEN_STORAGE_KEY);

  if (previousToken && previousToken !== token) {
    await supabase.rpc("desactivar_push_token", { p_token: previousToken });
  }

  const { error } = await supabase.rpc("registrar_push_token", {
    p_token: token,
  });
  if (error) throw new Error(error.message);

  await AsyncStorage.setItem(PUSH_TOKEN_STORAGE_KEY, token);
  return true;
}

export async function disablePushNotificationsForCurrentUser(): Promise<void> {
  const token = await AsyncStorage.getItem(PUSH_TOKEN_STORAGE_KEY);
  if (!token) return;

  const { error } = await supabase.rpc("desactivar_push_token", {
    p_token: token,
  });
  if (error) throw new Error(error.message);
}
