import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
  Alert,
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import {
  deleteBiometricCredentials,
  getBiometricCredentials,
  saveBiometricCredentials,
} from '../lib/biometricCredentials';
import {
  disablePushNotificationsForCurrentUser,
  registerPushNotifications,
} from '../lib/pushNotifications';
import { ThemeMode, useAppTheme } from '../theme/ThemeContext';
import { supabase } from '../lib/supabase';
import { useAuthProfile } from '../data/AuthContext';

type OptionProps = {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  color: string;
  onPress: () => void;
};

type Props = {
  onLogout: () => void;
};

type ManagedUser = {
  id: string;
  nombre_completo: string;
  email: string;
  rol: 'admin' | 'bodeguero' | 'empleado';
  activo: boolean;
  es_superusuario: boolean;
};

function formatEmailRateLimitError(message: string) {
  const waitMatch = message.match(/after\s+(\d+)\s+seconds?/i);
  if (waitMatch) {
    return `Por seguridad, espera ${waitMatch[1]} segundos antes de volver a intentarlo.`;
  }

  if (/rate.?limit|too many requests|security purposes/i.test(message)) {
    return 'Supabase limitó temporalmente los correos. Espera un momento antes de intentarlo de nuevo.';
  }

  return message;
}

function Option({ icon, title, subtitle, color, onPress }: OptionProps) {
  const { colors } = useAppTheme();

  return (
    <TouchableOpacity style={[styles.option, { backgroundColor: colors.surface, borderBottomColor: colors.border }]} onPress={onPress}>
      <View style={[styles.optionIcon, { backgroundColor: color }]}>
        <Ionicons name={icon} size={20} color="#2563EB" />
      </View>
      <View style={styles.optionText}>
        <Text style={[styles.optionTitle, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.optionSubtitle, { color: colors.mutedText }]}>{subtitle}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.mutedText} />
    </TouchableOpacity>
  );
}

