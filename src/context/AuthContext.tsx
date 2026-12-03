import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  User,
  UserCredential
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc
} from 'firebase/firestore';
import { auth, db } from '../firebase/config';

export type UserRole = 'ADMIN1' | 'ADMIN2' | 'CLIENTE';

export interface UserProfile {
  uid: string;
  nombre: string;
  apellido?: string;
  run: string;
  correo: string;
  rol: UserRole;
}

interface AuthContextType {
  user: User | null;
  userData: UserProfile | null;
  role: UserRole | null;
  loading: boolean;
  register: (
    email: string,
    password: string,
    nombre: string,
    run: string,
    rol?: UserRole
  ) => Promise<UserCredential>;
  login: (email: string, password: string) => Promise<UserCredential>;
  logout: () => Promise<void>;
}

const SESSION_DOC_KEY = 'nika_active_session_id';
const SESSION_START_KEY = 'nika_active_session_start';

const normalizeRole = (raw?: string | null): UserRole => {
  const upper = String(raw || 'CLIENTE').toUpperCase();
  if (upper === 'ADMIN1' || upper === 'ADMIN') return 'ADMIN1';
  if (upper === 'ADMIN2' || upper === 'VENDEDOR') return 'ADMIN2';
  return 'CLIENTE';
};

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export const useAuth = (): AuthContextType => useContext(AuthContext);

export function AuthProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [user, setUser] = useState<User | null>(null);
  const [userData, setUserData] = useState<UserProfile | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const activeSessionIdRef = useRef<string | null>(null);
  const sessionStartMsRef = useRef<number | null>(null);

  const finalizeCurrentSession = async (): Promise<void> => {
    const sessionId =
      activeSessionIdRef.current || sessionStorage.getItem(SESSION_DOC_KEY);
    if (!sessionId) return;

    const startRaw =
      sessionStartMsRef.current ??
      Number(sessionStorage.getItem(SESSION_START_KEY) || 0);
    const durationSeconds =
      startRaw > 0 ? Math.max(0, Math.floor((Date.now() - startRaw) / 1000)) : 0;

    activeSessionIdRef.current = null;
    sessionStartMsRef.current = null;
    sessionStorage.removeItem(SESSION_DOC_KEY);
    sessionStorage.removeItem(SESSION_START_KEY);

    try {
      await updateDoc(doc(db, 'sesiones_usuarios', sessionId), {
        salidaAt: serverTimestamp(),
        duracionSegundos: durationSeconds
      });
    } catch (err) {
      console.error('Error cerrando sesión en sesiones_usuarios:', err);
    }
  };

  const register = async (
    email: string,
    password: string,
    nombre: string,
    run: string,
    rol: UserRole = 'CLIENTE'
  ): Promise<UserCredential> => {
    const cleanEmail = email.trim().toLowerCase();
    const assignedRole = normalizeRole(rol);
    const userCredential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    const uid = userCredential.user.uid;

    const profile: UserProfile = {
      uid,
      nombre: nombre.trim(),
      run: run.trim().toUpperCase(),
      correo: cleanEmail,
      rol: assignedRole
    };

    await setDoc(doc(db, 'usuarios', uid), profile);

    setUserData(profile);
    setRole(assignedRole);
    return userCredential;
  };

  const login = (email: string, password: string): Promise<UserCredential> => {
    return signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
  };

  const logout = async (): Promise<void> => {
    await finalizeCurrentSession();
    setRole(null);
    setUserData(null);
    await signOut(auth);
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);

      if (currentUser) {
        let resolvedProfile: UserProfile = {
          uid: currentUser.uid,
          nombre: currentUser.email?.split('@')[0] || 'Usuario',
          run: '',
          correo: currentUser.email || '',
          rol: 'CLIENTE'
        };

        try {
          const docRef = doc(db, 'usuarios', currentUser.uid);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            const raw = docSnap.data() as Partial<UserProfile>;
            resolvedProfile = {
              uid: currentUser.uid,
              nombre: raw.nombre || currentUser.email?.split('@')[0] || 'Usuario',
              apellido: raw.apellido || '',
              run: raw.run || '',
              correo: raw.correo || currentUser.email || '',
              rol: normalizeRole(raw.rol)
            };
          }
        } catch (err) {
          console.error('Error leyendo perfil de usuario:', err);
        }

        setUserData(resolvedProfile);
        setRole(resolvedProfile.rol);

        // Crear registro de ingreso si aún no hay uno activo en esta pestaña
        if (!activeSessionIdRef.current && !sessionStorage.getItem(SESSION_DOC_KEY)) {
          const nowMs = Date.now();
          sessionStartMsRef.current = nowMs;
          sessionStorage.setItem(SESSION_START_KEY, String(nowMs));

          try {
            const sessionDoc = await addDoc(collection(db, 'sesiones_usuarios'), {
              uid: currentUser.uid,
              nombre: resolvedProfile.nombre,
              correo: resolvedProfile.correo,
              rol: resolvedProfile.rol,
              entradaAt: serverTimestamp(),
              salidaAt: null,
              duracionSegundos: 0
            });
            activeSessionIdRef.current = sessionDoc.id;
            sessionStorage.setItem(SESSION_DOC_KEY, sessionDoc.id);
          } catch (err) {
            console.error('Error registrando ingreso en sesiones_usuarios:', err);
          }
        }
      } else {
        await finalizeCurrentSession();
        setUserData(null);
        setRole(null);
      }

      setLoading(false);
    });

    const handlePageHide = () => {
      const sessionId =
        activeSessionIdRef.current || sessionStorage.getItem(SESSION_DOC_KEY);
      const startRaw =
        sessionStartMsRef.current ??
        Number(sessionStorage.getItem(SESSION_START_KEY) || 0);
      if (sessionId && startRaw > 0) {
        const durationSeconds = Math.max(0, Math.floor((Date.now() - startRaw) / 1000));
        updateDoc(doc(db, 'sesiones_usuarios', sessionId), {
          duracionSegundos: durationSeconds
        }).catch(() => {});
      }
    };

    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      unsubscribe();
    };
  }, []);

  const value: AuthContextType = {
    user,
    userData,
    role,
    register,
    login,
    logout,
    loading
  };

  return (
    <AuthContext.Provider value={value}>
      {!loading ? children : null}
    </AuthContext.Provider>
  );
}