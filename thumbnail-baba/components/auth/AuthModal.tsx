'use client';

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Eye, EyeOff, ArrowLeft, Loader2, ChevronDown } from 'lucide-react';
import {
  signInWithPhoneNumber, RecaptchaVerifier,
  signInWithEmailAndPassword,
  updateProfile, signOut,
  linkWithCredential, EmailAuthProvider,
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { CATEGORIES } from '@/lib/constants';
import toast from 'react-hot-toast';

type Tab = 'otp' | 'password';
type View = 'login' | 'register' | 'otp-verify-login' | 'otp-verify-register';

const INDIAN_STATES = [
  'Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chhattisgarh',
  'Goa','Gujarat','Haryana','Himachal Pradesh','Jharkhand','Karnataka',
  'Kerala','Madhya Pradesh','Maharashtra','Manipur','Meghalaya','Mizoram',
  'Nagaland','Odisha','Punjab','Rajasthan','Sikkim','Tamil Nadu','Telangana',
  'Tripura','Uttar Pradesh','Uttarakhand','West Bengal',
  'Delhi','Jammu & Kashmir','Ladakh',
];

const indigo = {
  dark: '#1e1b4b',
  mid: '#312e81',
  base: '#4338ca',
  light: '#6366f1',
};

interface Props {
  onClose: () => void;
  initialView?: 'login' | 'register';
}

function authErrorMessage(e: any): string {
  const code = e?.code || '';
  switch (code) {
    case 'auth/too-many-requests':         return 'Too many OTP attempts. Please wait an hour and try again.';
    case 'auth/invalid-phone-number':      return 'Please enter a valid phone number';
    case 'auth/missing-phone-number':      return 'Please enter your phone number';
    case 'auth/quota-exceeded':            return 'Daily SMS limit reached. Please try again tomorrow.';
    case 'auth/invalid-verification-code': return 'Wrong OTP. Please check and try again.';
    case 'auth/code-expired':              return 'OTP expired. Please request a new one.';
    case 'auth/invalid-app-credential':    return 'reCAPTCHA verification failed. Please refresh the page and try again.';
    case 'auth/captcha-check-failed':      return 'Security check failed. Please refresh and try again.';
    case 'auth/network-request-failed':    return 'Network error. Please check your connection.';
    case 'auth/user-disabled':             return 'This account has been disabled. Contact support.';
    case 'auth/operation-not-allowed':     return 'Phone sign-in is not enabled for this app. Contact support.';
    default:                               return e?.message?.replace('Firebase: ', '') || 'Something went wrong. Please try again.';
  }
}

/* Call the server-side check-phone endpoint. Uses Admin SDK on the server to
   bypass Firestore security rules, so we can check registration WITHOUT being
   signed in. Returns true if the number has a registered user doc. */
async function checkPhoneRegistered(phoneE164: string): Promise<boolean> {
  try {
    const res = await fetch('/api/auth/check-phone', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: phoneE164 }),
    });
    if (!res.ok) return true; // fail-open so a broken endpoint doesn't lock out users
    const data = await res.json();
    return data.registered !== false;
  } catch {
    return true; // network error → fail open
  }
}

