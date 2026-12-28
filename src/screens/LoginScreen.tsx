import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  BackHandler,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as LocalAuthentication from 'expo-local-authentication';
import { useAppTheme } from '../theme/ThemeContext';
import { supabase } from '../lib/supabase';
import { getBiometricCredentials } from '../lib/biometricCredentials';

type Props = {
  onLogin: () => void;
};

export default function LoginScreen({ onLogin }: Props) {
  const { colors } = useAppTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingSuperUser, setCheckingSuperUser] = useState(true);
  const [superUserExists, setSuperUserExists] = useState(true);
  const [creatingSuperUser, setCreatingSuperUser] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [recoveringPassword, setRecoveringPassword] = useState(false);
  const [recoveryCodeSent, setRecoveryCodeSent] = useState(false);
  const [recoveryVerified, setRecoveryVerified] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [firstAccess, setFirstAccess] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const loginScrollRef = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    getBiometricCredentials().then((credentials) => {
      setBiometricEnabled(Boolean(credentials?.email && credentials?.password));
    });
  }, []);

  useEffect(() => {
    let mounted = true;

    const checkSuperUser = async () => {
      const rpcResult = await supabase.rpc('existe_superusuario');
      if (!rpcResult.error) {
        if (mounted) setSuperUserExists(rpcResult.data === true);
      } else if (mounted) {
        // Ante un fallo del servidor no se ofrece crear otro administrador.
        setSuperUserExists(true);
      }
      if (mounted) setCheckingSuperUser(false);
    };

    checkSuperUser();

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') checkSuperUser();
    });

    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  const beginPasswordRecovery = () => {
    setRecoveryCodeSent(false);
    setRecoveryVerified(false);
    setRecoveryCode('');
    setNewPassword('');
    setConfirmNewPassword('');
    setRecoveringPassword(true);
  };

  const clearPasswordRecovery = () => {
    setRecoveringPassword(false);
    setRecoveryCodeSent(false);
    setRecoveryVerified(false);
    setRecoveryCode('');
    setNewPassword('');
    setConfirmNewPassword('');
  };

  const cancelPasswordRecovery = async () => {
    if (recoveryVerified) {
      setLoading(true);
      const { error } = await supabase.auth.signOut();
      setLoading(false);

      if (error) {
        Alert.alert('No se pudo cancelar la recuperación', error.message);
        return;
      }
    }

    clearPasswordRecovery();
  };

  useEffect(() => {
    if (!firstAccess && !recoveringPassword) return;

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (loading) return true;

      if (firstAccess) {
        setFirstAccess(false);
        setInviteCode('');
      } else {
        void cancelPasswordRecovery();
      }
      return true;
    });

    return () => subscription.remove();
  }, [firstAccess, recoveringPassword, loading, recoveryVerified]);

  const sendRecoveryCode = async () => {
    if (!email.trim()) {
      Alert.alert('Correo requerido', 'Ingresa el correo de tu cuenta.');
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    setLoading(false);

    if (error) {
      Alert.alert('No se pudo enviar el código', error.message);
      return;
    }

    setRecoveryCodeSent(true);
    setRecoveryVerified(false);
  };

  const updatePasswordWithRecoveryCode = async () => {
    const code = recoveryCode.trim();
    if (!/^\d{8}$/.test(code)) {
      Alert.alert('Código incompleto', 'Ingresa los 8 dígitos del código enviado a tu correo.');
      return;
    }

    if (!newPassword || !confirmNewPassword) {
      Alert.alert('Datos requeridos', 'Completa ambas contraseñas.');
      return;
    }

    if (newPassword !== confirmNewPassword) {
      Alert.alert('Contraseñas diferentes', 'La nueva contraseña y su confirmación deben coincidir.');
      return;
    }

    setLoading(true);
    if (!recoveryVerified) {
      const verification = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: code,
        type: 'recovery',
      });

      if (verification.error) {
        setLoading(false);
        Alert.alert('Código inválido o vencido', verification.error.message);
        return;
      }

      setRecoveryVerified(true);
    }

    const passwordUpdate = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (passwordUpdate.error) {
      setLoading(false);
      Alert.alert('No se pudo cambiar la contraseña', passwordUpdate.error.message);
      return;
    }

    const signOut = await supabase.auth.signOut();
    setLoading(false);

    if (signOut.error) {
      Alert.alert(
        'Contraseña actualizada',
        `No se pudo cerrar la sesión automáticamente: ${signOut.error.message}`,
        [{ text: 'Continuar', onPress: onLogin }],
      );
      return;
    }

    setPassword('');
    clearPasswordRecovery();
    Alert.alert('Contraseña actualizada', 'Ya puedes iniciar sesión con tu nueva contraseña.');
  };

  const login = async () => {
    if (!email.trim()) {
      Alert.alert('Datos requeridos', 'Ingresa tu correo electronico.');
      return;
    }
    if (!password) {
      Alert.alert('Datos requeridos', 'Ingresa tu contrasena.');
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      setLoading(false);
      if (error.message.toLowerCase().includes('email not confirmed')) {
        Alert.alert(
          'Correo sin confirmar',
          'Confirma el correo en Supabase o desactiva la confirmacion de email.',
          [
            { text: 'Cancelar', style: 'cancel' },
            {
              text: 'Reenviar correo',
              onPress: async () => {
                const resend = await supabase.auth.resend({
                  type: 'signup',
                  email: email.trim(),
                });

                if (resend.error) {
                  Alert.alert('No se pudo reenviar', resend.error.message);
                } else {
                  Alert.alert('Correo enviado', 'Revisa tu bandeja de entrada.');
                }
              },
            },
          ],
        );
      } else {
        Alert.alert('No se pudo iniciar sesion', error.message);
      }
      return;
    }

    const superUserCheck = await supabase.rpc('existe_superusuario');
    if (!superUserCheck.error && superUserCheck.data === false) {
      await supabase.rpc('crear_superusuario_inicial');
    }

    setLoading(false);
    onLogin();
  };

  const verifyInvitationCode = async () => {
    if (!email.trim() || !/^\d{6,8}$/.test(inviteCode.trim())) {
      Alert.alert('Código incompleto', 'Ingresa el correo invitado y el código temporal recibido.');
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: inviteCode.trim(),
      type: 'invite',
    });
    setLoading(false);
    if (error) {
      Alert.alert('Código inválido o vencido', error.message);
      return;
    }
    onLogin();
  };

  const unlockWithBiometry = async () => {
    const compatible = await LocalAuthentication.hasHardwareAsync();
    const enrolled = await LocalAuthentication.isEnrolledAsync();

    if (!compatible || !enrolled) {
      Alert.alert(
        'Desbloqueo no disponible',
        'Configura una huella o reconocimiento facial en tu dispositivo.',
      );
      return;
    }

    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Desbloquear StockFlow',
      cancelLabel: 'Cancelar',
      disableDeviceFallback: false,
    });

    if (!result.success) return;

    setLoading(true);
    const credentials = await getBiometricCredentials();

    if (!credentials) {
      setLoading(false);
      Alert.alert(
        'Credenciales no disponibles',
        'Inicia sesion una vez con correo y contrasena.',
      );
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: credentials.email,
      password: credentials.password,
    });
    setLoading(false);

    if (error) {
      Alert.alert('No se pudo iniciar sesion', error.message);
      return;
    }

    onLogin();
  };

  const createSuperUser = async () => {
    if (!fullName.trim()) {
      Alert.alert('Datos requeridos', 'Ingresa tu nombre completo.');
      return;
    }
    if (!email.trim() || !password) {
      Alert.alert('Datos requeridos', 'Ingresa tu correo y contrasena.');
      return;
    }
    if (password !== confirmPassword) {
      Alert.alert('Contrasenas diferentes', 'La contrasena y su confirmacion deben coincidir.');
      return;
    }

    setLoading(true);
    const signUp = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          nombre_completo: fullName.trim(),
        },
      },
    });

    let session = signUp.data.session;

    if (signUp.error) {
      if (signUp.error.message.toLowerCase().includes('already')) {
        const signIn = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        session = signIn.data.session;

        if (signIn.error) {
          setLoading(false);
          Alert.alert('No se pudo iniciar la cuenta existente', signIn.error.message);
          return;
        }
      } else {
        setLoading(false);
        Alert.alert('No se pudo crear la cuenta', signUp.error.message);
        return;
      }
    }

    if (session) {
      const promoted = await supabase.rpc('crear_superusuario_inicial');
      setLoading(false);

      if (promoted.error) {
        Alert.alert('No se pudo crear el super usuario', promoted.error.message);
        return;
      }

      await new Promise((resolve) => setTimeout(resolve, 300));
      const verification = await supabase.rpc('existe_superusuario');
      setSuperUserExists(verification.error ? true : verification.data === true);
      setCreatingSuperUser(false);
      onLogin();
    } else {
      setLoading(false);
      Alert.alert('Inicio de sesion requerido', 'El super usuario fue creado, inicia sesion normalmente.');
      setCreatingSuperUser(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}
      >
        <ScrollView
          ref={loginScrollRef}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          automaticallyAdjustKeyboardInsets
        >
          <View style={styles.brand}>
            <View style={styles.logo}>
              <Image
                source={require('../../assets/stockflow-mark.png')}
                style={styles.logoImage}
                accessibilityLabel="StockFlow"
              />
            </View>
            <Text style={[styles.title, { color: colors.text }]}>StockFlow</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>Gestion inteligente de almacenes</Text>
          </View>

          <View style={[styles.form, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {firstAccess ? (
            <>
              <Text style={[styles.label, { color: colors.text }]}>Primer acceso</Text>
              <Text style={[styles.recoveryDescription, { color: colors.mutedText }]}>Escribe el correo donde recibiste la invitación y el código temporal para activar tu cuenta.</Text>
              <Text style={[styles.label, { color: colors.secondaryText }]}>Correo electrónico</Text>
              <View style={[styles.inputRow, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}>
                <Ionicons name="mail-outline" size={20} color="#94A3B8" />
                <TextInput value={email} onChangeText={setEmail} style={[styles.input, { color: colors.text }]} placeholder="nombre@empresa.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} placeholderTextColor="#A8B2C1" />
              </View>
              <Text style={[styles.label, { color: colors.secondaryText }]}>Código temporal</Text>
              <View style={[styles.inputRow, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}>
                <Ionicons name="key-outline" size={20} color="#94A3B8" />
                <TextInput value={inviteCode} onChangeText={setInviteCode} style={[styles.input, { color: colors.text }]} placeholder="Código del correo" keyboardType="number-pad" autoComplete="one-time-code" maxLength={8} placeholderTextColor="#A8B2C1" />
              </View>
              <TouchableOpacity style={[styles.loginButton, loading && { opacity: 0.65 }]} onPress={verifyInvitationCode} disabled={loading}>
                <Text style={styles.loginText}>{loading ? 'Verificando...' : 'Verificar código'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.recoveryLink} onPress={() => setFirstAccess(false)} disabled={loading}>
                <Text style={styles.recoveryLinkText}>Volver al inicio de sesión</Text>
              </TouchableOpacity>
            </>
          ) : recoveringPassword ? (
            <>
              <Text style={[styles.label, { color: colors.text }]}>Restablecer contraseña</Text>
              <Text style={[styles.recoveryDescription, { color: colors.mutedText }]}>
                {recoveryCodeSent
                  ? recoveryVerified
                    ? 'Código verificado. Ingresa y confirma tu nueva contraseña.'
                    : 'Si el correo está registrado, recibirás un código de 6 dígitos. Revisa también el correo no deseado.'
                  : 'Ingresa el correo asociado a tu cuenta y te enviaremos un código.'}
              </Text>

              {!recoveryCodeSent ? (
                <>
                  <Text style={[styles.label, { color: colors.secondaryText }]}>Correo electrónico</Text>
                  <View style={[styles.inputRow, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}>
                    <Ionicons name="mail-outline" size={20} color="#94A3B8" />
                    <TextInput
                      value={email}
                      onChangeText={setEmail}
                      onFocus={() => loginScrollRef.current?.scrollToEnd({ animated: true })}
                      style={[styles.input, { color: colors.text }]}
                      placeholder="nombre@empresa.com"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="email"
                      placeholderTextColor="#A8B2C1"
                    />
                  </View>
                  <TouchableOpacity
                    style={[styles.loginButton, loading && { opacity: 0.65 }]}
                    onPress={sendRecoveryCode}
                    disabled={loading}
                  >
                    <Text style={styles.loginText}>{loading ? 'Enviando...' : 'Enviar código'}</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <Text style={[styles.label, { color: colors.secondaryText }]}>Correo</Text>
                  <Text style={[styles.recoveryEmail, { color: colors.text }]}>{email.trim()}</Text>
                  {!recoveryVerified && (
                    <TouchableOpacity
                      style={styles.recoveryLink}
                      onPress={() => {
                        setRecoveryCodeSent(false);
                        setRecoveryCode('');
                      }}
                      disabled={loading}
                    >
                      <Text style={styles.recoveryLinkText}>Cambiar correo</Text>
                    </TouchableOpacity>
                  )}

                  <Text style={[styles.label, { color: colors.secondaryText }]}>Código de recuperación</Text>
                  <View style={[styles.inputRow, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}>
                    <Ionicons name="key-outline" size={20} color="#94A3B8" />
                    <TextInput
                      value={recoveryCode}
                      onChangeText={setRecoveryCode}
                      onFocus={() => loginScrollRef.current?.scrollToEnd({ animated: true })}
                      style={[styles.input, { color: colors.text }]}
                      placeholder="Código de 8 dígitos"
                      keyboardType="number-pad"
                      autoCapitalize="none"
                      autoComplete="one-time-code"
                      maxLength={8}
                      placeholderTextColor="#A8B2C1"
                    />
                  </View>

                  <Text style={[styles.label, { color: colors.secondaryText }]}>Nueva contraseña</Text>
                  <View style={[styles.inputRow, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}>
                    <Ionicons name="lock-closed-outline" size={20} color="#94A3B8" />
                    <TextInput
                      value={newPassword}
                      onChangeText={setNewPassword}
                      onFocus={() => loginScrollRef.current?.scrollToEnd({ animated: true })}
                      style={[styles.input, { color: colors.text }]}
                      placeholder="Nueva contraseña"
                      secureTextEntry
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="new-password"
                      placeholderTextColor="#A8B2C1"
                    />
                  </View>

                  <Text style={[styles.label, { color: colors.secondaryText }]}>Confirmar contraseña</Text>
                  <View style={[styles.inputRow, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}>
                    <Ionicons name="lock-closed-outline" size={20} color="#94A3B8" />
                    <TextInput
                      value={confirmNewPassword}
                      onChangeText={setConfirmNewPassword}
                      onFocus={() => loginScrollRef.current?.scrollToEnd({ animated: true })}
                      style={[styles.input, { color: colors.text }]}
                      placeholder="Repite la nueva contraseña"
                      secureTextEntry
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="new-password"
                      placeholderTextColor="#A8B2C1"
                    />
                  </View>

                  <TouchableOpacity
                    style={[styles.loginButton, loading && { opacity: 0.65 }]}
                    onPress={updatePasswordWithRecoveryCode}
                    disabled={loading}
                  >
                    <Text style={styles.loginText}>{loading ? 'Verificando...' : 'Cambiar contraseña'}</Text>
                  </TouchableOpacity>
                </>
              )}

              <TouchableOpacity
                style={styles.recoveryLink}
                onPress={cancelPasswordRecovery}
                disabled={loading}
              >
                <Text style={styles.recoveryLinkText}>Volver al inicio de sesión</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
          {checkingSuperUser ? (
            <Text style={[styles.label, { color: colors.secondaryText, textAlign: 'center' }]}>
              Comprobando configuracion...
            </Text>
          ) : !superUserExists ? (
            <>
              <Text style={{ color: '#B45309', backgroundColor: '#FEF3C7', padding: 12, borderRadius: 10, fontSize: 13, textAlign: 'center', marginBottom: 12 }}>
                No existe super usuario. Necesita crear uno.
              </Text>
              <TouchableOpacity
                style={[styles.loginButton, { marginBottom: 8 }]}
                onPress={() => setCreatingSuperUser(true)}
              >
                <Text style={styles.loginText}>Crear super usuario</Text>
              </TouchableOpacity>
            </>
          ) : null}

          {creatingSuperUser && (
            <>
              <Text style={[styles.label, { color: colors.secondaryText }]}>Nombre completo</Text>
              <View style={[styles.inputRow, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}>
                <Ionicons name="person-outline" size={20} color="#94A3B8" />
                <TextInput
                  value={fullName}
                  onChangeText={setFullName}
                  onFocus={() => loginScrollRef.current?.scrollToEnd({ animated: true })}
                  style={[styles.input, { color: colors.text }]}
                  placeholder="Tu nombre"
                  placeholderTextColor="#A8B2C1"
                />
              </View>
            </>
          )}
          {superUserExists || creatingSuperUser ? (
            <>
          <Text style={[styles.label, { color: colors.secondaryText }]}>Correo electronico</Text>
          <View style={[styles.inputRow, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}>
            <Ionicons name="mail-outline" size={20} color="#94A3B8" />
            <TextInput
              value={email}
              onChangeText={setEmail}
              onFocus={() => loginScrollRef.current?.scrollToEnd({ animated: true })}
              style={[styles.input, { color: colors.text }]}
              placeholder="nombre@empresa.com"
              keyboardType="email-address"
              autoCapitalize="none"
              placeholderTextColor="#A8B2C1"
            />
          </View>

          <Text style={[styles.label, { color: colors.secondaryText }]}>Contrasena</Text>
          <View style={[styles.inputRow, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}>
            <Ionicons name="lock-closed-outline" size={20} color="#94A3B8" />
            <TextInput
              value={password}
              onChangeText={setPassword}
              onFocus={() => loginScrollRef.current?.scrollToEnd({ animated: true })}
              style={[styles.input, { color: colors.text }]}
              placeholder="Ingresa tu contrasena"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              placeholderTextColor="#A8B2C1"
            />
            <TouchableOpacity onPress={() => setShowPassword((value) => !value)}>
              <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color="#94A3B8" />
            </TouchableOpacity>
          </View>

          {creatingSuperUser && (
            <>
              <Text style={[styles.label, { color: colors.secondaryText }]}>Confirmar contrasena</Text>
              <View style={[styles.inputRow, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}>
                <Ionicons name="lock-closed-outline" size={20} color="#94A3B8" />
                <TextInput
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  onFocus={() => loginScrollRef.current?.scrollToEnd({ animated: true })}
                  style={[styles.input, { color: colors.text }]}
                  placeholder="Repite tu contrasena"
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholderTextColor="#A8B2C1"
                />
              </View>
            </>
          )}

          <TouchableOpacity
            style={[styles.loginButton, loading && { opacity: 0.65 }]}
            onPress={creatingSuperUser ? createSuperUser : login}
            activeOpacity={0.85}
            disabled={loading}
          >
            <Text style={styles.loginText}>
              {loading ? 'Procesando...' : creatingSuperUser ? 'Crear super usuario' : 'Iniciar sesion'}
            </Text>
          </TouchableOpacity>

          {biometricEnabled && (
            <TouchableOpacity
              style={styles.biometricButton}
              onPress={unlockWithBiometry}
              activeOpacity={0.85}
            >
              <Ionicons name="finger-print" size={24} color="#2563EB" />
              <Text style={styles.biometricText}>Usar huella o rostro</Text>
            </TouchableOpacity>
          )}

          {!creatingSuperUser && (
            <>
              <TouchableOpacity style={styles.recoveryLink} onPress={() => setFirstAccess(true)}>
                <Text style={styles.recoveryLinkText}>¿Tienes un código de invitación?</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.recoveryLink} onPress={beginPasswordRecovery}>
                <Text style={styles.recoveryLinkText}>¿Olvidaste tu contraseña?</Text>
              </TouchableOpacity>
            </>
          )}

            </>
          ) : null}
            </>
          )}
        </View>

        <Text style={[styles.footer, { color: colors.mutedText }]}>StockFlow v1.0.0</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F8FAFC' },
  container: { flex: 1, paddingHorizontal: 24 },
  scrollContent: { flexGrow: 1, justifyContent: 'center', paddingVertical: 24, paddingBottom: 40 },
  brand: { alignItems: 'center', marginBottom: 24 },
  logo: { width: 68, height: 68, borderRadius: 20, backgroundColor: '#121952', justifyContent: 'center', alignItems: 'center', marginBottom: 14, shadowColor: '#121952', shadowOpacity: 0.25, shadowRadius: 12, elevation: 8 },
  logoImage: { width: 58, height: 58 },
  title: { fontSize: 30, fontWeight: '800', color: '#0F172A' },
  subtitle: { fontSize: 14, color: '#64748B', marginTop: 5 },
  form: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20, borderWidth: 1, borderColor: '#EEF2F7' },
  label: { color: '#334155', fontSize: 13, fontWeight: '700', marginBottom: 8, marginTop: 4 },
  inputRow: { height: 52, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#F8FAFC', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, marginBottom: 16 },
  input: { flex: 1, height: '100%', marginHorizontal: 10, color: '#0F172A', fontSize: 15 },
  loginButton: { height: 52, borderRadius: 12, backgroundColor: '#2563EB', justifyContent: 'center', alignItems: 'center', marginTop: 4 },
  loginText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  recoveryDescription: { fontSize: 13, lineHeight: 19, marginBottom: 12, textAlign: 'center' },
  recoveryEmail: { fontSize: 15, marginBottom: 8 },
  recoveryLink: { alignItems: 'center', paddingVertical: 12 },
  recoveryLinkText: { color: '#2563EB', fontSize: 14, fontWeight: '700' },
  biometricButton: { height: 52, borderRadius: 12, borderWidth: 1, borderColor: '#BFDBFE', backgroundColor: '#EFF6FF', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, marginTop: 12 },
  biometricText: { color: '#2563EB', fontSize: 15, fontWeight: '800' },
  footer: { textAlign: 'center', color: '#94A3B8', fontSize: 12, marginTop: 24 },
});
