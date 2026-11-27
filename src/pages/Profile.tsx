import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  User, Facebook, Phone, ShieldCheck, LogOut, Edit3, X, 
  CheckCircle, BellRing, ExternalLink, MessageCircle,
  Camera, ChevronRight, Mail, Hash, MessageSquare, Award, Sun, Moon, Sparkles, Palette, AlertCircle, Search, Shield, Zap
} from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { UserProfile } from '@/src/hooks/useAuth';
import { auth } from '@/src/lib/firebase';
import {
  subscribeToUserProfile,
  saveUserProfileToDb,
  updateUserProfileInDb,
  getSavedUserRole,
  setCachedUserProfile
} from '@/src/lib/userDbManager';
import {
  FC_MOBILE_CLUBS,
  CLUB_LEAGUE_FILTERS,
  getClubByCode,
  getClubLogoUrl
} from '@/src/lib/fcClubs';
import {
  FC_PUBLISHER_LEAGUES,
  LEAGUE_REGION_FILTERS
} from '@/src/lib/fcLeagues';
import { signOut } from 'firebase/auth';
import { useI18n } from '@/src/lib/i18n';
import { useTheme } from '@/src/lib/theme';
import { requestPushNotificationToken } from '@/src/lib/fcm';
import { sendTestPhoneNotification } from '@/src/lib/notifications';
import { motion } from 'framer-motion';
import { APP_VERSION } from '@/src/lib/constants';

interface ProfileProps {
  user: any;
  profile: UserProfile | null;
  onOpenSetupProfile?: () => void;
}