export default function AuthModal({ onClose, initialView = 'login' }: Props) {
  const [view, setView] = useState<View>(initialView);
  const [tab, setTab] = useState<Tab>('otp');

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regShowPass, setRegShowPass] = useState(false);
  const [regState, setRegState] = useState('');
  const [regCategory, setRegCategory] = useState('');

  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [resendTimer, setResendTimer] = useState(0);
  const [confirmResult, setConfirmResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);
  const recaptchaRef = useRef<HTMLDivElement>(null);
  const recaptchaVerifier = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handler);
      document.body.style.overflow = '';
    };
  }, [onClose]);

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

  const resetOtpState = () => {
    setOtp(['', '', '', '', '', '']);
    setConfirmResult(null);
  };

  /* ========== LOGIN — Send OTP ==========
     Check registration FIRST. If the number isn't registered, redirect to the
     register tab immediately — don't waste SMS credits and don't confuse the
     user with an OTP they don't need. */
  const handleLoginSendOtp = async () => {
    const num = phone.replace(/\D/g, '');
    if (num.length < 10) return toast.error('Enter valid 10-digit phone number');
    const phoneE164 = `+91${num}`;

    setLoading(true);
    try {
      const isRegistered = await checkPhoneRegistered(phoneE164);
      if (!isRegistered) {
        toast.error('This number is not registered. Please register first.', { duration: 4000 });
        setRegPhone(phone);
        setView('register');
        setLoading(false);
        return;
      }

      initRecaptcha();
      const result = await signInWithPhoneNumber(auth, phoneE164, recaptchaVerifier.current!);
      setConfirmResult(result);
      setView('otp-verify-login');
      setResendTimer(60);
      toast.success('OTP sent!');
    } catch (e: any) {
      toast.error(authErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  /* ========== LOGIN — Verify OTP ==========
     Backstop check: even after pre-check, verify that the Firestore user doc
     exists. Defense in depth against the pre-check failing open. */
  const handleLoginVerifyOtp = async () => {
    const code = otp.join('');
    if (code.length !== 6) return toast.error('Enter complete OTP');
    setLoading(true);
    try {
      const phoneCred = await confirmResult.confirm(code);

      const userDocRef = doc(db, 'users', phoneCred.user.uid);
      const userDocSnap = await getDoc(userDocRef);

      if (!userDocSnap.exists()) {
        await signOut(auth);
        toast.error('This number is not registered. Please register first.', { duration: 5000 });
        setRegPhone(phone);
        setView('register');
        resetOtpState();
        setLoading(false);
        return;
      }

      toast.success('Welcome back! 🎉');
      onClose();
    } catch (e: any) {
      console.warn('[Auth] Login verify failed:', e?.code, e?.message);
      if (e?.code === 'auth/invalid-verification-code' || e?.code === 'auth/code-expired') {
        toast.error(authErrorMessage(e));
      } else {
        toast.error(e?.message || 'Could not log in. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  /* ========== LOGIN — Password ========== */
  const handlePasswordLogin = async () => {
    if (!phone || !password) return toast.error('Fill all fields');
    const num = phone.replace(/\D/g, '');
    if (num.length < 10) return toast.error('Enter valid phone number');

    setLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, `${num}@thumbnailbaba.app`, password);

      const userDocSnap = await getDoc(doc(db, 'users', cred.user.uid));
      if (!userDocSnap.exists()) {
        await signOut(auth);
        toast.error('This number is not registered. Please register first.', { duration: 5000 });
        setRegPhone(phone);
        setView('register');
        return;
      }

      toast.success('Welcome back!');
      onClose();
    } catch (e: any) {
      console.warn('[Auth] Password login failed:', e?.code, e?.message);
      if (e.code === 'auth/user-not-found' || e.code === 'auth/invalid-credential' || e.code === 'auth/invalid-login-credentials') {
        toast.error('This number is not registered. Please register first or use OTP login.', { duration: 5000 });
        setRegPhone(phone);
        setView('register');
        return;
      }
      if (e.code === 'auth/wrong-password') {
        toast.error('Incorrect password');
      } else if (e.code === 'auth/too-many-requests') {
        toast.error('Too many failed attempts. Try OTP login or wait a few minutes.');
        setTab('otp');
      } else {
        toast.error('Login failed. Please try again or use OTP login.');
      }
    } finally {
      setLoading(false);
    }
  };

  /* ========== REGISTER — Send OTP ==========
     Block sending OTP if the number is already registered — saves SMS cost
     and avoids confusing the user with an "already registered" error after
     they've completed the OTP. */
  const handleRegisterSendOtp = async () => {
    if (!regName.trim() || !regEmail.trim() || !regPhone.trim() || !regPassword || !regState) {
      return toast.error('Please fill all fields');
    }
    if (!regCategory) return toast.error('Please select a thumbnail category');
    if (regPassword.length < 6) return toast.error('Password must be at least 6 characters');
    const num = regPhone.replace(/\D/g, '');
    if (num.length < 10) return toast.error('Enter valid 10-digit phone number');
    const phoneE164 = `+91${num}`;

    setLoading(true);
    try {
      const isRegistered = await checkPhoneRegistered(phoneE164);
      if (isRegistered) {
        toast.error('This number is already registered. Please log in instead.', { duration: 4000 });
        setPhone(regPhone);
        setView('login');
        setLoading(false);
        return;
      }

      initRecaptcha();
      const result = await signInWithPhoneNumber(auth, phoneE164, recaptchaVerifier.current!);
      setConfirmResult(result);
      setView('otp-verify-register');
      setResendTimer(60);
      toast.success('OTP sent to verify your number');
    } catch (e: any) {
      toast.error(authErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  /* ========== REGISTER — Verify OTP & Create Account ========== */
  const handleRegisterVerifyOtp = async () => {
    const code = otp.join('');
    if (code.length !== 6) return toast.error('Enter complete OTP');
    setLoading(true);

    try {
      const phoneCred = await confirmResult.confirm(code);
      const num = regPhone.replace(/\D/g, '');
      const phoneE164 = `+91${num}`;
      const isAdmin = (process.env.NEXT_PUBLIC_ADMIN_PHONES || '')
        .split(',').map(p => p.trim()).includes(phoneE164);

      // Defense in depth: re-check Firestore after OTP confirms.
      const userRef = doc(db, 'users', phoneCred.user.uid);
      const existing = await getDoc(userRef);
      if (existing.exists()) {
        await signOut(auth);
        toast.error('This number is already registered. Please log in instead.', { duration: 5000 });
        setPhone(regPhone);
        setView('login');
        resetOtpState();
        setLoading(false);
        return;
      }

      await updateProfile(phoneCred.user, { displayName: regName }).catch(() => {});

      try {
        const emailCred = EmailAuthProvider.credential(`${num}@thumbnailbaba.app`, regPassword);
        await linkWithCredential(phoneCred.user, emailCred);
      } catch (linkErr: any) {
        console.warn('[Auth] Failed to link password credential:', linkErr);
        if (linkErr?.code === 'auth/email-already-in-use') {
          await signOut(auth);
          toast.error('This number is already registered. Please log in instead.', { duration: 5000 });
          setPhone(regPhone);
          setView('login');
          resetOtpState();
          setLoading(false);
          return;
        }
      }

      await setDoc(userRef, {
        uid: phoneCred.user.uid,
        displayName: regName,
        email: regEmail,
        phone: phoneE164,
        photoURL: null,
        coins: 20,
        plan: 'free',
        role: isAdmin ? 'admin' : 'user',
        state: regState,
        category: regCategory,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      toast.success('Account created! Welcome 🎉');
      onClose();
    } catch (e: any) {
      console.error(e);
      toast.error(authErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  /* ========== OTP input handlers ========== */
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

  const Logo = () => (
    <div className="flex justify-center mb-4">
      <div className="w-16 h-16 rounded-full overflow-hidden shadow-lg">
        <img src="/assets/logo.svg" alt="Thumbnail BABA" className="w-full h-full object-cover" />
      </div>
    </div>
  );

  const btnStyle = { background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` };
  const inputCls = "w-full border border-gray-200 rounded-2xl px-4 py-3 text-gray-700 text-sm outline-none placeholder-gray-400 bg-white transition-colors focus:border-indigo-400";

  return (
    <>
      <style>{`.auth-modal::-webkit-scrollbar { display: none; }`}</style>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />

        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          transition={{ duration: 0.2 }}
          className="auth-modal relative bg-white rounded-3xl shadow-2xl w-full max-w-sm max-h-[90vh]"
          style={{ overflow: 'auto', scrollbarWidth: 'none', msOverflowStyle: 'none' }}
          onClick={e => e.stopPropagation()}
        >
        <button onClick={onClose} className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors z-10">
          <X className="w-5 h-5" />
        </button>

        <div className="px-7 py-7">
          <AnimatePresence mode="wait">

            {/* ===== LOGIN ===== */}
            {view === 'login' && (
              <motion.div key="login" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
                <Logo />
                <h2 className="text-gray-900 font-bold text-xl text-center mb-1">Welcome To Thumbnail BABA</h2>
                <p className="text-gray-400 text-sm text-center mb-5">
                  {tab === 'otp' ? 'Please enter your phone number to login' : 'Please enter your credentials to login'}
                </p>

                <div className="flex rounded-2xl border border-gray-200 overflow-hidden mb-5">
                  <button
                    onClick={() => setTab('otp')}
                    className="flex-1 py-2.5 text-sm font-semibold transition-colors"
                    style={tab === 'otp' ? { background: indigo.dark, color: 'white' } : { background: 'white', color: '#6b7280' }}
                  >
                    Login with OTP
                  </button>
                  <button
                    onClick={() => setTab('password')}
                    className="flex-1 py-2.5 text-sm font-semibold transition-colors border-l border-gray-200"
                    style={tab === 'password' ? { background: indigo.dark, color: 'white' } : { background: 'white', color: '#6b7280' }}
                  >
                    Login with Password
                  </button>
                </div>

                {tab === 'otp' ? (
                  <div className="space-y-4">
                    <div className="flex items-center border border-gray-200 rounded-2xl overflow-hidden focus-within:border-indigo-400 transition-colors">
                      <div className="bg-gray-50 border-r border-gray-200 px-4 py-3 text-gray-600 text-sm font-semibold flex-shrink-0">+91</div>
                      <input
                        type="tel" value={phone}
                        onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        placeholder="Phone Number"
                        className="flex-1 px-4 py-3 text-gray-700 text-sm outline-none bg-white placeholder-gray-400"
                      />
                    </div>
                    <button
                      onClick={handleLoginSendOtp}
                      disabled={loading || phone.length < 10}
                      className="w-full flex items-center justify-center gap-2 text-white font-semibold py-3.5 rounded-2xl transition-all text-sm disabled:opacity-50"
                      style={btnStyle}
                    >
                      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                      Continue
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center border border-gray-200 rounded-2xl overflow-hidden focus-within:border-indigo-400 transition-colors">
                      <div className="bg-gray-50 border-r border-gray-200 px-4 py-3 text-gray-600 text-sm font-semibold flex-shrink-0">+91</div>
                      <input
                        type="tel" value={phone}
                        onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        placeholder="Phone Number"
                        className="flex-1 px-4 py-3 text-gray-700 text-sm outline-none bg-white placeholder-gray-400"
                      />
                    </div>
                    <div className="relative border border-gray-200 rounded-2xl overflow-hidden focus-within:border-indigo-400 transition-colors">
                      <input
                        type={showPass ? 'text' : 'password'} value={password}
                        onChange={e => setPassword(e.target.value)}
                        placeholder="Password"
                        className="w-full px-4 py-3 pr-11 text-gray-700 text-sm outline-none bg-white placeholder-gray-400"
                      />
                      <button type="button" onClick={() => setShowPass(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <button
                      onClick={handlePasswordLogin}
                      disabled={loading || !phone || !password}
                      className="w-full flex items-center justify-center gap-2 text-white font-semibold py-3.5 rounded-2xl transition-all text-sm disabled:opacity-50"
                      style={btnStyle}
                    >
                      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                      Sign In
                    </button>
                  </div>
                )}

                <p className="text-center text-gray-400 text-sm mt-5">
                  Don&apos;t have an account?{' '}
                  <button onClick={() => setView('register')} className="font-semibold hover:underline" style={{ color: indigo.base }}>
                    Register now
                  </button>
                </p>
              </motion.div>
            )}

            {/* ===== LOGIN OTP VERIFY ===== */}
            {view === 'otp-verify-login' && (
              <motion.div key="otp-login" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
                <Logo />
                <button onClick={() => setView('login')} className="flex items-center gap-1.5 text-gray-400 hover:text-gray-600 text-sm mb-4 transition-colors">
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
                <h2 className="text-gray-900 font-bold text-xl text-center mb-1">Verify OTP</h2>
                <p className="text-gray-400 text-sm text-center mb-6">
                  Code sent to <span className="text-gray-700 font-semibold">+91 {phone}</span>
                </p>
                <div className="flex gap-2 justify-center mb-6">
                  {otp.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={el => { otpRefs.current[idx] = el; }}
                      type="text" inputMode="numeric" maxLength={1} value={digit}
                      onChange={e => handleOtpChange(e.target.value, idx)}
                      onKeyDown={e => handleOtpKey(e, idx)}
                      className="w-11 h-12 text-center text-gray-900 font-bold text-lg border border-gray-200 rounded-xl outline-none transition-all"
                      onFocus={e => { e.target.style.borderColor = indigo.base; }}
                      onBlur={e => { e.target.style.borderColor = '#e5e7eb'; }}
                    />
                  ))}
                </div>
                <button
                  onClick={handleLoginVerifyOtp}
                  disabled={loading || otp.some(d => !d)}
                  className="w-full flex items-center justify-center gap-2 text-white font-semibold py-3.5 rounded-2xl text-sm disabled:opacity-50 mb-3"
                  style={btnStyle}
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  Verify & Login
                </button>
                <div className="text-center">
                  {resendTimer > 0
                    ? <p className="text-gray-400 text-sm">Resend in <span className="font-semibold text-gray-700">{resendTimer}s</span></p>
                    : <button onClick={handleLoginSendOtp} className="text-sm font-semibold hover:underline" style={{ color: indigo.base }}>Resend OTP</button>
                  }
                </div>
              </motion.div>
            )}

            {/* ===== REGISTER ===== */}
            {view === 'register' && (
              <motion.div key="register" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
                <Logo />
                <h2 className="text-gray-900 font-bold text-xl text-center mb-1">Create Account</h2>
                <p className="text-gray-400 text-sm text-center mb-5">Join us and get started with your journey</p>

                <div className="space-y-3">
                  <input type="text" value={regName} onChange={e => setRegName(e.target.value)} placeholder="Full Name" className={inputCls} />
                  <input type="email" value={regEmail} onChange={e => setRegEmail(e.target.value)} placeholder="Email" className={inputCls} />
                  <div className="flex items-center border border-gray-200 rounded-2xl overflow-hidden focus-within:border-indigo-400 transition-colors">
                    <div className="bg-gray-50 border-r border-gray-200 px-4 py-3 text-gray-600 text-sm font-semibold flex-shrink-0">+91</div>
                    <input
                      type="tel" value={regPhone}
                      onChange={e => setRegPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="Phone Number"
                      className="flex-1 px-4 py-3 text-gray-700 text-sm outline-none bg-white placeholder-gray-400"
                    />
                  </div>
                  <div className="relative border border-gray-200 rounded-2xl overflow-hidden focus-within:border-indigo-400 transition-colors">
                    <input
                      type={regShowPass ? 'text' : 'password'} value={regPassword}
                      onChange={e => setRegPassword(e.target.value)}
                      placeholder="Password (min 6 characters)"
                      className="w-full px-4 py-3 pr-11 text-gray-700 text-sm outline-none bg-white placeholder-gray-400"
                    />
                    <button type="button" onClick={() => setRegShowPass(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">
                      {regShowPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <div className="relative border border-gray-200 rounded-2xl overflow-hidden focus-within:border-indigo-400 transition-colors">
                    <select
                      value={regState} onChange={e => setRegState(e.target.value)}
                      className="w-full px-4 py-3 text-sm outline-none bg-white appearance-none cursor-pointer pr-10"
                      style={{ color: regState ? '#374151' : '#9ca3af' }}
                    >
                      <option value="" disabled>Select your state</option>
                      {INDIAN_STATES.map(s => <option key={s} value={s} style={{ color: '#374151' }}>{s}</option>)}
                    </select>
                    <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                  </div>

                  <div className="relative border border-gray-200 rounded-2xl overflow-hidden focus-within:border-indigo-400 transition-colors">
                    <select
                      value={regCategory} onChange={e => setRegCategory(e.target.value)}
                      className="w-full px-4 py-3 text-sm outline-none bg-white appearance-none cursor-pointer pr-10"
                      style={{ color: regCategory ? '#374151' : '#9ca3af' }}
                    >
                      <option value="" disabled>What type of thumbnails do you want to make?</option>
                      {CATEGORIES.map(c => <option key={c.id} value={c.id} style={{ color: '#374151' }}>{c.label}</option>)}
                    </select>
                    <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                  </div>

                  <button
                    onClick={handleRegisterSendOtp}
                    disabled={loading}
                    className="w-full flex items-center justify-center gap-2 text-white font-semibold py-3.5 rounded-2xl text-sm disabled:opacity-50"
                    style={btnStyle}
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    Register
                  </button>
                </div>

                <p className="text-center text-gray-400 text-sm mt-5">
                  Already have an account?{' '}
                  <button onClick={() => setView('login')} className="font-semibold hover:underline" style={{ color: indigo.base }}>
                    Login now
                  </button>
                </p>
              </motion.div>
            )}

            {/* ===== REGISTER OTP VERIFY ===== */}
            {view === 'otp-verify-register' && (
              <motion.div key="otp-reg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
                <Logo />
                <button onClick={() => setView('register')} className="flex items-center gap-1.5 text-gray-400 hover:text-gray-600 text-sm mb-4 transition-colors">
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
                <h2 className="text-gray-900 font-bold text-xl text-center mb-1">Verify Your Number</h2>
                <p className="text-gray-400 text-sm text-center mb-6">
                  Code sent to <span className="text-gray-700 font-semibold">+91 {regPhone}</span>
                </p>
                <div className="flex gap-2 justify-center mb-6">
                  {otp.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={el => { otpRefs.current[idx] = el; }}
                      type="text" inputMode="numeric" maxLength={1} value={digit}
                      onChange={e => handleOtpChange(e.target.value, idx)}
                      onKeyDown={e => handleOtpKey(e, idx)}
                      className="w-11 h-12 text-center text-gray-900 font-bold text-lg border border-gray-200 rounded-xl outline-none transition-all"
                      onFocus={e => { e.target.style.borderColor = indigo.base; }}
                      onBlur={e => { e.target.style.borderColor = '#e5e7eb'; }}
                    />
                  ))}
                </div>
                <button
                  onClick={handleRegisterVerifyOtp}
                  disabled={loading || otp.some(d => !d)}
                  className="w-full flex items-center justify-center gap-2 text-white font-semibold py-3.5 rounded-2xl text-sm disabled:opacity-50 mb-3"
                  style={btnStyle}
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  Verify & Create Account
                </button>
                <div className="text-center">
                  {resendTimer > 0
                    ? <p className="text-gray-400 text-sm">Resend in <span className="font-semibold text-gray-700">{resendTimer}s</span></p>
                    : <button onClick={handleRegisterSendOtp} className="text-sm font-semibold hover:underline" style={{ color: indigo.base }}>Resend OTP</button>
                  }
                </div>
              </motion.div>
            )}

          </AnimatePresence>
        </div>
        <div ref={recaptchaRef} />
      </motion.div>
    </div>
    </>
  );
}