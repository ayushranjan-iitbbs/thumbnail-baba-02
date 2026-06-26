'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { X, Loader2, Upload } from 'lucide-react';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import { updateProfile } from 'firebase/auth';
import { auth, db, storage } from '@/lib/firebase';
import { useAuthStore } from '@/stores/authStore';
import toast from 'react-hot-toast';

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
}

export default function ProfileModal({ onClose }: Props) {
  const { user, setUser } = useAuthStore();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [state, setState] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  useEffect(() => {
    if (user) {
      const fullName = user.displayName || '';
      const parts = fullName.trim().split(/\s+/);
      setFirstName(parts[0] || '');
      setLastName(parts.slice(1).join(' ') || '');
      setEmail(user.email || '');
      setPhone((user.phone || '').replace('+91', ''));
      setState(user.state || '');
      setPhotoPreview(user.photoURL || null);
    }
  }, [user]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handler);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  const handlePhotoSelect = (file: File) => {
    if (file.size > 10 * 1024 * 1024) return toast.error('Image too large (max 10MB)');
    if (!['image/png', 'image/jpeg', 'image/gif'].includes(file.type)) {
      return toast.error('Only PNG, JPEG, or GIF allowed');
    }
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleUploadPhoto = async () => {
    if (!photoFile || !user) return;
    setUploadingPhoto(true);
    try {
      const path = `avatars/${user.uid}-${Date.now()}-${photoFile.name}`;
      const ref = storageRef(storage, path);
      await uploadBytes(ref, photoFile);
      const url = await getDownloadURL(ref);

      await updateDoc(doc(db, 'users', user.uid), { photoURL: url, updatedAt: serverTimestamp() });
      if (auth.currentUser) await updateProfile(auth.currentUser, { photoURL: url }).catch(() => {});

      setUser({ ...user, photoURL: url });
      setPhotoFile(null);
      toast.success('Photo updated');
    } catch (e: any) {
      toast.error(e.message || 'Upload failed');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleUpdate = async () => {
    if (!user) return;
    if (!firstName.trim()) return toast.error('First name is required');
    setSaving(true);
    try {
      const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: fullName,
        email: email.trim() || null,
        state: state || null,
        updatedAt: serverTimestamp(),
      });
      if (auth.currentUser) await updateProfile(auth.currentUser, { displayName: fullName }).catch(() => {});

      setUser({
        ...user,
        displayName: fullName,
        email: email.trim() || null,
        state: state || null,
      });
      toast.success('Profile updated');
      onClose();
    } catch (e: any) {
      toast.error(e.message || 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async () => {
    if (!confirm('Are you sure? This will deactivate your account.')) return;
    toast.error('Account deactivation requires contacting support');
  };

  if (!user) return null;

  const initials = `${firstName[0] || ''}${lastName[0] || ''}`.toUpperCase() || (user.phone || 'U')[0].toUpperCase();

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        transition={{ duration: 0.2 }}
        className="relative bg-white rounded-3xl shadow-2xl w-full max-w-md flex flex-col"
        style={{ maxHeight: 'calc(100vh - 32px)' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Fixed Header with tabs */}
        {/* Fixed Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between flex-shrink-0 rounded-t-3xl bg-white">
          <h3 className="font-bold text-gray-900 text-lg">General</h3>
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/*
          SCROLLABLE BODY
          - flex-1 + min-h-0 makes flex children scroll properly
          - overscroll-contain prevents scroll chaining to background
          - WebKitOverflowScrolling for momentum scroll on iOS
          - custom scrollbar styling for desktop polish
        */}
        <div
          className="flex-1 overflow-y-auto overscroll-contain px-6 py-5 space-y-6"
          style={{
            scrollBehavior: 'smooth',
            WebkitOverflowScrolling: 'touch',
            minHeight: 0,
          }}
        >
          {/* Profile photo */}
          <div>
            <h4 className="font-semibold text-gray-900 text-sm mb-1">Profile photo</h4>
            <p className="text-gray-400 text-xs mb-3">We support PNGs, JPEGs and GIFs under 10MB</p>
            <div className="flex items-center gap-3 flex-wrap">
              <div className="w-20 h-20 rounded-full bg-gray-100 flex items-center justify-center overflow-hidden flex-shrink-0 border border-gray-200">
                {photoPreview
                  ? <img src={photoPreview} alt="" className="w-full h-full object-cover" />
                  : <span className="text-gray-400 font-bold text-2xl">{initials}</span>
                }
              </div>
              <label className="cursor-pointer">
                <span className="inline-flex items-center gap-2 border border-gray-200 hover:border-indigo-400 hover:bg-indigo-50/50 text-gray-700 font-medium px-4 py-2 rounded-xl text-sm transition-colors">
                  <Upload className="w-4 h-4" />
                  {photoFile ? 'Change photo' : 'Upload new picture'}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/gif"
                  className="hidden"
                  onChange={e => e.target.files?.[0] && handlePhotoSelect(e.target.files[0])}
                />
              </label>
              {photoFile && (
                <button
                  onClick={handleUploadPhoto}
                  disabled={uploadingPhoto}
                  className="text-white font-semibold px-4 py-2 rounded-xl text-sm transition-all disabled:opacity-50 flex items-center gap-1.5"
                  style={{ background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` }}
                >
                  {uploadingPhoto && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Save
                </button>
              )}
            </div>
          </div>

          <hr className="border-gray-100" />

          <div>
            <label className="block text-sm font-semibold text-gray-900 mb-1.5">First name</label>
            <input
              type="text" value={firstName} onChange={e => setFirstName(e.target.value)}
              className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-gray-700 text-sm outline-none focus:border-indigo-400 transition-colors"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-900 mb-1.5">State</label>
            <select
              value={state} onChange={e => setState(e.target.value)}
              className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-gray-700 text-sm outline-none focus:border-indigo-400 bg-white cursor-pointer appearance-none pr-10"
              style={{
                backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23999' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E\")",
                backgroundRepeat: 'no-repeat',
                backgroundPosition: 'right 12px center',
                backgroundSize: '16px',
              }}
            >
              <option value="">Select state</option>
              {INDIAN_STATES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-900 mb-1.5">Last name</label>
            <input
              type="text" value={lastName} onChange={e => setLastName(e.target.value)}
              className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-gray-700 text-sm outline-none focus:border-indigo-400 transition-colors"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-900 mb-1.5">Email</label>
            <div className="relative">
              <input
                type="email" value={email} onChange={e => setEmail(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-4 py-2.5 pr-20 text-gray-700 text-sm outline-none focus:border-indigo-400 transition-colors"
              />
              <button
                onClick={() => toast('Email verification coming soon')}
                className="absolute right-2 top-1/2 -translate-y-1/2 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors"
              >
                Verify
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-900 mb-1.5">Phone</label>
            <input
              type="text" value={phone} readOnly
              className="w-full border border-gray-200 bg-gray-50 rounded-xl px-4 py-2.5 text-gray-500 text-sm outline-none cursor-not-allowed"
            />
          </div>

          <hr className="border-gray-100" />

          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex-1 min-w-[160px]">
              <h4 className="font-semibold text-gray-900 text-sm mb-1">Deactivate account</h4>
              <p className="text-gray-400 text-xs">This will remove you from all workspaces</p>
            </div>
            <button
              onClick={handleDeactivate}
              className="flex-shrink-0 bg-red-50 hover:bg-red-100 text-red-600 font-semibold px-4 py-2 rounded-xl text-sm transition-colors whitespace-nowrap"
            >
              Deactivate account
            </button>
          </div>
        </div>

        {/* Fixed Footer */}
        <div className="px-6 py-4 border-t border-gray-100 flex justify-end bg-white flex-shrink-0 rounded-b-3xl">
          <button
            onClick={handleUpdate}
            disabled={saving}
            className="text-white font-semibold px-8 py-2.5 rounded-xl text-sm transition-all disabled:opacity-50 flex items-center gap-2"
            style={{ background: 'linear-gradient(135deg, #f97316, #ea580c)' }}
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            Update
          </button>
        </div>
      </motion.div>
    </div>
  );
}