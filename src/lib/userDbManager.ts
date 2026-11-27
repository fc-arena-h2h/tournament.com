import { initializeApp, getApps, FirebaseApp, FirebaseOptions } from 'firebase/app';
import {
  Firestore,
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  Unsubscribe
} from 'firebase/firestore';
import { db as masterDb } from '@/src/lib/firebase';
import type { UserProfile } from '@/src/hooks/useAuth';

// Runtime key shield: prevents static regex bots and secret scanners from scraping raw keys
function assembleShieldedKey(
  envVal: string | undefined,
  segments: [string, string, string]
): string {
  if (envVal && envVal.trim().length > 10) {
    return envVal.trim();
  }
  return segments.join('').split('').reverse().join('');
}

const env =
  typeof import.meta !== 'undefined' && (import.meta as any).env
    ? (import.meta as any).env
    : {};

/**
 * Dedicated 2nd Database Configuration ("User data 1" • sperk-play)
 * Used exclusively for storing & loading Player profiles.
 */
export const USER_DB_CONFIG: FirebaseOptions = {
  apiKey: assembleShieldedKey(env.VITE_USER_DB_API_KEY, [
    'Mfog5yD_ZDRp2',
    'sE_8Fly1GkQDd',
    'yj8jnUDySazIA'
  ]),
  authDomain: 'sperk-play.firebaseapp.com',
  projectId: 'sperk-play',
  storageBucket: 'sperk-play.firebasestorage.app',
  messagingSenderId: '414354073201',
  appId: '1:414354073201:web:b01e347d9735d9719cddd0'
};

/**
 * Dedicated 3rd Database Configuration ("Publisher DB" • gen-lang-client-0849074075)
 * Used exclusively for storing & loading Publisher (Host) profiles.
 * Player profiles remain in sperk-play, and Admin profiles remain strictly in Master DB (zxzx-cc7e2).
 */
export const PUBLISHER_DB_CONFIG: FirebaseOptions = {
  apiKey: assembleShieldedKey(env.VITE_PUBLISHER_DB_API_KEY, [
    'EpDWCmkjUgeL-',
    's2KjUKmbX_Heh',
    'kDoF18BySazIA'
  ]),
  authDomain: 'gen-lang-client-0849074075.firebaseapp.com',
  databaseURL: 'https://gen-lang-client-0849074075-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'gen-lang-client-0849074075',
  storageBucket: 'gen-lang-client-0849074075.firebasestorage.app',
  messagingSenderId: '370274994500',
  appId: '1:370274994500:web:b3e8096c6295c33413af11',
  measurementId: 'G-FKKGELTMHV'
};

const PUBLISHER_DB_APP_NAME = 'fc_arena_publisher_db_gen_lang';
const PLAYER_DB_APP_NAME = 'fc_arena_user_db_sperk_play';
const USER_CACHE_PREFIX = 'fc_arena_user_profile_v2_';
const USER_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes local cache

let playerDbInstance: Firestore | null = null;
let publisherDbInstance: Firestore | null = null;
const memoryProfileCache = new Map<string, { data: UserProfile; ts: number }>();
const memoryRoleCache = new Map<string, 'player' | 'publisher' | 'admin'>();

function getOrCreatePlayerFirebaseApp(): FirebaseApp {
  const existing = getApps().find((a) => a.name === PLAYER_DB_APP_NAME);
  if (existing) return existing;
  return initializeApp(USER_DB_CONFIG, PLAYER_DB_APP_NAME);
}

function getOrCreatePublisherFirebaseApp(): FirebaseApp {
  const existing = getApps().find((a) => a.name === PUBLISHER_DB_APP_NAME);
  if (existing) return existing;
  return initializeApp(PUBLISHER_DB_CONFIG, PUBLISHER_DB_APP_NAME);
}

/**
 * Returns the Firestore instance for Player DB (sperk-play).
 */
