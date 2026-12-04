import React, { createContext, useContext, useState, useEffect } from 'react';
import { signInWithPopup, signOut as fbSignOut, onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from '../firebase/config';
import { UserProfile, UserRole } from '../types';
import { INITIAL_USERS } from '../constants/initialData';
import { CarromDbService } from '../firebase/db';

interface AuthContextType {
  currentUser: UserProfile | null;
  fbUser: User | null;
  isCloudAuthenticated: boolean;
  authError: string | null;
  clearAuthError: () => void;
  currentRole: UserRole;
  switchRole: (role: UserRole) => void;
  switchPersona: (uid: string) => void;
  signInWithGoogle: () => Promise<void>;
  signInDemo: (role: UserRole) => void;
  signOut: () => Promise<void>;
  updateProfile: (updates: Partial<UserProfile>) => void;
  allPersonas: UserProfile[];
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    const saved = localStorage.getItem('carromhero_current_user');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        // Fallback
      }
    }
    return INITIAL_USERS[0];
  });
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    CarromDbService.init();

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFbUser(user);
      if (user) {
        setAuthError(null);
        const isBootstrappedAdmin = user.email === 'dgogoi56@gmail.com' && user.emailVerified;

        // Seed initial collections in Firestore now that user is authenticated
        CarromDbService.seedForAuthenticatedUser(user.uid, isBootstrappedAdmin);

        let resolvedProfile: UserProfile | null = null;
        try {
          const userSnap = await getDoc(doc(db, 'users', user.uid));
          if (userSnap.exists()) {
            resolvedProfile = userSnap.data() as UserProfile;
          }
        } catch (e) {
          console.warn('Could not fetch Firestore user profile:', e);
        }

        if (!resolvedProfile) {
          const existingUsers = CarromDbService.getUsers();
          const matchedDemo = existingUsers.find((u) => u.uid === user.uid || u.email === user.email);

          resolvedProfile = {
            uid: user.uid,
            email: user.email || 'user@carromhero.com',
            displayName: user.displayName || matchedDemo?.displayName || 'Carrom Player',
            photoURL:
              user.photoURL ||
              matchedDemo?.photoURL ||
              'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=400&q=80',
            role: isBootstrappedAdmin ? 'superadmin' : 'player',
            city: matchedDemo?.city || '',
            state: matchedDemo?.state || '',
            club: matchedDemo?.club || '',
            association: matchedDemo?.association || '',
            createdAt: new Date().toISOString(),
            isVerified: isBootstrappedAdmin,
            stats: matchedDemo?.stats || {
              tournamentsPlayed: 0,
              matchesWon: 0,
              matchesLost: 0,
              winRate: 0,
              whiteSlams: 0,
              blackSlams: 0,
              points: 1000,
              currentRank: 25,
              tier: 'local',
              titlesWon: 0,
              runnerUp: 0
            }
          };

          await CarromDbService.updateUser(resolvedProfile).catch((err) => {
            console.warn('Initial user profile write notice:', err);
          });
        }

        setCurrentUser(resolvedProfile);
        localStorage.setItem('carromhero_current_user', JSON.stringify(resolvedProfile));
      }
    });

    return () => unsubscribe();
  }, []);

  const switchRole = (newRole: UserRole) => {
    if (!currentUser) return;
    const updated = { ...currentUser, role: newRole };
    setCurrentUser(updated);
    localStorage.setItem('carromhero_current_user', JSON.stringify(updated));
  };

  const switchPersona = (uid: string) => {
    const target = INITIAL_USERS.find((u) => u.uid === uid);
    if (target) {
      // Keep Firebase UID if authenticated so cloud writes continue to match auth.uid
      const resolved = fbUser ? { ...target, uid: fbUser.uid } : target;
      setCurrentUser(resolved);
      localStorage.setItem('carromhero_current_user', JSON.stringify(resolved));
    }
  };

  const signInDemo = (role: UserRole) => {
    const persona = INITIAL_USERS.find((u) => u.role === role) || INITIAL_USERS[0];
    setCurrentUser(persona);
    localStorage.setItem('carromhero_current_user', JSON.stringify(persona));
  };

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Google sign-in failed or was cancelled.';
      console.warn('Google sign-in error:', msg);
      setAuthError(msg);
    }
  };

  const signOut = async () => {
    try {
      await fbSignOut(auth);
    } catch {
      // Ignore
    }
    setFbUser(null);
    setCurrentUser(INITIAL_USERS[0]);
    localStorage.removeItem('carromhero_current_user');
  };

  const updateProfile = (updates: Partial<UserProfile>) => {
    if (!currentUser) return;
    const updated = { ...currentUser, ...updates };
    setCurrentUser(updated);
    localStorage.setItem('carromhero_current_user', JSON.stringify(updated));
    CarromDbService.updateUser(updated).catch((err) => {
      console.warn('Profile sync notice:', err);
    });
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        fbUser,
        isCloudAuthenticated: !!fbUser,
        authError,
        clearAuthError: () => setAuthError(null),
        currentRole: currentUser?.role || 'player',
        switchRole,
        switchPersona,
        signInWithGoogle,
        signInDemo,
        signOut,
        updateProfile,
        allPersonas: INITIAL_USERS
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
