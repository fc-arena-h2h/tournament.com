import React, { useState } from 'react';
import { Card, Button, Input } from '@/src/components/ui/Primitives';
import {
  Shield,
  ArrowRight,
  ArrowLeft,
  Phone,
  User,
  Hash,
  Award,
  Facebook,
  MessageSquare,
  AlertCircle,
  CheckCircle2,
  Gamepad2,
  Trophy,
  Lock
} from 'lucide-react';
import { auth } from '@/src/lib/firebase';
import {
  saveUserProfileToDb,
  isSystemAdminEmail,
  saveSelectedUserRole,
  setCachedUserProfile
} from '@/src/lib/userDbManager';
import type { UserProfile } from '@/src/hooks/useAuth';
import { signOut } from 'firebase/auth';

interface SetupProfileProps {
  user: any;
  profile?: UserProfile | null;
  onClose?: () => void;
  onComplete?: () => void;
}

export const SetupProfile = ({ user, profile, onClose, onComplete }: SetupProfileProps) => {
  const isSystemAdmin = isSystemAdminEmail(user?.email);

  // If the user already completed setup once, their role is permanently locked
  const lockedRole: 'player' | 'publisher' | 'admin' | null = isSystemAdmin
    ? 'admin'
    : (profile?.profileCompleted || (profile?.inGameName?.trim() && profile?.fbUrl?.trim())) &&
        (profile?.role === 'player' || profile?.role === 'publisher')
      ? profile.role
      : null;

  const [selectedRole, setSelectedRole] = useState<'player' | 'publisher' | 'admin' | null>(
    lockedRole
  );

  const [formData, setFormData] = useState({
    inGameName: profile?.inGameName || '',
    inGameUID: profile?.inGameUID || '',
    ovr: profile?.ovr || '',
    fbUrl: profile?.fbUrl || '',
    leagueMessengerGroupLink: profile?.leagueMessengerGroupLink || '',
    phone: profile?.whatsappNumber || profile?.phone || '',
    leagueName:
      profile?.leagueName || (isSystemAdmin ? 'FC Arena Official' : '')
  });

  const [uidHint, setUidHint] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const validateFacebookLink = (rawUrl: string): { valid: boolean; message: string } => {
    const trimmed = rawUrl.trim();
    if (!trimmed) {
      return { valid: false, message: 'Facebook profile or Messenger link is required.' };
    }
    const lower = trimmed.toLowerCase();
    if (!lower.startsWith('https://')) {
      return {
        valid: false,
        message: 'Link must start with https:// (e.g., https://facebook.com/username)'
      };
    }
    const hasFbDomain =
      lower.includes('facebook.com/') ||
      lower.includes('fb.com/') ||
      lower.includes('fb.me/') ||
      lower.includes('m.me/') ||
      lower.includes('messenger.com/');
    if (!hasFbDomain) {
      return {
        valid: false,
        message: 'Link must contain facebook.com or m.me (e.g., https://facebook.com/username)'
      };
    }
    return { valid: true, message: 'Valid link' };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRole) return;
    setError('');

    const activeRole = lockedRole || selectedRole;

    if (!formData.inGameName.trim()) {
      setError(
        activeRole === 'player'
          ? 'Please enter your In-Game Name.'
          : activeRole === 'publisher'
            ? 'Please enter your Host / Organizer Name.'
            : 'Please enter your Admin Display Name.'
      );
      return;
    }

    if (activeRole === 'player') {
      const cleanUid = formData.inGameUID.trim();
      if (!cleanUid || !/^\d+$/.test(cleanUid)) {
        setError('In-Game UID must contain numbers only (0-9).');
        return;
      }
    }

    if (activeRole === 'publisher' && !formData.leagueName.trim()) {
      setError('Please enter your Organization or League Name.');
      return;
    }

    const fbValidation = validateFacebookLink(formData.fbUrl);
    if (!fbValidation.valid) {
      setError(fbValidation.message);
      return;
    }

    setLoading(true);
    try {
      const finalRole: 'player' | 'publisher' | 'admin' = isSystemAdmin
        ? 'admin'
        : activeRole === 'publisher'
          ? 'publisher'
          : 'player';

      const updatedProfile: UserProfile = {
        uid: user.uid,
        email: (user.email || profile?.email || '').toLowerCase(),
        role: finalRole,
        inGameName: formData.inGameName.trim(),
        inGameUID:
          finalRole === 'player'
            ? formData.inGameUID.trim().replace(/\D/g, '')
            : '',
        ovr:
          finalRole === 'player'
            ? formData.ovr.trim().replace(/\D/g, '').slice(0, 3)
            : '',
        clubId: profile?.clubId || '',
        fbUrl: formData.fbUrl.trim(),
        messengerLink: formData.fbUrl.trim(),
        leagueMessengerGroupLink:
          finalRole === 'publisher' ? formData.leagueMessengerGroupLink.trim() : '',
        phone: formData.phone.trim(),
        whatsappNumber: formData.phone.trim(),
        leagueName:
          finalRole === 'publisher'
            ? formData.leagueName.trim()
            : finalRole === 'admin'
              ? formData.leagueName.trim() || 'FC Arena Official'
              : '',
        profileCompleted: true,
        createdAt: profile?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      // Lock role & update local cache immediately
      saveSelectedUserRole(finalRole, user.email, user.uid);
      setCachedUserProfile(user.uid, updatedProfile);

      await saveUserProfileToDb(user.uid, updatedProfile, {
        isAdmin: isSystemAdmin,
        email: user.email,
        merge: false
      });

      if (onComplete) {
        onComplete();
      }
    } catch (err: any) {
      console.error(err);
      setError(err?.message || 'Failed to save profile. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Step 1: Two-Section Role Choice (Join as a Player / Join as a Publisher)
  if (!selectedRole) {
    return (
      <div className="min-h-screen bg-soft-bg p-4 sm:p-8 flex flex-col items-center justify-center">
        <div className="max-w-lg w-full space-y-6 my-4">
          {onClose && (
            <div className="flex items-center justify-start">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl nm-flat text-[10px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-[#ff7a45] transition-colors"
              >
                <ArrowLeft size={14} />
                Back to Arena
              </button>
            </div>
          )}

          <div className="flex flex-col items-center text-center space-y-3">
            <div className="w-20 h-20 rounded-[2rem] nm-flat flex items-center justify-center text-indigo-500 dark:text-[#ff7a45]">
              <Shield size={34} />
            </div>
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/25 text-indigo-600 dark:text-cyan-400">
                <CheckCircle2 size={12} />
                <span className="text-[9px] font-black uppercase tracking-[0.2em]">
                  Setup Your Profile
                </span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-white uppercase italic tracking-tight">
                Choose Your Role
              </h2>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest max-w-sm mx-auto leading-relaxed">
                Select how you want to participate in FC Arena. Each role stores your profile in its dedicated database.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {/* Section 1: Join as a Player */}
            <Card
              onClick={() => {
                setError('');
                setSelectedRole('player');
              }}
              className="p-6 cursor-pointer border-2 border-white/70 dark:border-white/15 hover:border-emerald-400/70 dark:hover:border-emerald-400/60 transition-all group active:scale-[0.99]"
            >
              <div className="flex items-start gap-4">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25 shrink-0 group-hover:scale-105 transition-transform">
                  <Gamepad2 size={26} />
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-black text-slate-900 dark:text-white uppercase italic tracking-tight">
                      Join as a Player
                    </h3>
                    <ArrowRight
                      size={18}
                      className="text-emerald-500 group-hover:translate-x-1 transition-transform shrink-0"
                    />
                  </div>
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-300 leading-relaxed">
                    Enter public &amp; invited FC Mobile tournaments, report match scores, and track your competitive stats.
                  </p>
                  <div className="pt-1 flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/12 border border-emerald-500/25 text-[8.5px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
                      Player Database
                    </span>
                    <span className="text-[8.5px] font-bold text-slate-400 uppercase tracking-wider">
                      Requires In-Game UID &amp; FB Link
                    </span>
                  </div>
                </div>
              </div>
            </Card>

            {/* Section 2: Join as a Publisher */}
            <Card
              onClick={() => {
                setError('');
                setSelectedRole('publisher');
              }}
              className="p-6 cursor-pointer border-2 border-white/70 dark:border-white/15 hover:border-indigo-400/70 dark:hover:border-[#ff7a45]/60 transition-all group active:scale-[0.99]"
            >
              <div className="flex items-start gap-4">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-600 via-purple-600 to-pink-500 dark:from-[#ff7a45] dark:via-[#ec4899] dark:to-[#8b5cf6] text-white flex items-center justify-center shadow-lg shadow-indigo-500/25 shrink-0 group-hover:scale-105 transition-transform">
                  <Trophy size={26} />
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-black text-slate-900 dark:text-white uppercase italic tracking-tight">
                      Join as a Publisher
                    </h3>
                    <ArrowRight
                      size={18}
                      className="text-indigo-500 dark:text-[#ff7a45] group-hover:translate-x-1 transition-transform shrink-0"
                    />
                  </div>
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-300 leading-relaxed">
                    Host official tournaments, verify players, manage group &amp; knockout brackets, and run your league.
                  </p>
                  <div className="pt-1 flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-lg bg-indigo-500/12 dark:bg-[#ff7a45]/15 border border-indigo-500/25 dark:border-[#ff7a45]/30 text-[8.5px] font-black uppercase tracking-wider text-indigo-600 dark:text-[#ff7a45]">
                      Publisher Database
                    </span>
                    <span className="text-[8.5px] font-bold text-slate-400 uppercase tracking-wider">
                      Requires League Name &amp; FB Link
                    </span>
                  </div>
                </div>
              </div>
            </Card>
          </div>

          <div className="p-3.5 rounded-2xl bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-400/25 flex items-center gap-2.5">
            <Lock size={15} className="text-amber-600 dark:text-amber-300 shrink-0" />
            <p className="text-[9.5px] font-bold text-amber-800 dark:text-amber-200 leading-relaxed">
              Role Lock Policy: Once you complete your setup, your chosen role will be permanently locked to this account.
            </p>
          </div>

          <div className="flex items-center justify-center gap-6 pt-1">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="text-[9.5px] font-black text-slate-500 uppercase tracking-widest hover:text-indigo-600 transition-colors"
              >
                Continue Browsing
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                await signOut(auth);
                window.location.reload();
              }}
              className="text-[9.5px] font-black text-slate-400 uppercase tracking-widest hover:text-rose-500 transition-colors"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeRole = lockedRole || selectedRole;

  const roleBadgeLabel =
    activeRole === 'admin'
      ? 'System Admin Profile'
      : activeRole === 'publisher'
        ? 'Join as a Publisher'
        : 'Join as a Player';

  const roleSubtitle =
    activeRole === 'admin'
      ? 'Complete your administrator details'
      : activeRole === 'publisher'
        ? 'Set up your tournament organizer identity'
        : 'Register your FC Mobile player identity';

  return (
    <div className="min-h-screen bg-soft-bg p-4 sm:p-8 flex flex-col items-center justify-center">
      <div className="max-w-md w-full space-y-6 my-4">
        <div className="flex items-center justify-between">
          {!lockedRole ? (
            <button
              type="button"
              onClick={() => {
                setError('');
                setSelectedRole(null);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl nm-flat text-[9.5px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-200 hover:text-indigo-600 transition-colors"
            >
              <ArrowLeft size={14} />
              Change Role
            </button>
          ) : (
            <div />
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="text-[9.5px] font-black uppercase tracking-widest text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors"
            >
              Back to Arena
            </button>
          )}
        </div>

        <div className="flex flex-col items-center text-center space-y-3">
          <div className="w-20 h-20 rounded-[2rem] nm-flat flex items-center justify-center text-indigo-500 dark:text-[#ff7a45]">
            {activeRole === 'publisher' ? <Trophy size={34} /> : <Gamepad2 size={34} />}
          </div>
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/25 text-indigo-600 dark:text-cyan-400">
              <CheckCircle2 size={12} />
              <span className="text-[9px] font-black uppercase tracking-[0.2em]">
                {roleBadgeLabel}
              </span>
            </div>
            <h2 className="text-2xl font-black text-slate-800 dark:text-white uppercase italic tracking-tight">
              Complete Setup
            </h2>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
              {roleSubtitle}
            </p>
          </div>
        </div>

        <Card className="p-6 sm:p-8 space-y-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="nm-inset p-3.5 rounded-2xl border border-rose-200 text-rose-600 dark:text-rose-400 text-[10px] font-bold text-center flex items-center justify-center gap-2">
                <AlertCircle size={14} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Name Field (Role-specific label) */}
            <div className="space-y-2">
              <label className="text-[9px] font-black text-slate-500 dark:text-slate-300 uppercase tracking-widest ml-4 flex items-center gap-1.5">
                <User size={12} className="text-indigo-500" />
                {activeRole === 'player'
                  ? 'Your In-Game Name'
                  : activeRole === 'publisher'
                    ? 'Your Name (Host Name)'
                    : 'Admin Display Name'}
              </label>
              <Input
                placeholder={
                  activeRole === 'player'
                    ? 'Enter your FC Mobile In-Game Name'
                    : activeRole === 'publisher'
                      ? 'Enter your full name or host handle'
                      : 'Enter admin display name'
                }
                required
                value={formData.inGameName}
                onChange={(e) => setFormData({ ...formData, inGameName: e.target.value })}
              />
            </div>

            {/* Role-Specific Primary Field */}
            {activeRole === 'player' ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-2">
                  <label className="text-[9px] font-black text-slate-500 dark:text-slate-300 uppercase tracking-widest ml-4 flex items-center gap-1.5">
                    <Hash size={12} className="text-emerald-500" />
                    In-Game UID (Numbers Only)
                  </label>
                  <Input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="Numeric FC Mobile UID"
                    required
                    value={formData.inGameUID}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const digitsOnly = raw.replace(/\D/g, '');
                      if (raw !== digitsOnly) {
                        setUidHint('Only numbers (0-9) are allowed in Game UID.');
                      } else {
                        setUidHint('');
                      }
                      setFormData({ ...formData, inGameUID: digitsOnly });
                    }}
                  />
                  {uidHint && (
                    <p className="text-[9px] font-black text-amber-600 dark:text-amber-400 uppercase tracking-wider ml-4">
                      {uidHint}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="text-[9px] font-black text-slate-500 dark:text-slate-300 uppercase tracking-widest ml-4 flex items-center gap-1.5">
                    Team OVR
                  </label>
                  <Input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={3}
                    placeholder="e.g. 108"
                    value={formData.ovr}
                    onChange={(e) => {
                      const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 3);
                      setFormData({ ...formData, ovr: digitsOnly });
                    }}
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="text-[9px] font-black text-slate-500 dark:text-slate-300 uppercase tracking-widest ml-4 flex items-center gap-1.5">
                  <Award size={12} className="text-emerald-500" />
                  {activeRole === 'publisher'
                    ? 'Organization / League Name'
                    : 'Official Organization Title'}
                </label>
                <Input
                  placeholder={
                    activeRole === 'publisher'
                      ? 'Enter your League or Club Name'
                      : 'FC Arena Official'
                  }
                  required={activeRole === 'publisher'}
                  value={formData.leagueName}
                  onChange={(e) => setFormData({ ...formData, leagueName: e.target.value })}
                />
              </div>
            )}

            {/* Facebook / Messenger Profile Link */}
            <div className="space-y-2">
              <label className="text-[9px] font-black text-slate-500 dark:text-slate-300 uppercase tracking-widest ml-4 flex items-center gap-1.5">
                <Facebook size={12} className="text-blue-500" />
                {activeRole === 'publisher'
                  ? 'Facebook Profile / Page URL'
                  : 'Facebook Profile / Messenger URL'}
              </label>
              <Input
                type="url"
                placeholder="https://facebook.com/your.profile"
                required
                value={formData.fbUrl}
                onChange={(e) => setFormData({ ...formData, fbUrl: e.target.value })}
              />
            </div>

            {/* Optional League Messenger Group Link for Publishers */}
            {activeRole === 'publisher' && (
              <div className="space-y-2">
                <label className="text-[9px] font-black text-slate-500 dark:text-slate-300 uppercase tracking-widest ml-4 flex items-center gap-1.5">
                  <MessageSquare size={12} className="text-indigo-500" />
                  League Messenger Group Link (Optional)
                </label>
                <Input
                  type="url"
                  placeholder="https://m.me/j/..."
                  value={formData.leagueMessengerGroupLink}
                  onChange={(e) =>
                    setFormData({ ...formData, leagueMessengerGroupLink: e.target.value })
                  }
                />
              </div>
            )}

            {/* Mobile / WhatsApp Number */}
            <div className="space-y-2">
              <label className="text-[9px] font-black text-slate-500 dark:text-slate-300 uppercase tracking-widest ml-4 flex items-center gap-1.5">
                <Phone size={12} className="text-emerald-500" />
                Mobile / WhatsApp Number (Optional)
              </label>
              <Input
                type="tel"
                placeholder="017XXXXXXXX or +880..."
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              />
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="w-full h-16 rounded-[2.2rem] mt-4 font-black uppercase text-[11px]"
            >
              {loading ? 'Saving Profile...' : 'Complete & Lock Role'}
              <ArrowRight size={18} className="ml-2" />
            </Button>
          </form>

          <div className="flex items-center justify-center gap-6">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="text-[9px] font-black text-slate-500 uppercase tracking-widest hover:text-indigo-600 transition-colors"
              >
                Cancel
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                await signOut(auth);
                window.location.reload();
              }}
              className="text-[9px] font-black text-slate-400 uppercase tracking-widest hover:text-rose-500 transition-colors"
            >
              Sign Out
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
};