export const ProfilePage = ({ user, profile: initialProfile, onOpenSetupProfile }: ProfileProps) => {
  const { t } = useI18n();
  const { theme, isDark, setTheme } = useTheme();
  const [profile, setProfile] = useState<UserProfile | null>(initialProfile);
  const [isEditing, setIsEditing] = useState(false);
  const [isClubModalOpen, setIsClubModalOpen] = useState(false);
  const [clubSearchQuery, setClubSearchQuery] = useState('');
  const [selectedLeagueFilter, setSelectedLeagueFilter] = useState<string>('ALL');
  const [isSavingClub, setIsSavingClub] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [uidHint, setUidHint] = useState('');
  const [ovrHint, setOvrHint] = useState('');
  const [editData, setEditData] = useState({
    inGameName: '',
    inGameUID: '',
    ovr: '',
    clubId: '',
    fbUrl: '',
    messengerLink: '',
    leagueMessengerGroupLink: '',
    phone: '',
    whatsappNumber: '',
    leagueName: '',
  });

  useEffect(() => {
    setProfile(initialProfile);
  }, [initialProfile]);

  useEffect(() => {
    if (!user) return;
    const unsub = subscribeToUserProfile(user.uid, user.email, (pData) => {
      setProfile(pData);
    });
    return () => unsub();
  }, [user]);

  const effectiveRole: 'player' | 'publisher' | 'admin' =
    profile?.role || getSavedUserRole(user?.uid, user?.email) || 'player';

  const isUnsetupAccount =
    !profile ||
    (!profile.profileCompleted &&
      (!profile.inGameName?.trim() || !profile.fbUrl?.trim()));

  const isProfileIncomplete =
    !isUnsetupAccount &&
    Boolean(profile) &&
    (!profile?.inGameName?.trim() ||
      !profile?.fbUrl?.trim() ||
      (effectiveRole === 'player' && !profile?.inGameUID?.trim()) ||
      (effectiveRole === 'publisher' && !profile?.leagueName?.trim()));

  const validateFacebookLink = (rawUrl: string): { valid: boolean; message: string } => {
    const trimmed = rawUrl.trim();
    if (!trimmed) {
      return { valid: false, message: 'Facebook profile or Messenger link is required.' };
    }
    const lower = trimmed.toLowerCase();
    if (!lower.startsWith('https://')) {
      return { valid: false, message: 'Link must start with https:// (e.g., https://facebook.com/username)' };
    }
    const hasFbDomain =
      lower.includes('facebook.com/') ||
      lower.includes('fb.com/') ||
      lower.includes('fb.me/') ||
      lower.includes('m.me/') ||
      lower.includes('messenger.com/');
    if (!hasFbDomain) {
      return { valid: false, message: 'Link must contain facebook.com or m.me (e.g., https://facebook.com/username)' };
    }
    return { valid: true, message: 'Valid Facebook / Messenger link' };
  };

  const handleEditClick = () => {
    if (profile) {
      setEditData({
        inGameName: profile.inGameName || '',
        inGameUID: profile.inGameUID || '',
        ovr: profile.ovr || '',
        clubId: profile.clubId || '',
        fbUrl: profile.fbUrl || '',
        messengerLink: profile.messengerLink || '',
        leagueMessengerGroupLink: profile.leagueMessengerGroupLink || '',
        phone: profile.phone || '',
        whatsappNumber: profile.whatsappNumber || '',
        leagueName: profile.leagueName || '',
      });
      setSaveError('');
      setUidHint('');
      setOvrHint('');
      setIsEditing(true);
    }
  };

  const handleSelectClub = async (clubCode: string) => {
    if (!user) return;
    setIsSavingClub(true);
    try {
      const updated: UserProfile = {
        ...(profile || { uid: user.uid, email: user.email || '', role: effectiveRole }),
        clubId: clubCode
      };
      setProfile(updated);
      setEditData((prev) => ({ ...prev, clubId: clubCode }));
      setCachedUserProfile(user.uid, updated);

      await updateUserProfileInDb(
        user.uid,
        { clubId: clubCode },
        { isAdmin: effectiveRole === 'admin', email: profile?.email || user.email }
      );
      setIsClubModalOpen(false);
    } catch (err) {
      console.error('Error saving club crest:', err);
    } finally {
      setIsSavingClub(false);
    }
  };

  const handleSave = async () => {
    if (!user) return;
    setSaveError('');

    if (!editData.inGameName.trim()) {
      setSaveError(
        effectiveRole === 'player'
          ? 'Please enter your in game name.'
          : 'Please enter your name.'
      );
      return;
    }

    if (effectiveRole === 'player') {
      const cleanUid = editData.inGameUID.trim();
      if (!cleanUid || !/^\d+$/.test(cleanUid)) {
        setSaveError('In-Game UID must contain numbers only (no letters or words allowed).');
        return;
      }

      const cleanOvr = editData.ovr.trim();
      if (cleanOvr && !/^\d{1,3}$/.test(cleanOvr)) {
        setSaveError('Team OVR must be a valid number (e.g., 98, 105, 112).');
        return;
      }
    }

    if (effectiveRole === 'publisher' && !editData.leagueName.trim()) {
      setSaveError('Please enter your Organization or League Name.');
      return;
    }

    const fbCheck = validateFacebookLink(editData.fbUrl);
    if (!fbCheck.valid) {
      setSaveError(fbCheck.message);
      return;
    }

    setIsSaving(true);
    try {
      const normalizedFb = editData.fbUrl.trim();
      const normalizedMessenger = editData.messengerLink.trim() || normalizedFb;

      await saveUserProfileToDb(
        user.uid,
        {
          uid: user.uid,
          email: profile?.email || user.email || '',
          role: effectiveRole,
          inGameName: editData.inGameName.trim(),
          inGameUID: editData.inGameUID.trim().replace(/\D/g, ''),
          ovr: effectiveRole === 'player' ? editData.ovr.trim().replace(/\D/g, '') : (profile?.ovr || ''),
          clubId: editData.clubId || profile?.clubId || '',
          fbUrl: normalizedFb,
          messengerLink: normalizedMessenger,
          leagueMessengerGroupLink: editData.leagueMessengerGroupLink.trim(),
          phone: editData.phone.trim(),
          whatsappNumber: editData.whatsappNumber.trim(),
          leagueName: editData.leagueName.trim(),
          profileCompleted: true
        },
        {
          isAdmin: effectiveRole === 'admin',
          email: profile?.email || user.email,
          merge: true
        }
      );
      setIsEditing(false);
    } catch (err) {
      console.error('Error updating profile:', err);
      setSaveError('Failed to update profile. Please check your connection.');
    } finally {
      setIsSaving(false);
    }
  };

  const isPublisherOrAdmin = effectiveRole === 'publisher' || effectiveRole === 'admin';
  const displayName = profile?.inGameName || 'Recruit';
  const selectedClub = getClubByCode(profile?.clubId, effectiveRole);
  const selectedClubLogo = getClubLogoUrl(profile?.clubId, effectiveRole);
  const initials = displayName
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || 'FC';

  if (isUnsetupAccount) {
    return (
      <div className="space-y-7 pt-2 pb-10">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-7"
        >
          {/* Setup Your Profile Empty-State Card */}
          <div className="nm-flat rounded-[2.5rem] p-6 sm:p-8 space-y-6 relative overflow-hidden border border-white/60 dark:border-white/15 text-center">
            <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-gradient-to-bl from-amber-500/15 via-indigo-500/10 to-transparent dark:from-[#ff7a45]/25 dark:via-[#a855f7]/20 blur-2xl pointer-events-none" />
            <div className="w-20 h-20 mx-auto rounded-[2rem] nm-inset flex items-center justify-center text-amber-500 dark:text-[#ff7a45] relative z-10">
              <User size={36} />
            </div>

            <div className="space-y-2 relative z-10">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-300">
                <AlertCircle size={12} />
                <span className="text-[8.5px] font-black uppercase tracking-widest">
                  Profile Setup Pending
                </span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white uppercase italic tracking-tight">
                Setup Your Profile
              </h2>
              {user?.email && (
                <div className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-300">
                  <Mail size={12} className="text-slate-400" />
                  <span className="text-[10.5px] font-bold uppercase tracking-wider">
                    {user.email}
                  </span>
                </div>
              )}
              <p className="text-xs font-bold text-slate-500 dark:text-slate-300 max-w-sm mx-auto leading-relaxed pt-1">
                Choose <span className="text-emerald-600 dark:text-emerald-400 font-black">Join as a Player</span> to compete in tournaments or <span className="text-indigo-600 dark:text-[#ff7a45] font-black">Join as a Publisher</span> to organize your own leagues.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 relative z-10 pt-1">
              <button
                type="button"
                onClick={() => onOpenSetupProfile?.()}
                className="h-14 rounded-2xl bg-gradient-to-r from-indigo-600 to-indigo-700 dark:from-[#ff7a45] dark:via-[#ec4899] dark:to-[#8b5cf6] text-white font-black text-[10.5px] uppercase tracking-widest flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20 dark:shadow-orange-500/20 active:scale-95 transition-all"
              >
                <Shield size={16} />
                <span>Setup Your Profile</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await signOut(auth);
                  window.location.reload();
                }}
                className="h-14 rounded-2xl bg-rose-500/10 hover:bg-rose-500/15 border border-rose-500/25 text-rose-600 dark:text-rose-400 font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-2 active:scale-95 transition-all"
              >
                <LogOut size={15} />
                <span>Sign Out</span>
              </button>
            </div>
          </div>

          {/* Appearance & Theme Switcher Section */}
          <div className="space-y-3.5">
            <div className="flex items-center justify-between px-2">
              <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase italic tracking-widest">
                APPEARANCE &amp; THEME
              </h3>
              <span className="text-[9px] font-black uppercase tracking-widest text-indigo-600 dark:text-purple-300">
                {isDark ? 'Dark Glass Active' : 'Light Mode Active'}
              </span>
            </div>

            <div className="nm-flat rounded-3xl p-5 sm:p-6 space-y-4 relative overflow-hidden border border-white/60 dark:border-white/12">
              <div className="grid grid-cols-2 gap-3 p-1.5 rounded-2xl bg-slate-200/70 dark:bg-white/8 border border-slate-300/60 dark:border-white/12 relative z-10">
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  className={cn(
                    "h-12 rounded-xl flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-widest transition-all duration-300",
                    theme === 'light'
                      ? "bg-white text-slate-900 shadow-md border border-slate-200/80"
                      : "text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  )}
                >
                  <Sun size={15} className={cn(theme === 'light' ? "text-amber-500 fill-amber-500/20" : "text-slate-400")} />
                  <span>Light Mode</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className={cn(
                    "h-12 rounded-xl flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-widest transition-all duration-300",
                    theme === 'dark'
                      ? "bg-gradient-to-r from-[#ff7a45] via-[#ec4899] to-[#8b5cf6] text-white shadow-[0_8px_20px_-4px_rgba(255,122,69,0.5)] border border-white/25"
                      : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  <Moon size={15} className={cn(theme === 'dark' ? "text-white fill-white/20" : "text-indigo-500")} />
                  <span>Dark Glass</span>
                </button>
              </div>
            </div>
          </div>

          <div className="text-center pt-2">
            <p className="text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-[0.45em]">
              FC Arena Protocol v{APP_VERSION}
            </p>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="space-y-7 pt-2 pb-10">
      <motion.div 
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-7"
      >
        {isProfileIncomplete && (
          <div className="p-4 sm:p-5 rounded-3xl bg-amber-50 dark:bg-amber-500/15 border-2 border-amber-300/80 dark:border-amber-400/35 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-md">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                <AlertCircle size={20} />
              </div>
              <div>
                <h4 className="text-xs font-black text-amber-900 dark:text-amber-200 uppercase italic tracking-wide">
                  Complete Your Arena Profile
                </h4>
                <p className="text-[10px] font-bold text-amber-700 dark:text-amber-300/90 mt-0.5 leading-relaxed">
                  {profile?.role === 'player'
                    ? 'Please add your In-Game Name, numeric FC Mobile UID, and Facebook link to join tournaments.'
                    : 'Please add your Name, League/Organization Name, and Facebook link to host tournaments.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleEditClick}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-[9.5px] uppercase tracking-widest shrink-0 shadow-sm active:scale-95 transition-all"
            >
              Complete Now
            </button>
          </div>
        )}

        {/* Main Identity Hero Card */}
        <div className="nm-flat rounded-[2.5rem] p-6 sm:p-8 space-y-7 relative overflow-hidden border border-white/60 dark:border-white/15">
          {/* Subtle Ambient Glow */}
          <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-gradient-to-bl from-indigo-500/15 via-purple-500/10 to-transparent dark:from-[#ff7a45]/25 dark:via-[#a855f7]/20 blur-2xl pointer-events-none" />
          <div className="absolute -bottom-16 -left-16 w-48 h-48 rounded-full bg-gradient-to-tr from-emerald-500/10 via-sky-500/10 to-transparent dark:from-[#38bdf8]/15 blur-2xl pointer-events-none" />

          {/* Top Bar inside Hero Card */}
          <div className="flex items-center justify-between relative z-10">
            <span className="text-[9px] font-black text-slate-400 dark:text-slate-300 uppercase tracking-[0.22em]">
              Professional Arena Profile
            </span>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck size={12} />
              <span className="text-[8.5px] font-black uppercase tracking-widest">
                Verified {profile?.role || 'Player'}
              </span>
            </div>
          </div>

          {/* Center Avatar & Player/Publisher Identity */}
          <div className="flex flex-col items-center text-center space-y-4 relative z-10">
            <div className="relative">
              <div
                onClick={() => {
                  setSelectedLeagueFilter('ALL');
                  setClubSearchQuery('');
                  setIsClubModalOpen(true);
                }}
                title={
                  isPublisherOrAdmin
                    ? 'Click to select your Football League Icon'
                    : 'Click to select your FC Mobile Club Crest'
                }
                className="w-28 h-28 sm:w-32 sm:h-32 rounded-[2.4rem] p-1 bg-gradient-to-br from-indigo-500 via-purple-500 to-emerald-400 dark:from-[#ff7a45] dark:via-[#ec4899] dark:to-[#8b5cf6] shadow-xl shadow-indigo-500/15 dark:shadow-purple-500/20 cursor-pointer group/avatar active:scale-95 transition-transform"
              >
                <div className="w-full h-full rounded-[2.15rem] logo-white-surface flex flex-col items-center justify-center relative overflow-hidden border border-slate-200/80 dark:border-white/30 p-3 shadow-inner">
                  {selectedClubLogo ? (
                    <img
                      src={selectedClubLogo}
                      alt={selectedClub?.name || (isPublisherOrAdmin ? 'League Icon' : 'Club Crest')}
                      className="w-16 h-16 sm:w-20 sm:h-20 object-contain drop-shadow-sm group-hover/avatar:scale-105 transition-transform"
                    />
                  ) : (
                    <>
                      <span className="text-3xl sm:text-4xl font-black italic tracking-tighter bg-clip-text text-transparent bg-gradient-to-br from-indigo-600 to-slate-900">
                        {initials}
                      </span>
                      <span className="text-[7px] font-black uppercase tracking-[0.25em] text-slate-500 mt-0.5">
                        FC ARENA
                      </span>
                    </>
                  )}
                </div>
              </div>
              <button 
                type="button"
                onClick={() => {
                  setSelectedLeagueFilter('ALL');
                  setClubSearchQuery('');
                  setIsClubModalOpen(true);
                }}
                title={isPublisherOrAdmin ? 'Select Football League Icon' : 'Select FC Club Crest'}
                className="absolute -bottom-1.5 -right-1.5 w-10 h-10 rounded-xl bg-white dark:bg-[#31365c] border border-slate-200 dark:border-white/20 flex items-center justify-center text-indigo-600 dark:text-[#ff7a45] shadow-lg active:scale-95 transition-transform"
              >
                <Camera size={17} />
              </button>
            </div>

            <div className="space-y-1.5 w-full">
              <div className="flex items-center justify-center gap-2 flex-wrap">
                <h2 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white uppercase italic leading-none tracking-tighter">
                  {displayName}
                </h2>
                {effectiveRole === 'player' && profile?.ovr && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[10px] font-black uppercase italic tracking-wider shadow-md shadow-amber-500/20">
                    <Zap size={11} className="fill-current" />
                    OVR {profile.ovr}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 pt-1 text-slate-500 dark:text-slate-300">
                {selectedClub && (
                  <button
                    type="button"
                    onClick={() => setIsClubModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-cyan-300 hover:bg-indigo-500/15 transition-colors"
                  >
                    <Shield size={11} />
                    <span className="text-[9.5px] font-black uppercase tracking-widest">
                      {selectedClub.name}
                    </span>
                  </button>
                )}
                {profile?.email && (
                  <div className="inline-flex items-center gap-1.5">
                    <Mail size={12} className="text-slate-400" />
                    <span className="text-[10.5px] font-bold uppercase tracking-wider">{profile.email}</span>
                  </div>
                )}
                {profile?.leagueName && (
                  <div className="inline-flex items-center gap-1.5 text-indigo-600 dark:text-[#ff7a45]">
                    <Award size={12} />
                    <span className="text-[10px] font-black uppercase tracking-widest italic">{profile.leagueName}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="grid grid-cols-2 gap-3.5 relative z-10 pt-1">
            <button 
              onClick={handleEditClick}
              className="h-14 rounded-2xl bg-gradient-to-r from-indigo-600 to-indigo-700 dark:from-[#ff7a45] dark:via-[#ec4899] dark:to-[#8b5cf6] text-white font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-2.5 shadow-lg shadow-indigo-500/20 dark:shadow-orange-500/20 active:scale-95 transition-all"
            >
              <Edit3 size={15} />
              <span>Modify Profile</span>
            </button>
            <button 
              onClick={async () => {
                await signOut(auth);
                window.location.reload();
              }}
              className="h-14 rounded-2xl bg-rose-500/10 hover:bg-rose-500/15 border border-rose-500/25 text-rose-600 dark:text-rose-400 font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-2.5 active:scale-95 transition-all"
            >
              <LogOut size={15} />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Digital Channels Section */}
        <div className="space-y-3.5">
          <div className="flex items-center justify-between px-2">
            <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase italic tracking-widest">
              DIGITAL CHANNELS
            </h3>
            <button
              type="button"
              onClick={handleEditClick}
              className="text-[9px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45] hover:underline"
            >
              Update Links
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Facebook Card */}
            <div className="nm-flat rounded-3xl p-4.5 flex items-center justify-between border border-white/60 dark:border-white/12">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-blue-500/12 border border-blue-500/25 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                  <Facebook size={19} />
                </div>
                <div className="min-w-0">
                  <span className="text-[8.5px] font-black text-slate-400 uppercase tracking-widest block">Facebook</span>
                  <span className="text-xs font-black text-slate-800 dark:text-white truncate block">
                    {profile?.fbUrl ? 'Connected' : 'Not Linked'}
                  </span>
                </div>
              </div>
              {profile?.fbUrl ? (
                <button
                  onClick={() => window.open(profile.fbUrl)}
                  className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center hover:bg-blue-500/20 transition-colors shrink-0"
                >
                  <ExternalLink size={16} />
                </button>
              ) : (
                <button
                  onClick={handleEditClick}
                  className="px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-white/10 text-[8px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300"
                >
                  Link
                </button>
              )}
            </div>

            {/* WhatsApp Card */}
            <div className="nm-flat rounded-3xl p-4.5 flex items-center justify-between border border-white/60 dark:border-white/12">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                  <MessageSquare size={19} />
                </div>
                <div className="min-w-0">
                  <span className="text-[8.5px] font-black text-slate-400 uppercase tracking-widest block">WhatsApp</span>
                  <span className="text-xs font-black text-slate-800 dark:text-white truncate block">
                    {profile?.whatsappNumber || 'Not Linked'}
                  </span>
                </div>
              </div>
              {profile?.whatsappNumber ? (
                <button
                  onClick={() => window.open(`https://wa.me/${profile.whatsappNumber?.replace(/\D/g, '')}`)}
                  className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center hover:bg-emerald-500/20 transition-colors shrink-0"
                >
                  <ChevronRight size={16} />
                </button>
              ) : (
                <button
                  onClick={handleEditClick}
                  className="px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-white/10 text-[8px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300"
                >
                  Link
                </button>
              )}
            </div>

            {/* Messenger Card */}
            <div className="nm-flat rounded-3xl p-4.5 flex items-center justify-between border border-white/60 dark:border-white/12">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-sky-500/12 border border-sky-500/25 flex items-center justify-center text-sky-600 dark:text-sky-400 shrink-0">
                  <MessageCircle size={19} />
                </div>
                <div className="min-w-0">
                  <span className="text-[8.5px] font-black text-slate-400 uppercase tracking-widest block">Messenger</span>
                  <span className="text-xs font-black text-slate-800 dark:text-white truncate block">
                    {profile?.messengerLink ? 'Connected' : 'Not Linked'}
                  </span>
                </div>
              </div>
              {profile?.messengerLink ? (
                <button
                  onClick={() => window.open(profile.messengerLink)}
                  className="w-9 h-9 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center hover:bg-sky-500/20 transition-colors shrink-0"
                >
                  <ExternalLink size={16} />
                </button>
              ) : (
                <button
                  onClick={handleEditClick}
                  className="px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-white/10 text-[8px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300"
                >
                  Link
                </button>
              )}
            </div>

            {/* UID & OVR / League Code Card */}
            <div className="nm-flat rounded-3xl p-4.5 flex items-center justify-between border border-white/60 dark:border-white/12">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-purple-500/12 border border-purple-500/25 flex items-center justify-center text-purple-600 dark:text-purple-400 shrink-0">
                  <Hash size={19} />
                </div>
                <div className="min-w-0">
                  <span className="text-[8.5px] font-black text-slate-400 uppercase tracking-widest block">
                    {effectiveRole === 'player' ? 'In-Game UID & OVR' : 'League Code'}
                  </span>
                  <span className="text-xs font-mono font-black text-slate-800 dark:text-white truncate block">
                    {effectiveRole === 'player'
                      ? `${profile?.inGameUID || 'Pending'}${profile?.ovr ? ` • OVR ${profile.ovr}` : ''}`
                      : (profile?.leagueName || 'Verified')}
                  </span>
                </div>
              </div>
              {effectiveRole === 'player' && (
                <button
                  onClick={handleEditClick}
                  className="px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-white/10 text-[8px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 shrink-0"
                >
                  {profile?.ovr ? `OVR ${profile.ovr}` : 'Set OVR'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Global Alerts Section */}
        <div className="space-y-3.5">
          <div className="flex items-center justify-between px-2">
            <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase italic tracking-widest">
              GLOBAL ALERTS
            </h3>
          </div>
          
          <div className="nm-flat rounded-3xl p-5 flex items-center justify-between border border-white/60 dark:border-white/12">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-amber-500/12 border border-amber-500/25 flex items-center justify-center text-amber-500">
                <BellRing size={19} className={profile?.pushEnabled ? "animate-pulse" : ""} />
              </div>
              <div className="flex flex-col">
                <span className="text-[8.5px] font-black text-slate-400 uppercase tracking-widest">Notifications</span>
                <span className="text-xs font-black text-slate-800 dark:text-white">
                  {profile?.pushEnabled ? 'Active & Receiving Alerts' : 'Push Alerts Disabled'}
                </span>
              </div>
            </div>
            
            <button
              onClick={async () => {
                setPushLoading(true);
                try {
                  const res = await requestPushNotificationToken(user?.uid);
                  if (!res.success) {
                    alert(res.error || 'Permission Denied');
                  }
                  await sendTestPhoneNotification();
                } finally {
                  setPushLoading(false);
                }
              }}
              disabled={pushLoading}
              className={cn(
                "px-5 py-2.5 rounded-xl text-[9.5px] font-black uppercase tracking-widest transition-all active:scale-95",
                profile?.pushEnabled
                  ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25"
                  : "bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md shadow-orange-500/20"
              )}
            >
              {pushLoading ? '...' : (profile?.pushEnabled ? 'Test Alert' : 'Enable')}
            </button>
          </div>
        </div>

        {/* Appearance & Theme Switcher Section */}
        <div className="space-y-3.5">
          <div className="flex items-center justify-between px-2">
            <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase italic tracking-widest">
              APPEARANCE & THEME
            </h3>
            <span className="text-[9px] font-black uppercase tracking-widest text-indigo-600 dark:text-purple-300">
              {isDark ? 'Dark Glass Active' : 'Light Mode Active'}
            </span>
          </div>

          <div className="nm-flat rounded-3xl p-5 sm:p-6 space-y-4 relative overflow-hidden border border-white/60 dark:border-white/12">
            <div className="flex items-center justify-between relative z-10">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-indigo-500/12 dark:bg-[#ff7a45]/15 border border-indigo-500/25 dark:border-[#ff7a45]/30 flex items-center justify-center text-indigo-600 dark:text-[#ff7a45]">
                  {isDark ? <Sparkles size={19} className="text-[#ff7a45]" /> : <Palette size={19} />}
                </div>
                <div className="flex flex-col">
                  <span className="text-[8.5px] font-black text-slate-400 uppercase tracking-widest">Interface Mode</span>
                  <span className="text-xs sm:text-sm font-black text-slate-800 dark:text-white uppercase italic tracking-tight">
                    {isDark ? 'Dark Glassmorphic UI' : 'Soft Neumorphic Light'}
                  </span>
                </div>
              </div>
            </div>

            {/* Clean Dual Segmented Theme Switcher (Without dark black inset box) */}
            <div className="grid grid-cols-2 gap-3 p-1.5 rounded-2xl bg-slate-200/70 dark:bg-white/8 border border-slate-300/60 dark:border-white/12 relative z-10">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={cn(
                  "h-12 rounded-xl flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-widest transition-all duration-300",
                  theme === 'light'
                    ? "bg-white text-slate-900 shadow-md border border-slate-200/80"
                    : "text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                )}
              >
                <Sun size={15} className={cn(theme === 'light' ? "text-amber-500 fill-amber-500/20" : "text-slate-400")} />
                <span>Light Mode</span>
              </button>

              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={cn(
                  "h-12 rounded-xl flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-widest transition-all duration-300",
                  theme === 'dark'
                    ? "bg-gradient-to-r from-[#ff7a45] via-[#ec4899] to-[#8b5cf6] text-white shadow-[0_8px_20px_-4px_rgba(255,122,69,0.5)] border border-white/25"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                <Moon size={15} className={cn(theme === 'dark' ? "text-white fill-white/20" : "text-indigo-500")} />
                <span>Dark Glass</span>
              </button>
            </div>
          </div>
        </div>

        {/* Version Info */}
        <div className="text-center pt-2">
          <p className="text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-[0.45em]">
            FC Arena Protocol v{APP_VERSION}
          </p>
        </div>
      </motion.div>

      {/* Solid Opaque Modify Profile Modal */}
      {isEditing && createPortal(
        <div className="fixed inset-0 z-[9999] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="w-full max-w-md solid-modal-surface bg-white rounded-[2.5rem] border border-slate-200 shadow-[0_25px_70px_-15px_rgba(0,0,0,0.65)] overflow-hidden flex flex-col max-h-[90vh] my-auto"
          >
            {/* Top Modal Header */}
            <div className="px-6 pt-6 pb-4 solid-modal-header bg-white border-b border-slate-100 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-600 to-slate-900 dark:from-[#ff7a45] dark:to-[#8b5cf6] text-white flex items-center justify-center shadow-lg shadow-indigo-600/25 shrink-0">
                  <Edit3 size={20} />
                </div>
                <div>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[8px] font-black text-emerald-700 uppercase tracking-widest">
                    <ShieldCheck size={10} /> Identity Management
                  </span>
                  <h2 className="text-xl font-black text-slate-900 dark:text-white uppercase italic tracking-tight mt-0.5">
                    Modify Profile
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                disabled={isSaving}
                className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center active:scale-95 transition-all"
              >
                <X size={18} />
              </button>
            </div>

            {/* Scrollable Form Body */}
            <div className="p-6 space-y-5 overflow-y-auto custom-scrollbar flex-1">
              {/* Live Identity Preview Banner */}
              <div className="p-3.5 rounded-2xl bg-slate-900 dark:bg-[#141729] text-white flex items-center justify-between gap-3 shadow-md border border-slate-800 dark:border-white/12">
                <div className="flex items-center gap-3.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedLeagueFilter('ALL');
                      setClubSearchQuery('');
                      setIsClubModalOpen(true);
                    }}
                    className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-emerald-500 dark:from-[#ff7a45] dark:to-[#a855f7] p-0.5 shrink-0"
                  >
                    <div className="w-full h-full rounded-[0.9rem] logo-white-surface flex items-center justify-center text-slate-900 font-black text-base uppercase italic overflow-hidden p-1.5">
                      {getClubLogoUrl(editData.clubId || profile?.clubId, effectiveRole) ? (
                        <img
                          src={getClubLogoUrl(editData.clubId || profile?.clubId, effectiveRole)!}
                          alt={isPublisherOrAdmin ? 'League' : 'Club'}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        (editData.inGameName || profile?.inGameName || 'P').charAt(0)
                      )}
                    </div>
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-black uppercase italic tracking-tight text-white truncate">
                        {editData.inGameName || 'Your Handle'}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[7px] font-black uppercase tracking-wider shrink-0">
                        {effectiveRole}
                      </span>
                      {effectiveRole === 'player' && editData.ovr && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-300 border border-amber-400/35 text-[7px] font-black uppercase tracking-wider shrink-0">
                          OVR {editData.ovr}
                        </span>
                      )}
                    </div>
                    <p className="text-[9px] font-bold text-slate-400 truncate mt-0.5">
                      {effectiveRole === 'player'
                        ? `UID: ${editData.inGameUID || 'Not set'} • ${getClubByCode(editData.clubId || profile?.clubId, 'player')?.name || 'No Club Selected'}`
                        : `League: ${editData.leagueName || 'Official Host'} • ${getClubByCode(editData.clubId || profile?.clubId, 'publisher')?.name || 'No League Icon Selected'}`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedLeagueFilter('ALL');
                    setClubSearchQuery('');
                    setIsClubModalOpen(true);
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-[8px] font-black uppercase tracking-wider text-cyan-300 shrink-0"
                >
                  {isPublisherOrAdmin ? 'Change League' : 'Change Club'}
                </button>
              </div>

              {saveError && (
                <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-400/30 text-rose-600 dark:text-rose-300 text-[10px] font-black uppercase tracking-wider flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{saveError}</span>
                </div>
              )}

              {/* Section 1: Core Identity */}
              <div className="space-y-3.5">
                <div className="flex items-center gap-2 px-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 dark:bg-[#ff7a45]" />
                  <span className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em]">
                    Core Identity
                  </span>
                </div>

                {/* Full Handle */}
                <div className="space-y-1.5">
                  <label className="text-[9px] font-black text-slate-600 dark:text-slate-300 uppercase tracking-widest ml-1 block">
                    {effectiveRole === 'player' ? 'Your in game name' : 'Your Name'}
                  </label>
                  <div className="relative">
                    <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                      <User size={16} />
                    </div>
                    <input
                      type="text"
                      placeholder={effectiveRole === 'player' ? 'Your in game name' : 'Your Name'}
                      value={editData.inGameName}
                      onChange={(e) => setEditData({ ...editData, inGameName: e.target.value })}
                      className="w-full h-13 pl-14 pr-4 rounded-2xl bg-slate-50 border-2 border-slate-200/90 focus:border-indigo-600 focus:bg-white text-xs sm:text-sm font-black text-slate-900 placeholder:text-slate-400 outline-none transition-all"
                    />
                  </div>
                </div>

                {/* In-Game UID & Team OVR for Players OR League Name for Publishers */}
                {effectiveRole === 'player' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2 space-y-1.5">
                      <label className="text-[9px] font-black text-slate-600 dark:text-slate-300 uppercase tracking-widest ml-1 block">
                        In-Game UID
                      </label>
                      <div className="relative">
                        <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                          <Hash size={16} />
                        </div>
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          placeholder="FC Mobile UID"
                          value={editData.inGameUID}
                          onChange={(e) => {
                            const raw = e.target.value;
                            const digitsOnly = raw.replace(/\D/g, '');
                            if (raw !== digitsOnly) {
                              setUidHint('Only numbers (0-9) are allowed in Game UID.');
                            } else {
                              setUidHint('');
                            }
                            setEditData({ ...editData, inGameUID: digitsOnly });
                          }}
                          className="w-full h-13 pl-14 pr-4 rounded-2xl bg-slate-50 border-2 border-slate-200/90 focus:border-indigo-600 focus:bg-white text-xs sm:text-sm font-black text-slate-900 placeholder:text-slate-400 outline-none transition-all"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black text-amber-600 dark:text-amber-400 uppercase tracking-widest ml-1 block">
                        FC Team OVR
                      </label>
                      <div className="relative">
                        <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                          <Zap size={16} />
                        </div>
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={3}
                          placeholder="e.g. 108"
                          value={editData.ovr}
                          onChange={(e) => {
                            const raw = e.target.value;
                            const digitsOnly = raw.replace(/\D/g, '').slice(0, 3);
                            if (raw !== digitsOnly) {
                              setOvrHint('OVR must be numbers only.');
                            } else {
                              setOvrHint('');
                            }
                            setEditData({ ...editData, ovr: digitsOnly });
                          }}
                          className="w-full h-13 pl-14 pr-3 rounded-2xl bg-slate-50 border-2 border-slate-200/90 focus:border-amber-500 focus:bg-white text-xs sm:text-sm font-black text-slate-900 placeholder:text-slate-400 outline-none transition-all"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-slate-600 dark:text-slate-300 uppercase tracking-widest ml-1 block">
                      Organization/League Name
                    </label>
                    <div className="relative">
                      <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                        <Award size={16} />
                      </div>
                      <input
                        type="text"
                        placeholder="Official Title"
                        value={editData.leagueName}
                        onChange={(e) => setEditData({ ...editData, leagueName: e.target.value })}
                        className="w-full h-13 pl-14 pr-4 rounded-2xl bg-slate-50 border-2 border-slate-200/90 focus:border-indigo-600 focus:bg-white text-xs sm:text-sm font-black text-slate-900 placeholder:text-slate-400 outline-none transition-all"
                      />
                    </div>
                  </div>
                )}

                {effectiveRole === 'player' && (uidHint || ovrHint) && (
                  <p className="text-[9px] font-black text-amber-600 dark:text-amber-400 uppercase tracking-wider ml-1 flex items-center gap-1">
                    <AlertCircle size={11} /> {uidHint || ovrHint}
                  </p>
                )}
              </div>

              {/* Section 2: Social & Match Coordination Channels */}
              <div className="space-y-3.5 pt-2 border-t border-slate-100 dark:border-white/10">
                <div className="flex items-center gap-2 px-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em]">
                    Digital Contact Channels
                  </span>
                </div>

                {/* Facebook URL */}
                <div className="space-y-1.5">
                  <label className="text-[9px] font-black text-slate-600 dark:text-slate-300 uppercase tracking-widest ml-1 block">
                    Facebook Profile URL
                  </label>
                  <div className="relative">
                    <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                      <Facebook size={16} />
                    </div>
                    <input
                      type="url"
                      placeholder="https://facebook.com/your.profile"
                      value={editData.fbUrl}
                      onChange={(e) => setEditData({ ...editData, fbUrl: e.target.value })}
                      className="w-full h-13 pl-14 pr-4 rounded-2xl bg-slate-50 border-2 border-slate-200/90 focus:border-blue-600 focus:bg-white text-xs font-bold text-slate-900 placeholder:text-slate-400 outline-none transition-all"
                    />
                  </div>
                </div>

                {/* Messenger & WhatsApp */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-slate-600 dark:text-slate-300 uppercase tracking-widest ml-1 block">
                      Messenger Link
                    </label>
                    <div className="relative">
                      <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-500 flex items-center justify-center absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                        <MessageCircle size={16} />
                      </div>
                      <input
                        type="text"
                        placeholder="https://m.me/username"
                        value={editData.messengerLink}
                        onChange={(e) => setEditData({ ...editData, messengerLink: e.target.value })}
                        className="w-full h-13 pl-14 pr-3.5 rounded-2xl bg-slate-50 border-2 border-slate-200/90 focus:border-sky-500 focus:bg-white text-xs font-bold text-slate-900 placeholder:text-slate-400 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-slate-600 dark:text-slate-300 uppercase tracking-widest ml-1 block">
                      WhatsApp Number
                    </label>
                    <div className="relative">
                      <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                        <Phone size={16} />
                      </div>
                      <input
                        type="tel"
                        placeholder="+8801XXXXXXXXX"
                        value={editData.whatsappNumber}
                        onChange={(e) => setEditData({ ...editData, whatsappNumber: e.target.value })}
                        className="w-full h-13 pl-14 pr-3.5 rounded-2xl bg-slate-50 border-2 border-slate-200/90 focus:border-emerald-600 focus:bg-white text-xs font-bold text-slate-900 placeholder:text-slate-400 outline-none transition-all"
                      />
                    </div>
                  </div>
                </div>

                {profile?.role === 'publisher' && (
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-indigo-600 uppercase tracking-widest ml-1 block">
                      League Messenger Group Link
                    </label>
                    <div className="relative">
                      <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                        <MessageSquare size={16} />
                      </div>
                      <input
                        type="url"
                        placeholder="https://m.me/j/..."
                        value={editData.leagueMessengerGroupLink}
                        onChange={(e) => setEditData({ ...editData, leagueMessengerGroupLink: e.target.value })}
                        className="w-full h-13 pl-14 pr-4 rounded-2xl bg-slate-50 border-2 border-slate-200/90 focus:border-indigo-600 focus:bg-white text-xs font-bold text-slate-900 placeholder:text-slate-400 outline-none transition-all"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="p-5 solid-modal-header bg-slate-50 border-t border-slate-100 flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                disabled={isSaving}
                className="flex-1 h-13 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-[10px] font-black uppercase tracking-widest active:scale-95 transition-all"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="flex-[1.6] h-13 rounded-2xl bg-gradient-to-r from-indigo-600 via-indigo-700 to-slate-900 dark:from-[#ff7a45] dark:via-[#ec4899] dark:to-[#8b5cf6] text-white text-[10px] sm:text-[11px] font-black uppercase tracking-[0.18em] italic shadow-xl shadow-indigo-600/25 flex items-center justify-center gap-2 active:scale-95 transition-all disabled:opacity-60"
              >
                <CheckCircle size={15} className="text-emerald-400 dark:text-white shrink-0" />
                <span>{isSaving ? 'Saving...' : 'Confirm Changes'}</span>
              </button>
            </div>
          </motion.div>
        </div>,
        document.body
      )}

      {/* Role-Specific Avatar Picker Modal: Football Leagues for Publishers vs Club Crests for Players */}
      {isClubModalOpen && createPortal(
        <div className="fixed inset-0 z-[10000] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="w-full max-w-lg solid-modal-surface bg-white rounded-[2.5rem] border border-slate-200 shadow-[0_25px_70px_-15px_rgba(0,0,0,0.65)] overflow-hidden flex flex-col max-h-[88vh] my-auto"
          >
            {/* Modal Header */}
            <div className="px-6 pt-6 pb-4 solid-modal-header bg-white border-b border-slate-100 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-600 to-slate-900 dark:from-[#ff7a45] dark:to-[#8b5cf6] text-white flex items-center justify-center shadow-lg shadow-indigo-600/25 shrink-0">
                  {isPublisherOrAdmin ? <Award size={22} /> : <Shield size={22} />}
                </div>
                <div>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[8px] font-black text-emerald-700 uppercase tracking-widest">
                    <ShieldCheck size={10} />{' '}
                    {isPublisherOrAdmin
                      ? 'Official & World Football Leagues'
                      : 'FC Mobile Licensed Clubs'}
                  </span>
                  <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white uppercase italic tracking-tight mt-0.5">
                    {isPublisherOrAdmin ? 'Select Your League Icon' : 'Select Your Club Crest'}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsClubModalOpen(false)}
                disabled={isSavingClub}
                className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center active:scale-95 transition-all"
              >
                <X size={18} />
              </button>
            </div>

            {/* Search & Category Filter Bar */}
            <div className="px-6 pt-4 pb-3 bg-slate-50/80 dark:bg-[#14172b] border-b border-slate-100 dark:border-white/10 space-y-3 shrink-0">
              <div className="relative">
                <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder={
                    isPublisherOrAdmin
                      ? 'Search league or country (e.g. Champions League, Premier League, Bangladesh)...'
                      : 'Search club or country (e.g. Bangladesh, India, Real Madrid)...'
                  }
                  value={clubSearchQuery}
                  onChange={(e) => setClubSearchQuery(e.target.value)}
                  className="w-full h-11 pl-11 pr-9 rounded-2xl bg-white dark:bg-[#1d213b] border border-slate-200 dark:border-white/15 text-xs font-bold text-slate-800 dark:text-white placeholder:text-slate-400 outline-none focus:border-indigo-500"
                />
                {clubSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setClubSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <div className="flex overflow-x-auto gap-1.5 pb-1 no-scrollbar">
                {(isPublisherOrAdmin ? LEAGUE_REGION_FILTERS : CLUB_LEAGUE_FILTERS).map((lg) => (
                  <button
                    key={lg}
                    type="button"
                    onClick={() => setSelectedLeagueFilter(lg)}
                    className={cn(
                      "px-3 py-1.5 rounded-xl text-[8.5px] font-black uppercase tracking-wider whitespace-nowrap transition-all shrink-0 border",
                      selectedLeagueFilter === lg
                        ? "bg-slate-900 text-white border-slate-900 dark:bg-gradient-to-r dark:from-[#ff7a45] dark:to-[#8b5cf6] dark:border-white/25 shadow-sm"
                        : "bg-white dark:bg-white/5 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-white/10 hover:bg-slate-100"
                    )}
                  >
                    {lg === 'ALL'
                      ? isPublisherOrAdmin
                        ? 'All Leagues'
                        : 'All Clubs'
                      : lg}
                  </button>
                ))}
              </div>
            </div>

            {/* Scrollable Grid */}
            <div className="p-5 overflow-y-auto custom-scrollbar flex-1 space-y-6">
              {isPublisherOrAdmin ? (
                (() => {
                  const q = clubSearchQuery.trim().toLowerCase();
                  const filteredLeagues = FC_PUBLISHER_LEAGUES.filter((lg) => {
                    const matchesFilter =
                      selectedLeagueFilter === 'ALL'
                        ? true
                        : selectedLeagueFilter === 'Official Leagues'
                          ? !lg.isUnofficial
                          : selectedLeagueFilter === 'Unofficial Leagues'
                            ? Boolean(lg.isUnofficial)
                            : lg.region === selectedLeagueFilter;
                    const matchesQuery =
                      !q ||
                      lg.name.toLowerCase().includes(q) ||
                      lg.shortName.toLowerCase().includes(q) ||
                      lg.country.toLowerCase().includes(q) ||
                      lg.region.toLowerCase().includes(q) ||
                      lg.code.toLowerCase().includes(q);
                    return matchesFilter && matchesQuery;
                  });

                  if (filteredLeagues.length === 0) {
                    return (
                      <div className="py-12 text-center space-y-2">
                        <p className="text-xs font-black text-slate-400 uppercase tracking-widest italic">
                          No matching football leagues found
                        </p>
                      </div>
                    );
                  }

                  const officialLeagues = filteredLeagues.filter((l) => !l.isUnofficial);
                  const unofficialLeagues = filteredLeagues.filter((l) => l.isUnofficial);
                  const activeLeagueCode = (editData.clubId || profile?.clubId || '').toUpperCase();

                  const renderLeagueCard = (lg: typeof FC_PUBLISHER_LEAGUES[number]) => {
                    const isSelected = activeLeagueCode === lg.code;
                    const logoUrl = getClubLogoUrl(lg.code, 'publisher');
                    return (
                      <button
                        key={lg.code}
                        type="button"
                        disabled={isSavingClub}
                        onClick={() => handleSelectClub(lg.code)}
                        className={cn(
                          "p-3 rounded-2xl flex flex-col items-center text-center gap-2 transition-all border-2 relative group active:scale-95",
                          isSelected
                            ? "bg-indigo-50/90 dark:bg-indigo-500/20 border-indigo-600 dark:border-[#ff7a45] shadow-md"
                            : "bg-slate-50/80 dark:bg-[#1b1f38]/80 border-slate-200/70 dark:border-white/10 hover:border-indigo-300 dark:hover:border-white/25 hover:bg-white"
                        )}
                      >
                        {isSelected && (
                          <div className="absolute top-2 right-2 w-5 h-5 rounded-full bg-indigo-600 dark:bg-[#ff7a45] text-white flex items-center justify-center shadow-xs">
                            <CheckCircle size={12} />
                          </div>
                        )}
                        <div className="w-14 h-14 rounded-xl logo-white-surface border border-slate-100 dark:border-white/20 flex items-center justify-center p-2 shadow-xs">
                          {logoUrl && (
                            <img
                              src={logoUrl}
                              alt={lg.name}
                              loading="lazy"
                              className="w-full h-full object-contain group-hover:scale-110 transition-transform"
                            />
                          )}
                        </div>
                        <div className="space-y-0.5 w-full min-w-0">
                          <span className="text-[9.5px] font-black text-slate-900 dark:text-white uppercase tracking-tight line-clamp-1 block">
                            {lg.name}
                          </span>
                          <span className="text-[7.5px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider truncate block">
                            {lg.country}
                          </span>
                        </div>
                      </button>
                    );
                  };

                  return (
                    <div className="space-y-6">
                      {officialLeagues.length > 0 && (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between px-1">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-700 dark:text-slate-200">
                                  Official FC Mobile Leagues
                                </span>
                              </div>
                              <p className="text-[8px] font-bold text-slate-400 uppercase tracking-wider mt-0.5 ml-4">
                                EA SPORTS FC Mobile Licensed Competitions
                              </p>
                            </div>
                            <span className="px-2 py-0.5 rounded-lg bg-emerald-500/12 border border-emerald-500/25 text-[8px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
                              {officialLeagues.length} Leagues
                            </span>
                          </div>
                          <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                            {officialLeagues.map(renderLeagueCard)}
                          </div>
                        </div>
                      )}

                      {unofficialLeagues.length > 0 && (
                        <div className={cn("space-y-3", officialLeagues.length > 0 && "pt-5 border-t border-slate-200/80 dark:border-white/12")}>
                          <div className="flex items-center justify-between px-1">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-amber-500" />
                                <span className="text-[10.5px] font-black uppercase tracking-[0.2em] text-amber-600 dark:text-amber-400 italic">
                                  Unofficial Leagues
                                </span>
                              </div>
                              <p className="text-[8px] font-bold text-slate-400 uppercase tracking-wider mt-0.5 ml-4">
                                Bangladesh • South Asia • Asia • Americas • Africa & World Cups
                              </p>
                            </div>
                            <span className="px-2 py-0.5 rounded-lg bg-amber-500/12 border border-amber-500/25 text-[8px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-300">
                              {unofficialLeagues.length} Leagues
                            </span>
                          </div>
                          <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                            {unofficialLeagues.map(renderLeagueCard)}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()
              ) : (
                (() => {
                  const q = clubSearchQuery.trim().toLowerCase();
                  const filteredClubs = FC_MOBILE_CLUBS.filter((club) => {
                    const matchesLeague =
                      selectedLeagueFilter === 'ALL'
                        ? true
                        : selectedLeagueFilter === 'Unofficial'
                          ? Boolean(club.isUnofficial)
                          : selectedLeagueFilter === 'National Clubs'
                            ? Boolean(club.isNational)
                            : !club.isUnofficial && !club.isNational && club.league === selectedLeagueFilter;
                    const matchesQuery =
                      !q ||
                      club.name.toLowerCase().includes(q) ||
                      club.shortName.toLowerCase().includes(q) ||
                      club.league.toLowerCase().includes(q) ||
                      (club.country && club.country.toLowerCase().includes(q)) ||
                      club.code.toLowerCase().includes(q);
                    return matchesLeague && matchesQuery;
                  });

                  if (filteredClubs.length === 0) {
                    return (
                      <div className="py-12 text-center space-y-2">
                        <p className="text-xs font-black text-slate-400 uppercase tracking-widest italic">
                          No matching clubs found
                        </p>
                      </div>
                    );
                  }

                  const officialClubs = filteredClubs.filter((c) => !c.isUnofficial && !c.isNational);
                  const unofficialClubs = filteredClubs.filter((c) => c.isUnofficial);
                  const nationalClubs = filteredClubs.filter((c) => c.isNational);
                  const activeClubCode = (editData.clubId || profile?.clubId || '').toUpperCase();

                  const renderClubCard = (club: typeof FC_MOBILE_CLUBS[number]) => {
                    const isSelected = activeClubCode === club.code;
                    const logoUrl = getClubLogoUrl(club.code, 'player');
                    return (
                      <button
                        key={club.code}
                        type="button"
                        disabled={isSavingClub}
                        onClick={() => handleSelectClub(club.code)}
                        className={cn(
                          "p-3 rounded-2xl flex flex-col items-center text-center gap-2 transition-all border-2 relative group active:scale-95",
                          isSelected
                            ? "bg-indigo-50/90 dark:bg-indigo-500/20 border-indigo-600 dark:border-[#ff7a45] shadow-md"
                            : "bg-slate-50/80 dark:bg-[#1b1f38]/80 border-slate-200/70 dark:border-white/10 hover:border-indigo-300 dark:hover:border-white/25 hover:bg-white"
                        )}
                      >
                        {isSelected && (
                          <div className="absolute top-2 right-2 w-5 h-5 rounded-full bg-indigo-600 dark:bg-[#ff7a45] text-white flex items-center justify-center shadow-xs">
                            <CheckCircle size={12} />
                          </div>
                        )}
                        <div className="w-14 h-14 rounded-xl logo-white-surface border border-slate-100 dark:border-white/20 flex items-center justify-center p-2 shadow-xs">
                          {logoUrl && (
                            <img
                              src={logoUrl}
                              alt={club.name}
                              loading="lazy"
                              className="w-full h-full object-contain group-hover:scale-110 transition-transform"
                            />
                          )}
                        </div>
                        <div className="space-y-0.5 w-full min-w-0">
                          <span className="text-[9.5px] font-black text-slate-900 dark:text-white uppercase tracking-tight line-clamp-1 block">
                            {club.name}
                          </span>
                          <span className="text-[7.5px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider truncate block">
                            {club.league}
                          </span>
                        </div>
                      </button>
                    );
                  };

                  return (
                    <div className="space-y-6">
                      {officialClubs.length > 0 && (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between px-1">
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-emerald-500" />
                              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-700 dark:text-slate-200">
                                Official FC Mobile Clubs
                              </span>
                            </div>
                            <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-400">
                              {officialClubs.length} Clubs
                            </span>
                          </div>
                          <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                            {officialClubs.map(renderClubCard)}
                          </div>
                        </div>
                      )}

                      {unofficialClubs.length > 0 && (
                        <div className={cn("space-y-3", officialClubs.length > 0 && "pt-5 border-t border-slate-200/80 dark:border-white/12")}>
                          <div className="flex items-center justify-between px-1">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-amber-500" />
                                <span className="text-[10.5px] font-black uppercase tracking-[0.2em] text-amber-600 dark:text-amber-400 italic">
                                  Unofficial Clubs
                                </span>
                              </div>
                              <p className="text-[8px] font-bold text-slate-400 uppercase tracking-wider mt-0.5 ml-4">
                                Bangladesh • India • Indonesia • Japan • Malaysia & Global
                              </p>
                            </div>
                            <span className="px-2 py-0.5 rounded-lg bg-amber-500/12 border border-amber-500/25 text-[8px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-300">
                              {unofficialClubs.length} Clubs
                            </span>
                          </div>
                          <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                            {unofficialClubs.map(renderClubCard)}
                          </div>
                        </div>
                      )}

                      {nationalClubs.length > 0 && (
                        <div className={cn("space-y-3", (officialClubs.length > 0 || unofficialClubs.length > 0) && "pt-5 border-t border-slate-200/80 dark:border-white/12")}>
                          <div className="flex items-center justify-between px-1">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-cyan-500" />
                                <span className="text-[10.5px] font-black uppercase tracking-[0.2em] text-cyan-600 dark:text-cyan-400 italic">
                                  National Clubs
                                </span>
                              </div>
                              <p className="text-[8px] font-bold text-slate-400 uppercase tracking-wider mt-0.5 ml-4">
                                World & Asian National Football Teams
                              </p>
                            </div>
                            <span className="px-2 py-0.5 rounded-lg bg-cyan-500/12 border border-cyan-500/25 text-[8px] font-black uppercase tracking-wider text-cyan-600 dark:text-cyan-300">
                              {nationalClubs.length} Teams
                            </span>
                          </div>
                          <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                            {nationalClubs.map(renderClubCard)}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 solid-modal-header bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-3 shrink-0">
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                {isPublisherOrAdmin
                  ? 'Tap any league icon to set as your publisher profile picture'
                  : 'Tap any club crest to set as your profile picture'}
              </span>
              {selectedClub && (
                <button
                  type="button"
                  disabled={isSavingClub}
                  onClick={() => handleSelectClub('')}
                  className="px-3 py-1.5 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[8.5px] font-black uppercase tracking-wider hover:bg-rose-500/20 transition-colors"
                >
                  Reset Initials
                </button>
              )}
            </div>
          </motion.div>
        </div>,
        document.body
      )}
    </div>
  );
};