export default function ProfileScreen({ onLogout }: Props) {
  const { colors, mode, setMode, isDark } = useAppTheme();
  const { profile, isAdmin, refreshProfile } = useAuthProfile();
  const [email, setEmail] = useState('');
  const [editedEmail, setEditedEmail] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [emailOtpCode, setEmailOtpCode] = useState('');
  const [emailOtpVisible, setEmailOtpVisible] = useState(false);
  const [verifyingEmail, setVerifyingEmail] = useState(false);
  const [resendingEmailCode, setResendingEmailCode] = useState(false);
  const [editVisible, setEditVisible] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [biometricOwnerEmail, setBiometricOwnerEmail] = useState('');
  const [biometryName, setBiometryName] = useState('Huella o rostro');
  const [biometricModalVisible, setBiometricModalVisible] = useState(false);
  const [biometricPassword, setBiometricPassword] = useState('');
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [createUserVisible, setCreateUserVisible] = useState(false);
  const [rolePickerVisible, setRolePickerVisible] = useState(false);
  const [newUserRole, setNewUserRole] = useState<'admin' | 'bodeguero'>('bodeguero');
  const [newUserName, setNewUserName] = useState('');
  const [newUserSurname, setNewUserSurname] = useState('');
  const [newUserPhone, setNewUserPhone] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);
  const [usersVisible, setUsersVisible] = useState(false);
  const [managedUsers, setManagedUsers] = useState<ManagedUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [deactivatingUserId, setDeactivatingUserId] = useState<string | null>(null);
  const [passwordChangeVisible, setPasswordChangeVisible] = useState(Boolean(profile?.debe_cambiar_password));
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    const loadBiometricAccount = async () => {
      const [{ data }, credentials] = await Promise.all([
        supabase.auth.getUser(),
        getBiometricCredentials(),
      ]);
      const currentEmail = data.user?.email ?? '';
      const ownerEmail = credentials?.email ?? '';
      setEmail(currentEmail);
      setBiometricOwnerEmail(ownerEmail);
      setBiometricEnabled(
        Boolean(ownerEmail && currentEmail && ownerEmail.toLowerCase() === currentEmail.toLowerCase()),
      );
    };
    void loadBiometricAccount();
    const notificationPreferenceKey = `notifications_enabled:${profile?.id ?? 'unknown'}`;
    AsyncStorage.getItem(notificationPreferenceKey).then(async (value) => {
      const savedValue = value ?? await AsyncStorage.getItem('notifications_enabled');
      setNotificationsEnabled(savedValue !== 'false');
    });
    LocalAuthentication.supportedAuthenticationTypesAsync().then((types) => {
      if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
        setBiometryName('Face ID');
      }
    });

    const showSubscription = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      (event) => setKeyboardHeight(event.endCoordinates.height),
    );
    const hideSubscription = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardHeight(0),
    );

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  const openPersonalData = () => {
    setFullName(profile?.nombre_completo ?? '');
    setPhone(profile?.telefono ?? '');
    setEditedEmail(email);
    setEditVisible(true);
  };

  const savePersonalData = async () => {
    if (!profile) return;
    if (!fullName.trim()) {
      Alert.alert('Datos requeridos', 'Ingresa tu nombre completo.');
      return;
    }

    const nextEmail = editedEmail.trim();
    if (!nextEmail) {
      Alert.alert('Datos requeridos', 'Ingresa un correo electronico.');
      return;
    }

    const emailChanged = nextEmail.toLowerCase() !== email.trim().toLowerCase();
    setSavingProfile(true);
    const profileUpdate = await supabase
      .from('perfiles')
      .update({
        nombre_completo: fullName.trim(),
        telefono: phone.trim() || null,
      })
      .eq('id', profile.id);

    if (profileUpdate.error) {
      setSavingProfile(false);
      Alert.alert('No se pudo guardar', profileUpdate.error.message);
      return;
    }

    const metadataUpdate = await supabase.auth.updateUser({
      data: { nombre_completo: fullName.trim() },
    });
    if (metadataUpdate.error) {
      setSavingProfile(false);
      Alert.alert(
        'Perfil guardado parcialmente',
        metadataUpdate.error.message,
      );
      return;
    }

    if (emailChanged) {
      const emailUpdate = await supabase.auth.updateUser({ email: nextEmail });
      setSavingProfile(false);

      if (emailUpdate.error) {
        const emailDeliveryFailed =
          emailUpdate.error.message.toLowerCase().includes('error sending email change email');
        const errorMessage = formatEmailRateLimitError(emailUpdate.error.message);
        Alert.alert(
          'No se pudo enviar el código',
          emailDeliveryFailed
            ? `Supabase no pudo enviar el correo. Revisa Authentication > Email Templates > Change Email Address y Authentication > Logs. Error: ${emailUpdate.error.message}`
            : errorMessage,
        );
        return;
      }

      setPendingEmail(nextEmail);
      setEmailOtpCode('');
      setEditVisible(false);
      setEmailOtpVisible(true);
      await refreshProfile();
      return;
    }

    setSavingProfile(false);
    await refreshProfile();
    setEditVisible(false);
    Alert.alert('Datos guardados', 'Tu informacion personal fue actualizada.');
  };

  const confirmEmailChange = async () => {
    const code = emailOtpCode.trim();
    if (!/^\d{8}$/.test(code)) {
      Alert.alert('Código incompleto', 'Ingresa los 8 dígitos del código enviado al correo nuevo.');
      return;
    }

    setVerifyingEmail(true);
    const verification = await supabase.auth.verifyOtp({
      email: pendingEmail,
      token: code,
      type: 'email_change',
    });
    setVerifyingEmail(false);

    if (verification.error) {
      Alert.alert('No se pudo confirmar el correo', verification.error.message);
      return;
    }

    const confirmedEmail = verification.data.user?.email;
    if (!confirmedEmail || confirmedEmail.toLowerCase() !== pendingEmail.toLowerCase()) {
      Alert.alert(
        'Falta otra confirmación',
        'Supabase aceptó el código, pero el correo todavía no cambió. Revisa si Secure email change también requiere confirmación del correo actual. Para confirmar solo con el código del correo nuevo, desactiva la confirmación doble en Supabase.',
      );
      return;
    }

    setEmail(confirmedEmail);
    setEditedEmail(confirmedEmail);
    setPendingEmail('');
    setEmailOtpCode('');
    setEmailOtpVisible(false);
    await refreshProfile();
    Alert.alert('Correo confirmado', 'Tu correo de acceso fue actualizado correctamente.');
  };

  const resendEmailChangeCode = async () => {
    if (!email.trim() || !pendingEmail) return;

    setResendingEmailCode(true);
    const { error } = await supabase.auth.resend({
      type: 'email_change',
      email: email.trim(),
    });
    setResendingEmailCode(false);

    if (error) {
      const waitMessage = formatEmailRateLimitError(error.message);
      Alert.alert(
        /rate.?limit|too many requests|security purposes|after\s+\d+\s+seconds?/i.test(error.message)
          ? 'Espera para reenviar'
          : 'No se pudo reenviar el código',
        waitMessage,
      );
      return;
    }

    setEmailOtpCode('');
    Alert.alert('Código reenviado', `Revisa el correo ${pendingEmail}.`);
  };

  const toggleNotifications = async (enabled: boolean) => {
    setNotificationsEnabled(enabled);
    const preferenceKey = `notifications_enabled:${profile?.id ?? 'unknown'}`;
    await AsyncStorage.setItem(preferenceKey, enabled ? 'true' : 'false');

    if (enabled) {
      try {
        const registered = await registerPushNotifications();
        if (!registered) {
          Alert.alert(
            'Permiso requerido',
            'Permite las notificaciones de StockFlow en los ajustes del dispositivo para recibir alertas de inventario.',
          );
        }
      } catch (error) {
        Alert.alert(
          'No se pudo activar',
          error instanceof Error ? error.message : 'No se pudo registrar este dispositivo.',
        );
      }
      return;
    }

    await disablePushNotificationsForCurrentUser().catch((error) => {
      Alert.alert(
        'Preferencia guardada',
        error instanceof Error ? error.message : 'No se pudo actualizar el registro del dispositivo.',
      );
    });
  };

  const toggleBiometric = async () => {
    const credentials = await getBiometricCredentials();
    const currentEmail = email.trim().toLowerCase();
    const ownerEmail = credentials?.email.trim().toLowerCase() ?? '';
    if (ownerEmail && ownerEmail !== currentEmail) {
      Alert.alert(
        'Huella vinculada a otra cuenta',
        `Este dispositivo ya usa el acceso biométrico de ${credentials?.email}. Inicia sesión con esa cuenta para cambiarlo.`,
      );
      return;
    }

    const compatible = await LocalAuthentication.hasHardwareAsync();
    const enrolled = await LocalAuthentication.isEnrolledAsync();

    if (!compatible || !enrolled) {
      Alert.alert(
        'Acceso biometrico no disponible',
        'Configura una huella o reconocimiento facial en los ajustes de tu dispositivo.',
      );
      return;
    }

    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: biometricEnabled
        ? 'Desactivar acceso biometrico'
        : 'Activar acceso biometrico',
      cancelLabel: 'Cancelar',
      disableDeviceFallback: false,
    });

    if (!result.success) return;

    const nextValue = !biometricEnabled;
    if (nextValue) {
      setBiometricPassword('');
      setBiometricModalVisible(true);
      return;
    }

    await AsyncStorage.setItem('biometric_enabled', 'false');
    await deleteBiometricCredentials();
    setBiometricEnabled(false);
    setBiometricOwnerEmail('');
    Alert.alert('Acceso biometrico', 'La preferencia fue desactivada.');
  };

  const saveBiometricLogin = async () => {
    if (!email.trim() || !biometricPassword) {
      Alert.alert('Datos requeridos', 'Confirma tu correo y contrasena.');
      return;
    }

    const existingCredentials = await getBiometricCredentials();
    if (
      existingCredentials?.email &&
      existingCredentials.email.trim().toLowerCase() !== email.trim().toLowerCase()
    ) {
      Alert.alert(
        'Huella vinculada a otra cuenta',
        `Este dispositivo ya usa el acceso biométrico de ${existingCredentials.email}. Inicia sesión con esa cuenta para cambiarlo.`,
      );
      setBiometricModalVisible(false);
      return;
    }

    await saveBiometricCredentials({
      email: email.trim(),
      password: biometricPassword,
    });
    await AsyncStorage.setItem('biometric_enabled', 'true');
    setBiometricEnabled(true);
    setBiometricOwnerEmail(email.trim());
    setBiometricPassword('');
    setBiometricModalVisible(false);
    Alert.alert(
      'Acceso biometrico',
      'La huella ahora puede iniciar sesion con tu cuenta.',
    );
  };

  const createManagedUser = async () => {
    if (!newUserName.trim() || !newUserSurname.trim() || !newUserPhone.trim() || !newUserEmail.trim()) {
      Alert.alert('Datos incompletos', 'Completa nombre, apellido, celular y correo electrónico.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newUserEmail.trim())) {
      Alert.alert('Correo inválido', 'Ingresa un correo electrónico válido.');
      return;
    }

    setCreatingUser(true);
    const { error } = await supabase.functions.invoke('admin-create-user', {
      body: {
        nombre: newUserName.trim(),
        apellido: newUserSurname.trim(),
        telefono: newUserPhone.trim(),
        email: newUserEmail.trim(),
        rol: newUserRole,
      },
    });
    setCreatingUser(false);
    if (error) {
      Alert.alert('No se pudo crear el usuario', error.message);
      return;
    }

    setCreateUserVisible(false);
    const invitedEmail = newUserEmail.trim();
    setNewUserName('');
    setNewUserSurname('');
    setNewUserPhone('');
    setNewUserEmail('');
    Alert.alert('Invitación enviada', `Se envió un código temporal a ${invitedEmail}.`);
  };

  const loadManagedUsers = async () => {
    setLoadingUsers(true);
    const { data, error } = await supabase.functions.invoke<{ users: ManagedUser[] }>('admin-manage-users', {
      body: { action: 'list' },
    });
    setLoadingUsers(false);
    if (error) {
      Alert.alert('No se pudieron cargar los usuarios', error.message);
      return;
    }
    setManagedUsers(data?.users ?? []);
  };

  const confirmDeactivateUser = (user: ManagedUser) => {
    Alert.alert(
      'Desactivar usuario',
      `Se quitará el acceso de ${user.nombre_completo}. Su perfil y movimientos históricos se conservarán.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Desactivar',
          style: 'destructive',
          onPress: async () => {
            setDeactivatingUserId(user.id);
            const { error } = await supabase.functions.invoke('admin-manage-users', {
              body: { action: 'deactivate', userId: user.id },
            });
            setDeactivatingUserId(null);
            if (error) {
              Alert.alert('No se pudo desactivar', error.message);
              return;
            }
            await loadManagedUsers();
            Alert.alert('Usuario desactivado', 'Se conservó su historial de movimientos.');
          },
        },
      ],
    );
  };

  const changePassword = async () => {
    if (newPassword.length < 8) {
      Alert.alert('Contraseña corta', 'Usa al menos 8 caracteres.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      Alert.alert('Las contraseñas no coinciden', 'Confirma la contraseña nueva.');
      return;
    }
    setSavingPassword(true);
    if (profile?.debe_cambiar_password) {
      const activation = await supabase.functions.invoke('complete-initial-password', {
        body: { password: newPassword },
      });
      if (activation.error || activation.data?.error) {
        setSavingPassword(false);
        Alert.alert('No se pudo activar la cuenta', activation.data?.error ?? activation.error?.message ?? 'Inténtalo de nuevo.');
        return;
      }
    } else {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        setSavingPassword(false);
        Alert.alert('No se pudo actualizar la contraseña', error.message);
        return;
      }
    }
    await refreshProfile();
    setNewPassword('');
    setConfirmNewPassword('');
    setPasswordChangeVisible(false);
    setSavingPassword(false);
    Alert.alert('Contraseña actualizada', 'Tu contraseña se guardó correctamente.');
  };
  const initials = profile?.nombre_completo
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() ?? 'US';

  const confirmLogout = () => {
    const performLogout = async () => {
      await disablePushNotificationsForCurrentUser().catch(() => undefined);
      const { error } = await supabase.auth.signOut();
      if (error) {
        Alert.alert('No se pudo cerrar sesion', error.message);
        return;
      }
      onLogout();
    };

    if (Platform.OS === 'web') {
      if (window.confirm('¿Quieres cerrar tu sesion?')) void performLogout();
      return;
    }

    Alert.alert('Cerrar sesion', '¿Quieres cerrar tu sesion?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Cerrar sesion',
        style: 'destructive',
        onPress: () => void performLogout(),
      },
    ]);
  };

  const chooseTheme = () => {
    const themeOptions: { text: string; mode: ThemeMode }[] = [
      { text: 'Claro', mode: 'light' },
      { text: 'Oscuro', mode: 'dark' },
      { text: 'Predeterminado del sistema', mode: 'system' },
    ];

    Alert.alert('Tema de la app', 'Selecciona cómo quieres ver StockFlow.', [
      ...themeOptions.map(({ text, mode: selectedMode }) => ({
        text: selectedMode === mode ? `${text} (actual)` : text,
        onPress: () => setMode(selectedMode),
      })),
      { text: 'Cancelar', style: 'cancel' },
    ]);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={[styles.title, { color: colors.text }]}>Perfil</Text>

        <View style={[styles.profileCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <Text style={[styles.name, { color: colors.text }]}>{profile?.nombre_completo ?? 'Usuario'}</Text>
          <Text style={[styles.email, { color: colors.mutedText }]}>{email}</Text>
          <View style={styles.roleBadge}>
            <Text style={styles.roleText}>{profile?.rol === 'admin' ? 'Administrador' : 'Bodeguero'}</Text>
          </View>
        </View>

        {isAdmin && (
          <>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Administración</Text>
            <View style={[styles.options, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Option
                icon="person-add-outline"
                title="Crear usuario"
                subtitle="Invitar administrador o bodeguero"
                color="#DBEAFE"
                onPress={() => setCreateUserVisible(true)}
              />
              <Option
                icon="people-outline"
                title="Administrar usuarios"
                subtitle="Desactivar otros administradores y bodegueros"
                color="#FEF3C7"
                onPress={() => {
                  setUsersVisible(true);
                  void loadManagedUsers();
                }}
              />
            </View>
          </>
        )}

        {pendingEmail ? (
          <TouchableOpacity
            style={styles.pendingEmailButton}
            onPress={() => setEmailOtpVisible(true)}
          >
            <Ionicons name="mail-unread-outline" size={19} color="#B45309" />
            <Text style={styles.pendingEmailText}>Confirmar correo nuevo</Text>
          </TouchableOpacity>
        ) : null}

        <Text style={[styles.sectionTitle, { color: colors.text }]}>Configuracion</Text>
        <View style={[styles.options, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Option
            icon="person-outline"
            title="Datos personales"
            subtitle="Nombre, correo y telefono"
            color="#DBEAFE"
            onPress={openPersonalData}
          />
          <Option
            icon="key-outline"
            title="Cambiar contraseña"
            subtitle="Actualiza la contraseña de acceso"
            color="#EDE9FE"
            onPress={() => setPasswordChangeVisible(true)}
          />
          {Platform.OS !== 'web' && (
            <Option
              icon="finger-print"
              title="Acceso biometrico"
              subtitle={
                biometricEnabled
                  ? `${biometryName}: activado`
                  : biometricOwnerEmail
                    ? `Vinculado a ${biometricOwnerEmail}`
                    : 'Desactivado'
              }
              color="#DCFCE7"
              onPress={toggleBiometric}
            />
          )}
          {Platform.OS !== 'web' && (
            <Option
              icon="notifications-outline"
              title="Notificaciones"
              subtitle={notificationsEnabled ? 'Alertas activadas' : 'Alertas desactivadas'}
              color="#FEF3C7"
              onPress={() => toggleNotifications(!notificationsEnabled)}
            />
          )}
          <Option
            icon="settings-outline"
            title="Tema y apariencia"
            subtitle={`Tema: ${mode === 'system' ? 'Sistema' : mode === 'light' ? 'Claro' : 'Oscuro'}`}
            color="#F3E8FF"
            onPress={chooseTheme}
          />
        </View>

        <TouchableOpacity
          style={[
            styles.logout,
            {
              backgroundColor: isDark ? '#3F1D24' : '#FFF7F7',
              borderColor: isDark ? '#7F1D1D' : '#FECACA',
            },
          ]}
          onPress={confirmLogout}
        >
          <Ionicons name="log-out-outline" size={21} color="#DC2626" />
          <Text style={styles.logoutText}>Cerrar sesion</Text>
        </TouchableOpacity>
      </ScrollView>

      <Modal
        visible={editVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setEditVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Datos personales</Text>
              <TouchableOpacity onPress={() => setEditVisible(false)}>
                <Ionicons name="close" size={24} color={colors.mutedText} />
              </TouchableOpacity>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
              showsVerticalScrollIndicator={false}
              style={styles.modalScroll}
              contentContainerStyle={styles.modalScrollContent}
            >
              <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Nombre completo</Text>
              <TextInput
                value={fullName}
                onChangeText={setFullName}
                style={[styles.modalInput, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]}
                placeholder="Nombre completo"
                placeholderTextColor={colors.mutedText}
              />

              <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Telefono</Text>
              <TextInput
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                style={[styles.modalInput, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]}
                placeholder="Numero de telefono"
                placeholderTextColor={colors.mutedText}
              />

              <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Correo</Text>
              <TextInput
                value={editedEmail}
                onChangeText={setEditedEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                style={[styles.modalInput, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]}
                placeholder="correo@ejemplo.com"
                placeholderTextColor={colors.mutedText}
              />
              <Text style={[styles.emailChangeHint, { color: colors.mutedText }]}>
                El nuevo correo se usara para iniciar sesion cuando confirmes el cambio.
              </Text>

              <TouchableOpacity
                style={[styles.modalSave, savingProfile && { opacity: 0.65 }]}
                onPress={savePersonalData}
                disabled={savingProfile}
              >
                <Text style={styles.modalSaveText}>{savingProfile ? 'Guardando...' : 'Guardar datos'}</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={emailOtpVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setEmailOtpVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Confirmar correo</Text>
              <TouchableOpacity onPress={() => setEmailOtpVisible(false)}>
                <Ionicons name="close" size={24} color={colors.mutedText} />
              </TouchableOpacity>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              style={styles.modalScroll}
              contentContainerStyle={styles.modalScrollContent}
            >
              <Text style={[styles.emailChangeHint, { color: colors.mutedText }]}>
                Ingresa el código de 8 dígitos que enviamos a {pendingEmail}.
              </Text>
              <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Código OTP</Text>
              <TextInput
                value={emailOtpCode}
                onChangeText={setEmailOtpCode}
                keyboardType="number-pad"
                autoComplete="one-time-code"
                maxLength={8}
                style={[styles.modalInput, styles.otpInput, {
                  backgroundColor: colors.inputBackground,
                  borderColor: colors.border,
                  color: colors.text,
                }]}
                placeholder="12345678"
                placeholderTextColor={colors.mutedText}
              />

              <TouchableOpacity
                style={[styles.modalSave, (verifyingEmail || resendingEmailCode) && { opacity: 0.65 }]}
                onPress={confirmEmailChange}
                disabled={verifyingEmail || resendingEmailCode}
              >
                <Text style={styles.modalSaveText}>
                  {verifyingEmail ? 'Verificando...' : 'Confirmar correo'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.emailOtpResend}
                onPress={resendEmailChangeCode}
                disabled={verifyingEmail || resendingEmailCode}
              >
                <Text style={styles.emailOtpResendText}>
                  {resendingEmailCode ? 'Reenviando...' : 'Reenviar código'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={biometricModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setBiometricModalVisible(false)}
      >
        <View
          style={[
            styles.biometricModalRoot,
            { paddingBottom: keyboardHeight },
          ]}
        >
          <View style={[styles.biometricModalCard, {
            backgroundColor: colors.surface,
            borderColor: colors.border,
          }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Vincular huella</Text>
              <TouchableOpacity onPress={() => setBiometricModalVisible(false)}>
                <Ionicons name="close" size={24} color={colors.mutedText} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Correo</Text>
            <TextInput
              value={email}
              editable={false}
              style={[styles.modalInput, { backgroundColor: colors.elevatedSurface, borderColor: colors.border, color: colors.mutedText }]}
            />

            <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Contrasena</Text>
            <TextInput
              value={biometricPassword}
              onChangeText={setBiometricPassword}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              style={[styles.modalInput, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]}
              placeholder="Ingresa tu contrasena"
              placeholderTextColor={colors.mutedText}
            />

            <TouchableOpacity
              style={styles.modalSave}
              onPress={saveBiometricLogin}
            >
              <Text style={styles.modalSaveText}>Guardar y activar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <Modal visible={usersVisible} transparent animationType="slide" onRequestClose={() => setUsersVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Administrar usuarios</Text>
              <TouchableOpacity onPress={() => setUsersVisible(false)} accessibilityRole="button" accessibilityLabel="Cerrar">
                <Ionicons name="close" size={24} color={colors.mutedText} />
              </TouchableOpacity>
            </View>
            <Text style={[styles.emailChangeHint, { color: colors.mutedText }]}>Desactivar quita el acceso y conserva el perfil y el historial de movimientos.</Text>
            {loadingUsers ? (
              <View style={styles.usersLoading}>
                <ActivityIndicator color="#2563EB" />
                <Text style={{ color: colors.mutedText, marginTop: 8 }}>Cargando usuarios...</Text>
              </View>
            ) : (
              <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                {managedUsers.map((user) => {
                  const isCurrentUser = user.id === profile?.id;
                  const isProtected = user.es_superusuario;
                  const roleLabel = user.rol === 'admin' ? 'Administrador' : 'Bodeguero';
                  return (
                    <View key={user.id} style={[styles.managedUserRow, { borderBottomColor: colors.border }]}>
                      <View style={styles.managedUserDetails}>
                        <Text style={[styles.managedUserName, { color: colors.text }]}>{user.nombre_completo}</Text>
                        <Text style={[styles.managedUserMeta, { color: colors.mutedText }]}>{user.email} · {roleLabel}</Text>
                        <Text style={[styles.managedUserMeta, { color: user.activo ? '#16A34A' : colors.mutedText }]}>
                          {isProtected ? 'Superusuario fijo' : user.activo ? 'Activo' : 'Desactivado'}
                        </Text>
                      </View>
                      {!isProtected && !isCurrentUser && user.activo && (
                        <TouchableOpacity
                          style={[styles.deactivateButton, deactivatingUserId === user.id && { opacity: 0.6 }]}
                          onPress={() => confirmDeactivateUser(user)}
                          disabled={deactivatingUserId !== null}
                          accessibilityRole="button"
                          accessibilityLabel={`Desactivar a ${user.nombre_completo}`}
                        >
                          <Text style={styles.deactivateButtonText}>{deactivatingUserId === user.id ? '...' : 'Desactivar'}</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  );
                })}
                {managedUsers.length === 0 && <Text style={[styles.emailChangeHint, { color: colors.mutedText }]}>No hay usuarios para mostrar.</Text>}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      <Modal visible={createUserVisible} transparent animationType="slide" onRequestClose={() => setCreateUserVisible(false)}>
        <KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Crear usuario</Text>
              <TouchableOpacity onPress={() => setCreateUserVisible(false)} accessibilityRole="button" accessibilityLabel="Cerrar">
                <Ionicons name="close" size={24} color={colors.mutedText} />
              </TouchableOpacity>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Rol *</Text>
              <TouchableOpacity
                style={[styles.modalInput, styles.modalRolePicker, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}
                onPress={() => setRolePickerVisible(true)}
              >
                <Text style={{ color: colors.text }}>{newUserRole === 'admin' ? 'Administrador' : 'Bodeguero'}</Text>
                <Ionicons name="chevron-down" size={18} color={colors.mutedText} />
              </TouchableOpacity>
              <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Nombre *</Text>
              <TextInput value={newUserName} onChangeText={setNewUserName} style={[styles.modalInput, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]} placeholder="Nombre" placeholderTextColor={colors.mutedText} />
              <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Apellido *</Text>
              <TextInput value={newUserSurname} onChangeText={setNewUserSurname} style={[styles.modalInput, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]} placeholder="Apellido" placeholderTextColor={colors.mutedText} />
              <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Número de celular *</Text>
              <TextInput value={newUserPhone} onChangeText={setNewUserPhone} keyboardType="phone-pad" style={[styles.modalInput, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]} placeholder="Número de celular" placeholderTextColor={colors.mutedText} />
              <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Correo electrónico *</Text>
              <TextInput value={newUserEmail} onChangeText={setNewUserEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} style={[styles.modalInput, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]} placeholder="correo@empresa.com" placeholderTextColor={colors.mutedText} />
              <TouchableOpacity style={[styles.modalSave, creatingUser && { opacity: 0.65 }]} onPress={createManagedUser} disabled={creatingUser}>
                <Text style={styles.modalSaveText}>{creatingUser ? 'Creando...' : 'Crear y enviar código'}</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <Modal visible={rolePickerVisible} transparent animationType="fade" onRequestClose={() => setRolePickerVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Seleccionar rol</Text>
            {(['admin', 'bodeguero'] as const).map((role) => (
              <TouchableOpacity key={role} style={[styles.roleChoice, { borderBottomColor: colors.border }]} onPress={() => { setNewUserRole(role); setRolePickerVisible(false); }}>
                <Text style={{ color: colors.text, fontWeight: '700' }}>{role === 'admin' ? 'Administrador' : 'Bodeguero'}</Text>
                {newUserRole === role && <Ionicons name="checkmark" size={20} color="#2563EB" />}
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>
      <Modal
        visible={passwordChangeVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!profile?.debe_cambiar_password) setPasswordChangeVisible(false);
        }}
      >
        <KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {profile?.debe_cambiar_password ? 'Activa tu cuenta' : 'Cambiar contraseña'}
              </Text>
              {!profile?.debe_cambiar_password && (
                <TouchableOpacity onPress={() => setPasswordChangeVisible(false)}>
                  <Ionicons name="close" size={24} color={colors.mutedText} />
                </TouchableOpacity>
              )}
            </View>
            {profile?.debe_cambiar_password && (
              <Text style={[styles.emailChangeHint, { color: colors.mutedText }]}>Ingresa una contraseña personal para terminar tu primer acceso.</Text>
            )}
            <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Nueva contraseña *</Text>
            <TextInput value={newPassword} onChangeText={setNewPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="new-password" style={[styles.modalInput, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]} placeholder="Mínimo 8 caracteres" placeholderTextColor={colors.mutedText} />
            <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Confirmar contraseña *</Text>
            <TextInput value={confirmNewPassword} onChangeText={setConfirmNewPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="new-password" style={[styles.modalInput, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]} placeholder="Repite la contraseña" placeholderTextColor={colors.mutedText} />
            <TouchableOpacity style={[styles.modalSave, savingPassword && { opacity: 0.65 }]} onPress={changePassword} disabled={savingPassword}>
              <Text style={styles.modalSaveText}>{savingPassword ? 'Guardando...' : 'Guardar contraseña'}</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F8FAFC' },
  container: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 30 },
  title: { color: '#0F172A', fontSize: 24, fontWeight: '900', marginBottom: 16 },
  profileCard: { height: 205, borderRadius: 20, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#EEF2F7', alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 76, height: 76, borderRadius: 38, backgroundColor: '#2563EB', justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  avatarText: { color: '#FFFFFF', fontSize: 22, fontWeight: '900' },
  name: { color: '#0F172A', fontSize: 18, fontWeight: '900' },
  email: { color: '#64748B', fontSize: 12, marginTop: 4 },
  roleBadge: { backgroundColor: '#EFF6FF', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5, marginTop: 10 },
  roleText: { color: '#2563EB', fontSize: 11, fontWeight: '800' },
  sectionTitle: { color: '#0F172A', fontSize: 16, fontWeight: '900', marginTop: 22, marginBottom: 10 },
  options: { borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#EEF2F7', overflow: 'hidden' },
  option: { height: 72, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  optionIcon: { width: 42, height: 42, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  optionText: { flex: 1, marginLeft: 12 },
  optionTitle: { color: '#1E293B', fontSize: 13, fontWeight: '800' },
  optionSubtitle: { color: '#94A3B8', fontSize: 11, marginTop: 3 },
  logout: { height: 52, borderRadius: 12, borderWidth: 1, borderColor: '#FECACA', backgroundColor: '#FFF7F7', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 18 },
  logoutText: { color: '#DC2626', fontSize: 14, fontWeight: '800' },
  pendingEmailButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12, marginTop: 12, borderRadius: 12, backgroundColor: '#FEF3C7' },
  pendingEmailText: { color: '#92400E', fontSize: 13, fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'flex-end' },
  modalScroll: { flexShrink: 1 },
  modalScrollContent: { paddingBottom: 8 },
  biometricModalRoot: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'flex-end' },
  biometricModalCard: { width: '100%', borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, padding: 20, paddingBottom: 34 },
  modalKeyboardView: { width: '100%' },
  modalCard: { maxHeight: '90%', borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, padding: 20, paddingBottom: 34 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 20, fontWeight: '900' },
  modalLabel: { fontSize: 13, fontWeight: '700', marginBottom: 8, marginTop: 8 },
  modalInput: { height: 52, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14 },
  modalRolePicker: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 12 },
  roleChoice: { height: 54, borderBottomWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  usersLoading: { paddingVertical: 28, alignItems: 'center' },
  managedUserRow: { minHeight: 78, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, paddingVertical: 10 },
  managedUserDetails: { flex: 1, paddingRight: 8 },
  managedUserName: { fontSize: 14, fontWeight: '800' },
  managedUserMeta: { fontSize: 11, marginTop: 3 },
  deactivateButton: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: '#FEF2F2' },
  deactivateButtonText: { color: '#B91C1C', fontSize: 11, fontWeight: '800' },
  otpInput: { fontSize: 20, fontWeight: '800', letterSpacing: 4, textAlign: 'center' },
  emailChangeHint: { fontSize: 12, lineHeight: 17, marginTop: 7 },
  modalSave: { height: 52, borderRadius: 12, backgroundColor: '#2563EB', justifyContent: 'center', alignItems: 'center', marginTop: 20 },
  modalSaveText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  emailOtpResend: { alignItems: 'center', paddingVertical: 14 },
  emailOtpResendText: { color: '#2563EB', fontSize: 14, fontWeight: '700' },
});