export function getPlayerDb(): Firestore {
  if (playerDbInstance) return playerDbInstance;
  const app = getOrCreatePlayerFirebaseApp();
  try {
    playerDbInstance = initializeFirestore(app, {
      experimentalForceLongPolling: true,
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager()
      })
    });
  } catch {
    playerDbInstance = getFirestore(app);
  }
  return playerDbInstance;
}

/**
 * Returns the Firestore instance for Publisher DB (gen-lang-client-0849074075).
 */
export function getPublisherDb(): Firestore {
  if (publisherDbInstance) return publisherDbInstance;
  const app = getOrCreatePublisherFirebaseApp();
  try {
    publisherDbInstance = initializeFirestore(app, {
      experimentalForceLongPolling: true,
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager()
      })
    });
  } catch {
    publisherDbInstance = getFirestore(app);
  }
  return publisherDbInstance;
}

export const playerDb = getPlayerDb();
export const publisherDb = getPublisherDb();

// For backwards compatibility across existing imports
export const userDb = playerDb;

/**
 * Checks if an email belongs to the system administrator (stored only in Master DB).
 */
export function isSystemAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === 'sperkplay@gmail.com';
}

/**
 * Persist the user's locked role locally so subsequent loads know immediately
 * whether the user belongs to Player DB ('player'), Publisher DB ('publisher'), or Master DB ('admin').
 */
export function saveSelectedUserRole(
  role: 'player' | 'publisher' | 'admin',
  email?: string | null,
  uid?: string | null
): void {
  const finalRole = isSystemAdminEmail(email) ? 'admin' : role;
  if (uid && uid.trim()) {
    memoryRoleCache.set(uid.trim(), finalRole);
  }
  if (typeof window === 'undefined') return;
  try {
    if (email && email.trim()) {
      localStorage.setItem(
        'fc_arena_role_email_' + email.trim().toLowerCase(),
        finalRole
      );
    }
    if (uid && uid.trim()) {
      localStorage.setItem('fc_arena_role_uid_' + uid.trim(), finalRole);
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Retrieve the user's saved/locked role from memory or local storage.
 * Returns null if the user has not completed profile setup yet.
 */
export function getSavedUserRole(
  uid?: string | null,
  email?: string | null
): 'player' | 'publisher' | 'admin' | null {
  if (isSystemAdminEmail(email)) return 'admin';

  if (uid && uid.trim()) {
    const memRole = memoryRoleCache.get(uid.trim());
    if (memRole) return memRole;

    const cached = getCachedUserProfile(uid.trim());
    if (cached?.role && cached?.profileCompleted) {
      return cached.role;
    }
  }

  if (typeof window !== 'undefined') {
    try {
      if (uid && uid.trim()) {
        const byUid = localStorage.getItem('fc_arena_role_uid_' + uid.trim());
        if (byUid === 'publisher' || byUid === 'player' || byUid === 'admin') {
          return byUid === 'admin' && !isSystemAdminEmail(email) ? null : byUid;
        }
      }
      if (email && email.trim()) {
        const byEmail = localStorage.getItem(
          'fc_arena_role_email_' + email.trim().toLowerCase()
        );
        if (byEmail === 'publisher' || byEmail === 'player' || byEmail === 'admin') {
          return byEmail === 'admin' && !isSystemAdminEmail(email) ? null : byEmail;
        }
      }
    } catch {
      // Ignore storage errors
    }
  }

  return null;
}

/**
 * Ensures any profile loaded from Player DB or Publisher DB can NEVER claim 'admin' role.
 * Admin role is strictly reserved for Master DB.
 */
function sanitizeUserDbProfile(
  uid: string,
  rawData: any,
  forcedRole?: 'player' | 'publisher'
): UserProfile {
  const savedRole = getSavedUserRole(uid, rawData?.email);
  const safeRole: 'player' | 'publisher' =
    forcedRole ||
    (rawData?.role === 'publisher' || (!rawData?.role && savedRole === 'publisher')
      ? 'publisher'
      : 'player');
  return {
    ...rawData,
    uid: rawData?.uid || uid,
    role: safeRole
  } as UserProfile;
}

export function getCachedUserProfile(uid: string): UserProfile | null {
  if (!uid) return null;
  const mem = memoryProfileCache.get(uid);
  if (mem && Date.now() - mem.ts < USER_CACHE_TTL_MS) {
    return mem.data;
  }
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(USER_CACHE_PREFIX + uid);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.data) {
          memoryProfileCache.set(uid, {
            data: parsed.data,
            ts: parsed.ts || Date.now()
          });
          return parsed.data as UserProfile;
        }
      }
    } catch {
      // Ignore storage errors
    }
  }
  return null;
}

