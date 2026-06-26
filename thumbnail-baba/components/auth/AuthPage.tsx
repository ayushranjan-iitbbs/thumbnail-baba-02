'use client';

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Eye, EyeOff, ArrowLeft, Loader2, X } from 'lucide-react';
import Link from 'next/link';
import {
  signInWithPhoneNumber, RecaptchaVerifier,
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signInWithPopup, GoogleAuthProvider, signOut,
} from 'firebase/auth';
import { auth, db } from '@/lib/firebase';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { CATEGORIES } from '@/lib/constants';
import toast from 'react-hot-toast';

type Tab = 'otp' | 'password';
type Step = 'form' | 'verify' | 'category';

interface Props { type: 'login' | 'signup'; }

export default function AuthPage({ type }: Props) {
  const [tab, setTab] = useState<Tab>('otp');
  const [step, setStep] = useState<Step>('form');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);
  const [confirmResult, setConfirmResult] = useState<any>(null);
  const [selectedCategory, setSelectedCategory] = useState('');
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);
  const recaptchaRef = useRef<HTMLDivElement>(null);
  const recaptchaVerifier = useRef<RecaptchaVerifier | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (resendTimer > 0) {
      const t = setTimeout(() => setResendTimer(v => v - 1), 1000);
      return () => clearTimeout(t);
    }
  }, [resendTimer]);

  const initRecaptcha = () => {
    if (!recaptchaVerifier.current && recaptchaRef.current) {
      recaptchaVerifier.current = new RecaptchaVerifier(auth, recaptchaRef.current, { size: 'invisible' });
    }
  };

  /* Save the chosen category onto the (already-authenticated) user doc,
     then go to dashboard. Used only on signup. */
  const saveCategoryAndRedirect = async () => {
    try {
      const user = auth.currentUser;
      if (user && selectedCategory) {
        await updateDoc(doc(db, 'users', user.uid), {
          preferredCategory: selectedCategory,
          updatedAt: serverTimestamp(),
        });
      }
      router.push('/dashboard');
    } catch (e) {
      console.warn('Error saving category:', e);
      router.push('/dashboard');
    }
  };
  /* Server-side registration check via Admin SDK — works without being signed in. */
