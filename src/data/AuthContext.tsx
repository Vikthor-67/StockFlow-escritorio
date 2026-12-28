import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';

export type UserProfile = {
  id: string;
  nombre_completo: string;
  rol: 'admin' | 'empleado' | 'bodeguero';
  activo: boolean;
  debe_cambiar_password?: boolean;
  telefono?: string | null;
};

type AuthContextValue = {
  profile: UserProfile | null;
  loading: boolean;
  isAdmin: boolean;
  isBodeguero: boolean;
  refreshProfile: () => Promise<UserProfile | null>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    setLoading(true);
    let sessionData: Awaited<ReturnType<typeof supabase.auth.getSession>> | null = null;
    try {
      sessionData = await supabase.auth.getSession();
    } catch {
      setProfile(null);
      setLoading(false);
      return null;
    }
    const userId = sessionData.data?.session?.user.id;

    if (!userId) {
      setProfile(null);
      setLoading(false);
      return null;
    }

    const { data, error } = await supabase
      .from('perfiles')
      .select('id, nombre_completo, rol, activo, telefono, debe_cambiar_password')
      .eq('id', userId)
      .single();

    if (error || !data) {
      const metadataName =
        sessionData.data?.session?.user.user_metadata?.nombre_completo;
      setProfile({
        id: userId,
        nombre_completo: typeof metadataName === 'string'
          ? metadataName
          : 'Usuario',
        rol: 'empleado',
        activo: true,
      });
      setLoading(false);
      return null;
    }

    if (!data.activo) {
      setProfile(null);
      setLoading(false);
      await supabase.auth.signOut();
      return null;
    }

    const nextProfile: UserProfile = data;
    setProfile(nextProfile);
    setLoading(false);
    return nextProfile;
  }, []);

  useEffect(() => {
    refreshProfile();

    const { data } = supabase.auth.onAuthStateChange(() => {
      refreshProfile();
    });

    return () => data.subscription.unsubscribe();
  }, [refreshProfile]);

  const value = useMemo(
    () => ({
      profile,
      loading,
      isAdmin: profile?.rol === 'admin',
      isBodeguero: profile?.rol === 'bodeguero' || profile?.rol === 'empleado',
      refreshProfile,
    }),
    [profile, loading, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthProfile() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuthProfile must be used inside AuthProvider');
  return context;
}