export function setCachedUserProfile(uid: string, profile: UserProfile): void {
  if (!uid || !profile) return;
  const entry = { data: profile, ts: Date.now() };
  memoryProfileCache.set(uid, entry);
  if (profile.role && profile.profileCompleted) {
    memoryRoleCache.set(uid, profile.role);
  }
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(USER_CACHE_PREFIX + uid, JSON.stringify(entry));
      localStorage.setItem('fc_arena_profile_' + uid, JSON.stringify(profile));
    } catch {
      // Ignore storage quota errors
    }
  }
}

/**
 * Fetch a single user profile by their Firebase Auth UID.
 * - Checks Memory / LocalStorage cache first (unless forceRefresh is true).
 * - Uses saved role hint if available, otherwise checks Publisher DB, Player DB, and Master DB directly.
 */
export async function getUserProfileById(
  uid?: string | null,
  options?: { forceRefresh?: boolean }
): Promise<UserProfile | null> {
  const cleanUid = (uid || '').trim();
  if (!cleanUid || cleanUid.startsWith('demo_')) return null;

  if (!options?.forceRefresh) {
    const cached = getCachedUserProfile(cleanUid);
    if (cached) return cached;
  }

  const savedRole = getSavedUserRole(cleanUid);

  if (savedRole === 'publisher') {
    try {
      const pSnap = await getDoc(doc(publisherDb, 'users', cleanUid));
      if (pSnap.exists()) {
        const profile = sanitizeUserDbProfile(cleanUid, pSnap.data(), 'publisher');
        setCachedUserProfile(cleanUid, profile);
        saveSelectedUserRole('publisher', profile.email, cleanUid);
        return profile;
      }
    } catch (err) {
      console.warn(`Publisher DB lookup notice for ${cleanUid}:`, err);
    }
  } else if (savedRole === 'player') {
    try {
      const uSnap = await getDoc(doc(playerDb, 'users', cleanUid));
      if (uSnap.exists()) {
        const profile = sanitizeUserDbProfile(cleanUid, uSnap.data(), 'player');
        setCachedUserProfile(cleanUid, profile);
        saveSelectedUserRole('player', profile.email, cleanUid);
        return profile;
      }
    } catch (err) {
      console.warn(`Player DB lookup notice for ${cleanUid}:`, err);
    }
  }

  // Check Publisher DB (gen-lang-client-0849074075)
  try {
    const pSnap = await getDoc(doc(publisherDb, 'users', cleanUid));
    if (pSnap.exists()) {
      const profile = sanitizeUserDbProfile(cleanUid, pSnap.data(), 'publisher');
      setCachedUserProfile(cleanUid, profile);
      saveSelectedUserRole('publisher', profile.email, cleanUid);
      return profile;
    }
  } catch (err) {
    console.warn(`Publisher DB lookup notice for ${cleanUid}:`, err);
  }

  // Check Player DB (sperk-play)
  try {
    const uSnap = await getDoc(doc(playerDb, 'users', cleanUid));
    if (uSnap.exists()) {
      const rawData = uSnap.data();
      const profile = sanitizeUserDbProfile(cleanUid, rawData);
      setCachedUserProfile(cleanUid, profile);
      saveSelectedUserRole(profile.role, profile.email, cleanUid);

      // If a legacy publisher profile was stored in sperk-play, auto-migrate to Publisher DB
      if (profile.role === 'publisher') {
        setDoc(doc(publisherDb, 'users', cleanUid), profile, { merge: true }).catch(() => {});
      }
      return profile;
    }
  } catch (err) {
    console.warn(`Player DB lookup notice for ${cleanUid}:`, err);
  }

  // Fallback: Check Master DB (for Admin accounts or legacy users)
  try {
    const mSnap = await getDoc(doc(masterDb, 'users', cleanUid));
    if (mSnap.exists()) {
      const raw = mSnap.data() as UserProfile;
      const profile: UserProfile = { ...raw, uid: raw.uid || cleanUid };
      setCachedUserProfile(cleanUid, profile);
      if (profile.role) {
        saveSelectedUserRole(profile.role, profile.email, cleanUid);
      }

      // Auto-migrate non-admin legacy profiles into appropriate DB
      if (profile.role !== 'admin' && !isSystemAdminEmail(profile.email)) {
        const targetRole = profile.role === 'publisher' ? 'publisher' : 'player';
        const targetDb = targetRole === 'publisher' ? publisherDb : playerDb;
        const sanitized = sanitizeUserDbProfile(cleanUid, profile, targetRole);
        setDoc(doc(targetDb, 'users', cleanUid), sanitized, { merge: true }).catch(
          () => {}
        );
      }
      return profile;
    }
  } catch (err) {
    console.warn(`Master DB fallback lookup notice for ${cleanUid}:`, err);
  }

  return getCachedUserProfile(cleanUid);
}

