import React, { useState } from 'react';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { Database, Wifi, WifiOff } from 'lucide-react';
import { auth, firebaseProjectId, googleProvider, setGoogleAccessToken } from '../../firebase/config';
import { BrandMark } from '../common/BrandMark';
import { GoogleSignInButton } from '../common/GoogleSignInButton';
import { OwnerAvatar } from '../common/OwnerAvatar';

interface LoginGateProps {
  connectionStatus: 'checking' | 'connected' | 'offline' | 'error';
  connectionError: string | null;
  onContinueOffline: () => void;
}

export const LoginGate: React.FC<LoginGateProps> = ({
  connectionStatus,
  connectionError,
  onContinueOffline,
}) => {
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        setGoogleAccessToken(credential.accessToken);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      setAuthError(msg);
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A2A66] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl bg-white rounded-2xl border border-[#D4AF37]/40 shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Brand Identity Panel */}
        <div className="md:col-span-5 bg-[#071E4A] text-white p-8 flex flex-col justify-between gap-6 border-b md:border-b-0 md:border-r border-[#D4AF37]/30">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <BrandMark size={44} />
              <div>
                <div className="font-display font-bold text-sm tracking-tight text-white">
                  IRFAN HUB ERP
                </div>
                <div className="text-[11px] text-[#D4AF37]">Islamic Microfinancing</div>
              </div>
            </div>

            <div className="pt-2 space-y-2">
              <h1 className="font-display font-bold text-xl leading-snug text-white">
                IRFAN EASY INSTALLMENT HUB &amp; ISLAMIC MICROFINANCING SYSTEM
              </h1>
              <p className="font-urdu text-lg text-[#F1D97A] pt-1">
                آسان اقساط۔۔۔ آسان زندگی
              </p>
              <p className="text-xs text-blue-200/80">
                LandaiShah Sardheri, Charsadda, Khyber Pakhtunkhwa, Pakistan · WhatsApp: 0320-9194969
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-4 border-t border-white/10">
            <OwnerAvatar className="w-14 h-14 rounded-xl object-cover object-top border border-[#D4AF37]/60 shrink-0" />
            <div className="text-xs">
              <div className="font-semibold text-white">Muhammad Irfan</div>
              <div className="text-blue-200/75">Owner &amp; Principal Officer</div>
            </div>
          </div>
        </div>

        {/* Sign-in Controls Panel */}
        <div className="md:col-span-7 p-8 sm:p-10 flex flex-col justify-center space-y-6">
          <div className="space-y-1.5">
            <h2 className="font-display font-bold text-xl text-[#0A2A66]">
              Admin &amp; Staff Sign In
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Sign in with your Google account to access Cloud Firestore across all ERP collections and connect <strong>Google Tasks</strong> (with your permission) to manage customer follow-ups and collection to-dos.
            </p>
          </div>

          {/* Live Firebase Verification Indicator */}
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#F4F6FA] border border-slate-200 text-xs">
            <span className="inline-flex items-center gap-2 font-medium text-slate-700">
              {connectionStatus === 'connected' ? (
                <Wifi className="w-4 h-4 text-[#0B7A3E]" />
              ) : (
                <WifiOff className="w-4 h-4 text-[#9A7B16]" />
              )}
              <span>
                {connectionStatus === 'checking' && 'Checking Firebase Firestore...'}
                {connectionStatus === 'connected' && `Firebase Reachable (${firebaseProjectId})`}
                {connectionStatus === 'offline' && 'Firebase Offline'}
                {connectionStatus === 'error' && 'Firebase Verification Error'}
              </span>
            </span>
            <Database className="w-4 h-4 text-[#0A2A66] shrink-0" />
          </div>

          {connectionError && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
              {connectionError}
            </div>
          )}

          {authError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {authError}
            </div>
          )}

          <div className="space-y-3">
            <GoogleSignInButton
              onClick={handleGoogleSignIn}
              disabled={signingIn}
              label={signingIn ? 'Opening Google Sign-In...' : 'Sign in with Google'}
              className="w-full py-3"
            />

            <button
              type="button"
              onClick={onContinueOffline}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Continue in Local Offline Mode (IndexedDB DEMO Data)
            </button>
          </div>

          <div className="pt-4 border-t border-slate-200 text-[11px] text-slate-500 space-y-1 leading-relaxed">
            <p>
              <strong>Admin Setup:</strong> Signing in with the verified Owner account grants full role administration to approve staff roles in Firestore.
            </p>
            <p>
              <strong>Email/Password Option:</strong> Google Sign-In is configured automatically. If you also want Email/Password login for staff, enable it inside Firebase Console &rarr; Authentication &rarr; Sign-in method.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