async function checkPhoneRegistered(phoneE164: string): Promise<boolean> {
  try {
    const res = await fetch('/api/auth/check-phone', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: phoneE164 }),
    });
    if (!res.ok) return true;          // fail-open so a broken endpoint never locks out real users
    const data = await res.json();
    return data.registered !== false;  // only an explicit `false` means "not registered"
  } catch {
    return true;                       // network error → fail open
  }
}

  /* ============== OTP SEND ==============
     No Firestore pre-check. Send the OTP unconditionally; we'll handle the
     "is this user registered?" question after they verify, when auth is
     established and Firestore reads are permitted. */
  const handleSendOtp = async () => {
  const num = phone.replace(/\D/g, '');
  if (num.length < 10) return toast.error('Enter valid 10-digit phone number');
  const phoneE164 = `+91${num}`;

  setLoading(true);
  try {
    const isRegistered = await checkPhoneRegistered(phoneE164);

    if (type === 'login' && !isRegistered) {
      toast.error('This number is not registered. Please sign up first.');
      router.push('/auth/signup');
      return;                          // ← no OTP sent
    }
    if (type === 'signup' && isRegistered) {
      toast.error('This number is already registered. Please log in instead.');
      router.push('/auth/login');
      return;                          // ← no OTP sent
    }

    initRecaptcha();
    const result = await signInWithPhoneNumber(auth, phoneE164, recaptchaVerifier.current!);
    setConfirmResult(result);
    setStep('verify');
    setResendTimer(60);
    toast.success('OTP sent!');
  } catch (e: any) {
    toast.error(e.message || 'Failed to send OTP');
  } finally {
    setLoading(false);
  }
};

  /* ============== OTP VERIFY ==============
     After Firebase signs them in via phone, look up the user doc:
     - Login flow:  if NO doc → not registered, sign out + push to signup
                    if doc    → log them in
     - Signup flow: if doc EXISTS → already registered, sign out + push to login
                    if NO doc    → bootstrap a fresh user doc and continue */
  const handleVerifyOtp = async () => {
    const code = otp.join('');
    if (code.length !== 6) return toast.error('Enter complete OTP');
    setLoading(true);
    try {
      const phoneCred = await confirmResult.confirm(code);
      const phoneE164 = `+91${phone.replace(/\D/g, '')}`;

      const userRef = doc(db, 'users', phoneCred.user.uid);
      const userSnap = await getDoc(userRef);

      if (type === 'login') {
        if (!userSnap.exists()) {
          await signOut(auth);
          toast.error('This number is not registered. Please sign up first.');
          router.push('/auth/signup');
          return;
        }
        toast.success('Welcome back!');
        router.push('/dashboard');
        return;
      }

      // Signup flow
      if (userSnap.exists()) {
        await signOut(auth);
        toast.error('This number is already registered. Please log in instead.');
        router.push('/auth/login');
        return;
      }

      // Brand new user — create the user doc, then prompt for category
      await setDoc(userRef, {
        uid: phoneCred.user.uid,
        phone: phoneE164,
        displayName: null,
        email: null,
        photoURL: null,
        coins: 20,
        plan: 'free',
        role: 'user',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      toast.success('Welcome!');
      setStep('category');
    } catch {
      toast.error('Invalid OTP');
    } finally { setLoading(false); }
  };

  /* ============== EMAIL/PASSWORD AUTH ============== */
  const handleEmailAuth = async () => {
    if (!email || !password) return toast.error('Fill all fields');
    setLoading(true);
    try {
      if (type === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        // Bootstrap user doc
        await setDoc(doc(db, 'users', cred.user.uid), {
          uid: cred.user.uid,
          email,
          phone: null,
          displayName: null,
          photoURL: null,
          coins: 20,
          plan: 'free',
          role: 'user',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        toast.success('Account created!');
        setStep('category');
      } else {
        const cred = await signInWithEmailAndPassword(auth, email, password);
        const userSnap = await getDoc(doc(db, 'users', cred.user.uid));
        if (!userSnap.exists()) {
          await signOut(auth);
          toast.error('This account is not registered. Please sign up first.');
          router.push('/auth/signup');
          return;
        }
        toast.success('Welcome!');
        router.push('/dashboard');
      }
    } catch (e: any) {
      const code = e?.code || '';
      if (type === 'login' && (code === 'auth/user-not-found' || code === 'auth/invalid-credential' || code === 'auth/invalid-login-credentials')) {
        toast.error('This account is not registered. Please sign up first.');
        router.push('/auth/signup');
        return;
      }
      if (type === 'signup' && code === 'auth/email-already-in-use') {
        toast.error('This email is already registered. Please log in instead.');
        router.push('/auth/login');
        return;
      }
      toast.error(e.message?.replace('Firebase: ', '').replace(/\(.*\)/, '').trim() || 'Auth failed');
    } finally { setLoading(false); }
  };

  /* ============== GOOGLE OAUTH ============== */
  const handleGoogle = async () => {
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, new GoogleAuthProvider());
      const userRef = doc(db, 'users', cred.user.uid);
      const userSnap = await getDoc(userRef);

      if (type === 'login') {
        if (!userSnap.exists()) {
          await signOut(auth);
          toast.error('This Google account is not registered. Please sign up first.');
          router.push('/auth/signup');
          return;
        }
        toast.success('Welcome back!');
        router.push('/dashboard');
        return;
      }

      // Signup flow
      if (userSnap.exists()) {
        await signOut(auth);
        toast.error('This Google account is already registered. Please log in instead.');
        router.push('/auth/login');
        return;
      }
 
      await setDoc(userRef, {
        uid: cred.user.uid,
        email: cred.user.email,
        phone: cred.user.phoneNumber,
        displayName: cred.user.displayName,
        photoURL: cred.user.photoURL,
        coins: 20,
        plan: 'free',
        role: 'user',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      toast.success('Welcome!');
      setStep('category');
    } catch (e: any) {
      toast.error(e.message || 'Google sign-in failed');
    } finally { setLoading(false); }
  };

  const handleOtpChange = (val: string, idx: number) => {
    const v = val.replace(/\D/g, '');
    const next = [...otp];
    next[idx] = v.slice(-1);
    setOtp(next);
    if (v && idx < 5) otpRefs.current[idx + 1]?.focus();
  };

  const handleOtpKey = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'Backspace' && !otp[idx] && idx > 0) otpRefs.current[idx - 1]?.focus();
  };

  return (
    <div className="min-h-screen bg-gray-100/80 flex items-center justify-center px-4 py-12"
      style={{
        backgroundImage: 'radial-gradient(circle at 20% 50%, rgba(22,163,74,0.08) 0%, transparent 50%), radial-gradient(circle at 80% 20%, rgba(249,115,22,0.06) 0%, transparent 50%)',
      }}
    >
      <div className="w-full max-w-sm">
        <div className="bg-white rounded-3xl shadow-2xl overflow-hidden relative">
          <Link href="/" className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors z-10">
            <X className="w-5 h-5" />
          </Link>

          <div className="px-8 pt-8 pb-8">
            <div className="flex justify-center mb-4">
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-green-600 to-teal-500 flex items-center justify-center shadow-lg">
                <svg viewBox="0 0 24 24" className="w-9 h-9" fill="none">
                  <rect x="2" y="5" width="16" height="11" rx="2.5" fill="white" fillOpacity="0.25"/>
                  <rect x="4" y="7" width="12" height="7" rx="1.5" fill="white" fillOpacity="0.9"/>
                  <circle cx="17" cy="17" r="4" fill="rgba(255,255,255,0.3)"/>
                  <path d="M15.5 17l1 1 2.5-2" stroke="white" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </div>
            </div>

            <AnimatePresence mode="wait">
              {step === 'form' ? (
                <motion.div key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <h2 className="text-gray-900 font-bold text-xl text-center mb-1">
                    Welcome To Thumbnail BABA
                  </h2>
                  <p className="text-gray-400 text-sm text-center mb-6">
                    {tab === 'otp' ? 'Please enter your phone number to login' : 'Please enter your credentials to login'}
                  </p>

                  <div className="flex rounded-2xl border border-gray-200 overflow-hidden mb-5">
                    <button
                      onClick={() => setTab('otp')}
                      className={`flex-1 py-2.5 text-sm font-semibold transition-colors ${tab === 'otp' ? 'bg-gray-900 text-white' : 'bg-white text-gray-500 hover:text-gray-700'}`}
                    >
                      Login with OTP
                    </button>
                    <button
                      onClick={() => setTab('password')}
                      className={`flex-1 py-2.5 text-sm font-semibold transition-colors ${tab === 'password' ? 'bg-gray-900 text-white border border-gray-900 rounded-xl' : 'bg-white text-gray-500 hover:text-gray-700'}`}
                    >
                      Login with Password
                    </button>
                  </div>

                  {tab === 'otp' ? (
                    <div className="space-y-4">
                      <div className="flex items-center border border-gray-200 rounded-2xl overflow-hidden focus-within:border-green-500 transition-colors">
                        <div className="bg-gray-50 border-r border-gray-200 px-4 py-3 text-gray-500 text-sm font-semibold flex-shrink-0">+91</div>
                        <input
                          type="tel"
                          value={phone}
                          onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                          placeholder="Phone Number"
                          className="flex-1 px-4 py-3 text-gray-700 text-sm outline-none bg-white placeholder-gray-400"
                        />
                      </div>
                      <button
                        onClick={handleSendOtp}
                        disabled={loading || phone.length < 10}
                        className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-green-700 to-green-600 hover:from-green-800 hover:to-green-700 disabled:opacity-50 text-white font-semibold py-3.5 rounded-2xl transition-all text-sm"
                      >
                        {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                        Continue
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center border border-gray-200 rounded-2xl overflow-hidden focus-within:border-green-500 transition-colors">
                        <div className="bg-gray-50 border-r border-gray-200 px-4 py-3 text-gray-500 text-sm font-semibold flex-shrink-0">+91</div>
                        <input
                          type="tel"
                          value={phone}
                          onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                          placeholder="Phone Number"
                          className="flex-1 px-4 py-3 text-gray-700 text-sm outline-none bg-white placeholder-gray-400"
                        />
                      </div>
                      <div className="relative border border-gray-200 rounded-2xl overflow-hidden focus-within:border-green-500 transition-colors">
                        <input
                          type={showPass ? 'text' : 'password'}
                          value={password}
                          onChange={e => setPassword(e.target.value)}
                          placeholder="Password"
                          className="w-full px-4 py-3 pr-11 text-gray-700 text-sm outline-none bg-white placeholder-gray-400"
                        />
                        <button type="button" onClick={() => setShowPass(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">
                          {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <button
                        onClick={handleEmailAuth}
                        disabled={loading || !phone || !password}
                        className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-green-700 to-green-600 hover:from-green-800 hover:to-green-700 disabled:opacity-50 text-white font-semibold py-3.5 rounded-2xl transition-all text-sm"
                      >
                        {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                        Sign In
                      </button>
                    </div>
                  )}

                  <div className="flex items-center gap-3 my-4">
                    <div className="flex-1 h-px bg-gray-200" />
                    <span className="text-gray-400 text-xs">OR</span>
                    <div className="flex-1 h-px bg-gray-200" />
                  </div>

                  <button
                    onClick={handleGoogle}
                    disabled={loading}
                    className="w-full flex items-center justify-center gap-2.5 border border-gray-200 hover:border-gray-300 hover:bg-gray-50 text-gray-700 font-medium py-3 rounded-2xl transition-all text-sm"
                  >
                    <svg viewBox="0 0 24 24" className="w-4 h-4">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                    </svg>
                    Continue with Google
                  </button>

                  <p className="text-center text-gray-400 text-sm mt-5">
                    Don&apos;t have an account?{' '}
                    <Link href={type === 'login' ? '/auth/signup' : '/auth/login'} className="text-green-600 font-semibold hover:underline">
                      {type === 'login' ? 'Register now' : 'Login'}
                    </Link>
                  </p>
                </motion.div>
              ) : step === 'verify' ? (
                <motion.div key="otp" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <button onClick={() => setStep('form')} className="flex items-center gap-1.5 text-gray-400 hover:text-gray-600 text-sm mb-5 transition-colors">
                    <ArrowLeft className="w-4 h-4" /> Back
                  </button>
                  <h2 className="text-gray-900 font-bold text-xl text-center mb-1">Verify OTP</h2>
                  <p className="text-gray-400 text-sm text-center mb-6">
                    Enter the 6-digit code sent to <span className="text-gray-700 font-medium">+91 {phone}</span>
                  </p>
                  <div className="flex gap-2.5 justify-center mb-6">
                    {otp.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={el => { otpRefs.current[idx] = el; }}
                        type="text" inputMode="numeric" maxLength={1}
                        value={digit}
                        onChange={e => handleOtpChange(e.target.value, idx)}
                        onKeyDown={e => handleOtpKey(e, idx)}
                        className="w-11 h-12 text-center text-gray-900 font-bold text-lg border border-gray-200 rounded-xl outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100 transition-all"
                      />
                    ))}
                  </div>
                  <button
                    onClick={handleVerifyOtp}
                    disabled={loading || otp.some(d => !d)}
                    className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-green-700 to-green-600 disabled:opacity-50 text-white font-semibold py-3.5 rounded-2xl transition-all text-sm mb-4"
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    Verify & Continue
                  </button>
                  <div className="text-center">
                    {resendTimer > 0
                      ? <p className="text-gray-400 text-sm">Resend in <span className="text-gray-700 font-medium">{resendTimer}s</span></p>
                      : <button onClick={handleSendOtp} className="text-green-600 text-sm font-semibold hover:underline">Resend OTP</button>
                    }
                  </div>
                </motion.div>
              ) : (
                <motion.div key="category" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <button onClick={() => setStep('form')} className="flex items-center gap-1.5 text-gray-400 hover:text-gray-600 text-sm mb-5 transition-colors">
                    <ArrowLeft className="w-4 h-4" /> Back
                  </button>
                  <h2 className="text-gray-900 font-bold text-xl text-center mb-1">What type of thumbnail do you want to make?</h2>
                  <p className="text-gray-400 text-sm text-center mb-6">Select your preferred category to get personalized templates</p>

                  <div className="grid grid-cols-3 gap-2.5 mb-6 max-h-64 overflow-y-auto">
                    {CATEGORIES.map(cat => (
                      <button
                        key={cat.id}
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`p-3 rounded-lg text-center transition-all text-xs font-medium ${
                          selectedCategory === cat.id
                            ? 'bg-green-100 border-2 border-green-600 text-green-900'
                            : 'bg-gray-50 border border-gray-200 text-gray-700 hover:border-green-300 hover:bg-green-50'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  <button
                    onClick={saveCategoryAndRedirect}
                    disabled={loading || !selectedCategory}
                    className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-green-700 to-green-600 hover:from-green-800 hover:to-green-700 disabled:opacity-50 text-white font-semibold py-3.5 rounded-2xl transition-all text-sm mb-3"
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    Get Started
                  </button>

                  <button
                    onClick={saveCategoryAndRedirect}
                    className="w-full text-gray-600 font-medium py-2 rounded-lg hover:bg-gray-50 transition-colors text-sm"
                  >
                    Skip for now
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
            <div ref={recaptchaRef} />
          </div>
        </div>
      </div>
    </div>
  );
}