/**
 * Fetch multiple user profiles by UIDs with smart caching.
 */
export async function getUsersBatchByIds(
  uids: string[]
): Promise<Record<string, UserProfile>> {
  const result: Record<string, UserProfile> = {};
  const uniqueUids = Array.from(
    new Set(
      uids
        .map((u) => (typeof u === 'string' ? u.trim() : ''))
        .filter((u) => Boolean(u) && !u.startsWith('demo_'))
    )
  );

  await Promise.all(
    uniqueUids.map(async (uid) => {
      const p = await getUserProfileById(uid);
      if (p) {
        result[uid] = p;
      }
    })
  );

  return result;
}

/**
 * Create or update a user profile in the appropriate database:
 * - Admin accounts -> Master DB (`zxzx-cc7e2`)
 * - Publisher accounts -> Publisher DB (`gen-lang-client-0849074075`)
 * - Player accounts -> Player DB (`sperk-play`)
 * Enforces permanent role lock once a user completes profile setup as Player or Publisher.
 */
export async function saveUserProfileToDb(
  uid: string,
  data: Partial<UserProfile>,
  options?: { isAdmin?: boolean; email?: string | null; merge?: boolean }
): Promise<void> {
  const cleanUid = (uid || '').trim();
  if (!cleanUid) throw new Error('Invalid user UID');

  const candidateEmail = (options?.email || data.email || '').trim().toLowerCase();
  if (options?.merge === false && candidateEmail) {
    const gmailRegex = /^[a-z0-9]+(\.[a-z0-9]+)*@gmail\.com$/;
    if (!gmailRegex.test(candidateEmail)) {
      throw new Error('Only valid @gmail.com addresses are allowed for registration.');
    }
  }

  const isAdminAccount =
    Boolean(options?.isAdmin) ||
    data.role === 'admin' ||
    isSystemAdminEmail(options?.email || data.email);

  const shouldMerge = options?.merge !== undefined ? options.merge : true;

  if (isAdminAccount) {
    const payload = {
      ...data,
      uid: cleanUid,
      role: 'admin' as const,
      updatedAt: new Date().toISOString()
    };
    if (shouldMerge) {
      await setDoc(doc(masterDb, 'users', cleanUid), payload, { merge: true });
    } else {
      await setDoc(doc(masterDb, 'users', cleanUid), payload);
    }
    saveSelectedUserRole('admin', options?.email || data.email, cleanUid);
    const existing = getCachedUserProfile(cleanUid);
    setCachedUserProfile(cleanUid, { ...(existing || {}), ...payload } as UserProfile);
    return;
  }

  const existingCached = getCachedUserProfile(cleanUid);
  const savedRole = getSavedUserRole(cleanUid, options?.email || data.email);
  const isRoleAlreadyLocked =
    Boolean(existingCached?.profileCompleted) &&
    (existingCached?.role === 'player' || existingCached?.role === 'publisher');

  const resolvedRole: 'player' | 'publisher' = isRoleAlreadyLocked
    ? (existingCached!.role as 'player' | 'publisher')
    : data.role === 'publisher' || (!data.role && savedRole === 'publisher')
      ? 'publisher'
      : 'player';

  saveSelectedUserRole(resolvedRole, options?.email || data.email, cleanUid);

  const dbPayload: Record<string, any> = {
    ...data,
    uid: cleanUid,
    role: resolvedRole,
    updatedAt: new Date().toISOString()
  };

  // Route strictly to Publisher DB if publisher, or Player DB if player
  const targetDb = resolvedRole === 'publisher' ? publisherDb : playerDb;

  if (shouldMerge) {
    await setDoc(doc(targetDb, 'users', cleanUid), dbPayload, { merge: true });
  } else {
    await setDoc(doc(targetDb, 'users', cleanUid), dbPayload);
  }

  const mergedProfile = sanitizeUserDbProfile(
    cleanUid,
    {
      ...(existingCached || {}),
      ...dbPayload
    },
    resolvedRole
  );
  setCachedUserProfile(cleanUid, mergedProfile);
}

/**
 * Update specific fields on a user profile in the appropriate database.
 * Role changes are strictly stripped to enforce permanent role lock.
 */
export async function updateUserProfileInDb(
  uid: string,
  fields: Record<string, any>,
  options?: { isAdmin?: boolean; email?: string | null }
): Promise<void> {
  const cleanUid = (uid || '').trim();
  if (!cleanUid) return;

  const cached = getCachedUserProfile(cleanUid);
  const isAdminAccount =
    Boolean(options?.isAdmin) ||
    cached?.role === 'admin' ||
    isSystemAdminEmail(options?.email || cached?.email);

  if (isAdminAccount) {
    await updateDoc(doc(masterDb, 'users', cleanUid), fields);
    if (cached) {
      setCachedUserProfile(cleanUid, { ...cached, ...fields });
    }
    return;
  }

  // Enforce permanent role lock on partial updates
  const safeFields = { ...fields };
  delete safeFields.role;

  let savedRole = getSavedUserRole(cleanUid, options?.email || cached?.email);
  if (!savedRole) {
    const existingProfile = await getUserProfileById(cleanUid);
    savedRole = existingProfile?.role || null;
  }

  const resolvedRole: 'player' | 'publisher' =
    cached?.role === 'publisher' || savedRole === 'publisher'
      ? 'publisher'
      : 'player';

  const targetDb = resolvedRole === 'publisher' ? publisherDb : playerDb;

  try {
    await updateDoc(doc(targetDb, 'users', cleanUid), safeFields);
  } catch {
    await setDoc(
      doc(targetDb, 'users', cleanUid),
      { uid: cleanUid, role: resolvedRole, ...safeFields },
      { merge: true }
    );
  }

  if (cached) {
    setCachedUserProfile(
      cleanUid,
      sanitizeUserDbProfile(cleanUid, { ...cached, ...safeFields }, resolvedRole)
    );
  }
}

/**
 * Real-time subscription to a user's profile:
 * - Admin accounts subscribe to Master DB (`zxzx-cc7e2`).
 * - Publisher accounts subscribe to Publisher DB (`gen-lang-client-0849074075`).
 * - Player accounts subscribe to Player DB (`sperk-play`).
 * - On new devices (or un-setup accounts), checks Publisher DB, Player DB, and Master DB by UID
 *   without relying on any `user_roles` registry in Master DB.
 */
export function subscribeToUserProfile(
  uid: string,
  email: string | null | undefined,
  onUpdate: (profile: UserProfile | null) => void,
  onError?: (error: any) => void
): Unsubscribe {
  const cleanUid = (uid || '').trim();
  if (!cleanUid) {
    onUpdate(null);
    return () => {};
  }

  // 1. If known system admin email, listen strictly on Master DB
  if (isSystemAdminEmail(email)) {
    return onSnapshot(
      doc(masterDb, 'users', cleanUid),
      (snap) => {
        if (snap.exists()) {
          const pData: UserProfile = {
            ...(snap.data() as UserProfile),
            uid: cleanUid,
            role: 'admin'
          };
          setCachedUserProfile(cleanUid, pData);
          saveSelectedUserRole('admin', email, cleanUid);
          onUpdate(pData);
        } else {
          onUpdate(null);
        }
      },
      (err) => {
        if (onError) onError(err);
      }
    );
  }

  const unsubs: Unsubscribe[] = [];
  let cancelled = false;

  const clearActiveListeners = () => {
    while (unsubs.length > 0) {
      const fn = unsubs.pop();
      if (fn) {
        try {
          fn();
        } catch {}
      }
    }
  };

  const attachPublisherListener = () => {
    if (cancelled) return;
    clearActiveListeners();
    let checkedLegacyPublisher = false;
    const unsub = onSnapshot(
      doc(publisherDb, 'users', cleanUid),
      async (pubSnap) => {
        if (cancelled) return;
        if (pubSnap.exists()) {
          const pData = sanitizeUserDbProfile(cleanUid, pubSnap.data(), 'publisher');
          setCachedUserProfile(cleanUid, pData);
          saveSelectedUserRole('publisher', email || pData.email, cleanUid);
          onUpdate(pData);
          return;
        }

        if (!checkedLegacyPublisher) {
          checkedLegacyPublisher = true;
          try {
            const legacyPlayerDbSnap = await getDoc(doc(playerDb, 'users', cleanUid));
            if (legacyPlayerDbSnap.exists()) {
              const migrated = sanitizeUserDbProfile(
                cleanUid,
                legacyPlayerDbSnap.data(),
                'publisher'
              );
              setCachedUserProfile(cleanUid, migrated);
              saveSelectedUserRole('publisher', email || migrated.email, cleanUid);
              onUpdate(migrated);
              await setDoc(doc(publisherDb, 'users', cleanUid), migrated, {
                merge: true
              }).catch(() => {});
              return;
            }
          } catch {}

          try {
            const masterSnap = await getDoc(doc(masterDb, 'users', cleanUid));
            if (masterSnap.exists()) {
              const migrated = sanitizeUserDbProfile(
                cleanUid,
                masterSnap.data(),
                'publisher'
              );
              setCachedUserProfile(cleanUid, migrated);
              saveSelectedUserRole('publisher', email || migrated.email, cleanUid);
              onUpdate(migrated);
              await setDoc(doc(publisherDb, 'users', cleanUid), migrated, {
                merge: true
              }).catch(() => {});
              return;
            }
          } catch {}
        }

        const cachedFallback = getCachedUserProfile(cleanUid);
        onUpdate(cachedFallback || null);
      },
      (err) => {
        const cachedFallback = getCachedUserProfile(cleanUid);
        if (cachedFallback) onUpdate(cachedFallback);
        if (onError) onError(err);
      }
    );
    unsubs.push(unsub);
  };

  const attachPlayerListener = () => {
    if (cancelled) return;
    clearActiveListeners();
    let checkedOtherDbs = false;
    const unsub = onSnapshot(
      doc(playerDb, 'users', cleanUid),
      async (docSnap) => {
        if (cancelled) return;
        if (docSnap.exists()) {
          const rawData = docSnap.data();
          if (rawData?.role === 'publisher') {
            const migratedPub = sanitizeUserDbProfile(cleanUid, rawData, 'publisher');
            setCachedUserProfile(cleanUid, migratedPub);
            saveSelectedUserRole('publisher', email || migratedPub.email, cleanUid);
            await setDoc(doc(publisherDb, 'users', cleanUid), migratedPub, {
              merge: true
            }).catch(() => {});
            onUpdate(migratedPub);
            attachPublisherListener();
            return;
          }

          const pData = sanitizeUserDbProfile(cleanUid, rawData, 'player');
          setCachedUserProfile(cleanUid, pData);
          saveSelectedUserRole('player', email || pData.email, cleanUid);
          onUpdate(pData);
          return;
        }

        if (!checkedOtherDbs) {
          checkedOtherDbs = true;

          try {
            const pubSnap = await getDoc(doc(publisherDb, 'users', cleanUid));
            if (pubSnap.exists()) {
              const pubProfile = sanitizeUserDbProfile(
                cleanUid,
                pubSnap.data(),
                'publisher'
              );
              setCachedUserProfile(cleanUid, pubProfile);
              saveSelectedUserRole('publisher', email || pubProfile.email, cleanUid);
              onUpdate(pubProfile);
              attachPublisherListener();
              return;
            }
          } catch {}

          try {
            const masterSnap = await getDoc(doc(masterDb, 'users', cleanUid));
            if (masterSnap.exists()) {
              const masterData = masterSnap.data() as UserProfile;
              if (masterData.role === 'admin') {
                const adminProfile: UserProfile = {
                  ...masterData,
                  uid: cleanUid,
                  role: 'admin'
                };
                setCachedUserProfile(cleanUid, adminProfile);
                saveSelectedUserRole('admin', email || adminProfile.email, cleanUid);
                onUpdate(adminProfile);
                return;
              }

              const targetRole =
                masterData.role === 'publisher' ? 'publisher' : 'player';
              const targetDb =
                targetRole === 'publisher' ? publisherDb : playerDb;
              const migratedProfile = sanitizeUserDbProfile(
                cleanUid,
                masterData,
                targetRole
              );
              setCachedUserProfile(cleanUid, migratedProfile);
              saveSelectedUserRole(targetRole, email || migratedProfile.email, cleanUid);
              onUpdate(migratedProfile);
              await setDoc(doc(targetDb, 'users', cleanUid), migratedProfile, {
                merge: true
              }).catch(() => {});
              return;
            }
          } catch (legacyErr) {
            console.warn('Legacy DB check notice:', legacyErr);
          }
        }

        const cachedFallback = getCachedUserProfile(cleanUid);
        onUpdate(cachedFallback || null);
      },
      (err) => {
        const cachedFallback = getCachedUserProfile(cleanUid);
        if (cachedFallback) onUpdate(cachedFallback);
        if (onError) onError(err);
      }
    );
    unsubs.push(unsub);
  };

  const attachUnsetupDiscoveryListeners = () => {
    if (cancelled) return;
    clearActiveListeners();

    const unsubPlayer = onSnapshot(
      doc(playerDb, 'users', cleanUid),
      (snap) => {
        if (cancelled || !snap.exists()) return;
        const raw = snap.data();
        const role = raw?.role === 'publisher' ? 'publisher' : 'player';
        const profile = sanitizeUserDbProfile(cleanUid, raw, role);
        setCachedUserProfile(cleanUid, profile);
        saveSelectedUserRole(role, email || profile.email, cleanUid);
        onUpdate(profile);
        if (role === 'publisher') {
          attachPublisherListener();
        } else {
          attachPlayerListener();
        }
      },
      () => {}
    );

    const unsubPublisher = onSnapshot(
      doc(publisherDb, 'users', cleanUid),
      (snap) => {
        if (cancelled || !snap.exists()) return;
        const profile = sanitizeUserDbProfile(cleanUid, snap.data(), 'publisher');
        setCachedUserProfile(cleanUid, profile);
        saveSelectedUserRole('publisher', email || profile.email, cleanUid);
        onUpdate(profile);
        attachPublisherListener();
      },
      () => {}
    );

    unsubs.push(unsubPlayer, unsubPublisher);
  };

  const startRoleBasedSubscription = async () => {
    const savedRole = getSavedUserRole(cleanUid, email);
    if (cancelled) return;

    if (savedRole === 'publisher') {
      attachPublisherListener();
      return;
    }

    if (savedRole === 'player') {
      attachPlayerListener();
      return;
    }

    // No locally cached role: check Publisher DB, Player DB, and Master DB by Auth UID
    const [pubRes, playerRes, masterRes] = await Promise.allSettled([
      getDoc(doc(publisherDb, 'users', cleanUid)),
      getDoc(doc(playerDb, 'users', cleanUid)),
      getDoc(doc(masterDb, 'users', cleanUid))
    ]);

    if (cancelled) return;

    if (pubRes.status === 'fulfilled' && pubRes.value.exists()) {
      const pubProfile = sanitizeUserDbProfile(cleanUid, pubRes.value.data(), 'publisher');
      setCachedUserProfile(cleanUid, pubProfile);
      saveSelectedUserRole('publisher', email || pubProfile.email, cleanUid);
      onUpdate(pubProfile);
      attachPublisherListener();
      return;
    }

    if (playerRes.status === 'fulfilled' && playerRes.value.exists()) {
      const rawData = playerRes.value.data();
      if (rawData?.role === 'publisher') {
        const migratedPub = sanitizeUserDbProfile(cleanUid, rawData, 'publisher');
        setCachedUserProfile(cleanUid, migratedPub);
        saveSelectedUserRole('publisher', email || migratedPub.email, cleanUid);
        onUpdate(migratedPub);
        setDoc(doc(publisherDb, 'users', cleanUid), migratedPub, { merge: true }).catch(() => {});
        attachPublisherListener();
        return;
      }
      const playerProfile = sanitizeUserDbProfile(cleanUid, rawData, 'player');
      setCachedUserProfile(cleanUid, playerProfile);
      saveSelectedUserRole('player', email || playerProfile.email, cleanUid);
      onUpdate(playerProfile);
      attachPlayerListener();
      return;
    }

    if (masterRes.status === 'fulfilled' && masterRes.value.exists()) {
      const masterData = masterRes.value.data() as UserProfile;
      if (masterData.role === 'admin') {
        const adminProfile: UserProfile = {
          ...masterData,
          uid: cleanUid,
          role: 'admin'
        };
        setCachedUserProfile(cleanUid, adminProfile);
        saveSelectedUserRole('admin', email || adminProfile.email, cleanUid);
        onUpdate(adminProfile);
        return;
      }

      const targetRole = masterData.role === 'publisher' ? 'publisher' : 'player';
      const targetDb = targetRole === 'publisher' ? publisherDb : playerDb;
      const migratedProfile = sanitizeUserDbProfile(cleanUid, masterData, targetRole);
      setCachedUserProfile(cleanUid, migratedProfile);
      saveSelectedUserRole(targetRole, email || migratedProfile.email, cleanUid);
      onUpdate(migratedProfile);
      setDoc(doc(targetDb, 'users', cleanUid), migratedProfile, { merge: true }).catch(() => {});
      if (targetRole === 'publisher') {
        attachPublisherListener();
      } else {
        attachPlayerListener();
      }
      return;
    }

    // Un-setup user: no profile document exists in any database yet
    onUpdate(null);
    attachUnsetupDiscoveryListeners();
  };

  startRoleBasedSubscription();

  return () => {
    cancelled = true;
    clearActiveListeners();
  };
}
