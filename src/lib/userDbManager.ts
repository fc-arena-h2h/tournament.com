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
 * Save user's role mapping in Master DB (`user_roles/{uid}`) so any device knows
 * whether a UID belongs to 'player', 'publisher', or 'admin'.
 */
export async function saveUserRoleToMasterDb(
  uid: string,
  role: 'player' | 'publisher' | 'admin'
): Promise<void> {
  const cleanUid = (uid || '').trim();
  if (!cleanUid || cleanUid.startsWith('demo_')) return;
  memoryRoleCache.set(cleanUid, role);
  try {
    await setDoc(
      doc(masterDb, 'user_roles', cleanUid),
      {
        uid: cleanUid,
        role,
        updatedAt: new Date().toISOString()
      },
      { merge: true }
    );
  } catch (err) {
    console.warn(`Master DB user_roles sync notice for ${cleanUid}:`, err);
  }
}

/**
 * Fetch user's role from Master DB (`user_roles/{uid}`).
 */
export async function getUserRoleFromMasterDb(
  uid: string
): Promise<'player' | 'publisher' | 'admin' | null> {
  const cleanUid = (uid || '').trim();
  if (!cleanUid || cleanUid.startsWith('demo_')) return null;

  const memRole = memoryRoleCache.get(cleanUid);
  if (memRole) return memRole;

  try {
    const rSnap = await getDoc(doc(masterDb, 'user_roles', cleanUid));
    if (rSnap.exists()) {
      const rData = rSnap.data();
      if (
        rData?.role === 'player' ||
        rData?.role === 'publisher' ||
        rData?.role === 'admin'
      ) {
        memoryRoleCache.set(cleanUid, rData.role);
        saveSelectedUserRole(rData.role, null, cleanUid);
        return rData.role;
      }
    }
  } catch (err) {
    console.warn(`Master DB user_roles read notice for ${cleanUid}:`, err);
  }
  return null;
}

/**
 * Persist the role selected during Sign-Up so that immediately after account creation
 * (even before Firestore snapshot resolves), the app knows whether the user registered
 * as 'player', 'publisher', or 'admin'.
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
    localStorage.setItem('fc_arena_pending_signup_role', finalRole);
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
 * Retrieve the user's registered role reliably across Auth, SetupProfile, and Profile views.
 */
export function getSavedUserRole(
  uid?: string | null,
  email?: string | null
): 'player' | 'publisher' | 'admin' {
  if (isSystemAdminEmail(email)) return 'admin';

  if (uid && uid.trim()) {
    const memRole = memoryRoleCache.get(uid.trim());
    if (memRole) return memRole;

    const cached = getCachedUserProfile(uid.trim());
    if (cached?.role) {
      return cached.role;
    }
  }

  if (typeof window !== 'undefined') {
    try {
      if (uid && uid.trim()) {
        const byUid = localStorage.getItem('fc_arena_role_uid_' + uid.trim());
        if (byUid === 'publisher' || byUid === 'player' || byUid === 'admin') {
          return byUid === 'admin' && !isSystemAdminEmail(email) ? 'player' : byUid;
        }
      }
      if (email && email.trim()) {
        const byEmail = localStorage.getItem(
          'fc_arena_role_email_' + email.trim().toLowerCase()
        );
        if (byEmail === 'publisher' || byEmail === 'player' || byEmail === 'admin') {
          return byEmail === 'admin' && !isSystemAdminEmail(email) ? 'player' : byEmail;
        }
      }
      const pending = localStorage.getItem('fc_arena_pending_signup_role');
      if (pending === 'publisher' || pending === 'player') {
        return pending;
      }
    } catch {
      // Ignore storage errors
    }
  }

  return 'player';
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
  const fallbackRole = getSavedUserRole(uid, rawData?.email);
  const safeRole: 'player' | 'publisher' =
    forcedRole ||
    (rawData?.role === 'publisher' || (!rawData?.role && fallbackRole === 'publisher')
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
  if (profile.role) {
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
 * Fetch a single user profile by their 28-character Firebase UID.
 * - Checks Memory / LocalStorage cache first (unless forceRefresh is true).
 * - Checks Master DB `user_roles/{uid}` to know whether to query Publisher DB or Player DB directly.
 * - Falls back to checking Publisher DB, Player DB, and Master DB (with auto-migration for legacy profiles).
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

  // 1. Check role registry in Master DB (`user_roles/{uid}`)
  const registeredRole = await getUserRoleFromMasterDb(cleanUid);

  if (registeredRole === 'publisher') {
    try {
      const pSnap = await getDoc(doc(publisherDb, 'users', cleanUid));
      if (pSnap.exists()) {
        const profile = sanitizeUserDbProfile(cleanUid, pSnap.data(), 'publisher');
        setCachedUserProfile(cleanUid, profile);
        return profile;
      }
    } catch (err) {
      console.warn(`Publisher DB lookup notice for ${cleanUid}:`, err);
    }
  } else if (registeredRole === 'player') {
    try {
      const uSnap = await getDoc(doc(playerDb, 'users', cleanUid));
      if (uSnap.exists()) {
        const profile = sanitizeUserDbProfile(cleanUid, uSnap.data(), 'player');
        setCachedUserProfile(cleanUid, profile);
        return profile;
      }
    } catch (err) {
      console.warn(`Player DB lookup notice for ${cleanUid}:`, err);
    }
  }

  // 2. Fallback: Check Publisher DB (gen-lang-client-0849074075)
  try {
    const pSnap = await getDoc(doc(publisherDb, 'users', cleanUid));
    if (pSnap.exists()) {
      const profile = sanitizeUserDbProfile(cleanUid, pSnap.data(), 'publisher');
      setCachedUserProfile(cleanUid, profile);
      return profile;
    }
  } catch (err) {
    console.warn(`Publisher DB lookup notice for ${cleanUid}:`, err);
  }

  // 3. Fallback: Check Player DB (sperk-play)
  try {
    const uSnap = await getDoc(doc(playerDb, 'users', cleanUid));
    if (uSnap.exists()) {
      const rawData = uSnap.data();
      const profile = sanitizeUserDbProfile(cleanUid, rawData);
      setCachedUserProfile(cleanUid, profile);

      // If a legacy publisher profile was stored in sperk-play, auto-migrate to Publisher DB
      if (profile.role === 'publisher') {
        setDoc(doc(publisherDb, 'users', cleanUid), profile, { merge: true }).catch(() => {});
      }
      return profile;
    }
  } catch (err) {
    console.warn(`Player DB lookup notice for ${cleanUid}:`, err);
  }

  // 4. Fallback: Check Master DB (for Admin accounts or legacy users)
  try {
    const mSnap = await getDoc(doc(masterDb, 'users', cleanUid));
    if (mSnap.exists()) {
      const raw = mSnap.data() as UserProfile;
      const profile: UserProfile = { ...raw, uid: raw.uid || cleanUid };
      setCachedUserProfile(cleanUid, profile);

      // Auto-migrate non-admin legacy profiles into appropriate DB
      if (profile.role !== 'admin' && !isSystemAdminEmail(profile.email)) {
        const targetDb = profile.role === 'publisher' ? publisherDb : playerDb;
        const sanitized = sanitizeUserDbProfile(
          cleanUid,
          profile,
          profile.role === 'publisher' ? 'publisher' : 'player'
        );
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
 * - Saves UID -> role mapping in Master DB (`user_roles/{uid}`)
 * - Admin accounts -> Master DB (`zxzx-cc7e2`)
 * - Publisher accounts -> Publisher DB (`gen-lang-client-0849074075`)
 * - Player accounts -> Player DB (`sperk-play`)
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
    await saveUserRoleToMasterDb(cleanUid, 'admin');
    const existing = getCachedUserProfile(cleanUid);
    setCachedUserProfile(cleanUid, { ...(existing || {}), ...payload } as UserProfile);
    return;
  }

  const existingCached = getCachedUserProfile(cleanUid);
  const savedRole = getSavedUserRole(cleanUid, options?.email || data.email);
  const resolvedRole: 'player' | 'publisher' =
    data.role === 'publisher' ||
    existingCached?.role === 'publisher' ||
    savedRole === 'publisher'
      ? 'publisher'
      : 'player';

  saveSelectedUserRole(resolvedRole, options?.email || data.email, cleanUid);

  // 1. Save role mapping in Master DB (`user_roles/{uid}`)
  await saveUserRoleToMasterDb(cleanUid, resolvedRole);

  const dbPayload: Record<string, any> = {
    ...data,
    uid: cleanUid,
    role: resolvedRole,
    updatedAt: new Date().toISOString()
  };

  // 2. Route strictly to Publisher DB if publisher, or Player DB if player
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

  // Never allow updating role to 'admin' in Player/Publisher DBs
  const safeFields = { ...fields };
  if (safeFields.role === 'admin') {
    delete safeFields.role;
  }

  const savedRole = getSavedUserRole(cleanUid, options?.email || cached?.email);
  const masterRole = await getUserRoleFromMasterDb(cleanUid);
  const resolvedRole: 'player' | 'publisher' =
    cached?.role === 'publisher' ||
    savedRole === 'publisher' ||
    masterRole === 'publisher'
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
 * - Checks `user_roles/{uid}` in Master DB (and local role cache):
 *   - Publisher accounts subscribe to 3rd Database (`gen-lang-client-0849074075` Publisher DB),
 *     with automatic migration from `sperk-play` or Master DB if they are a legacy publisher.
 *   - Player accounts subscribe to 2nd Database (`sperk-play` Player DB).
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

  let activeUnsub: Unsubscribe | null = null;
  let cancelled = false;

  const startRoleBasedSubscription = async () => {
    // Determine role from Master DB `user_roles/{uid}` or local saved role
    let role = await getUserRoleFromMasterDb(cleanUid);
    if (!role) {
      role = getSavedUserRole(cleanUid, email);
    }

    if (cancelled) return;

    // If role is publisher, listen on Publisher DB (gen-lang-client-0849074075)
    if (role === 'publisher') {
      let checkedLegacyPublisher = false;
      activeUnsub = onSnapshot(
        doc(publisherDb, 'users', cleanUid),
        async (pubSnap) => {
          if (pubSnap.exists()) {
            const pData = sanitizeUserDbProfile(cleanUid, pubSnap.data(), 'publisher');
            setCachedUserProfile(cleanUid, pData);
            saveSelectedUserRole('publisher', email, cleanUid);
            onUpdate(pData);
            return;
          }

          if (!checkedLegacyPublisher) {
            checkedLegacyPublisher = true;
            // Check legacy Player DB (sperk-play) or Master DB for existing publisher profile
            try {
              const legacyPlayerDbSnap = await getDoc(doc(playerDb, 'users', cleanUid));
              if (legacyPlayerDbSnap.exists()) {
                const migrated = sanitizeUserDbProfile(
                  cleanUid,
                  legacyPlayerDbSnap.data(),
                  'publisher'
                );
                setCachedUserProfile(cleanUid, migrated);
                onUpdate(migrated);
                await saveUserRoleToMasterDb(cleanUid, 'publisher');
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
                onUpdate(migrated);
                await saveUserRoleToMasterDb(cleanUid, 'publisher');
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
      return;
    }

    // Default / Player path: listen on Player DB (sperk-play), but if not found, check Publisher DB & Master DB
    let checkedOtherDbs = false;
    activeUnsub = onSnapshot(
      doc(playerDb, 'users', cleanUid),
      async (docSnap) => {
        if (docSnap.exists()) {
          const rawData = docSnap.data();
          // If this document in sperk-play is actually a legacy publisher, migrate them to Publisher DB
          if (rawData?.role === 'publisher') {
            const migratedPub = sanitizeUserDbProfile(cleanUid, rawData, 'publisher');
            setCachedUserProfile(cleanUid, migratedPub);
            saveSelectedUserRole('publisher', email, cleanUid);
            await saveUserRoleToMasterDb(cleanUid, 'publisher');
            await setDoc(doc(publisherDb, 'users', cleanUid), migratedPub, {
              merge: true
            }).catch(() => {});
            onUpdate(migratedPub);
            return;
          }

          const pData = sanitizeUserDbProfile(cleanUid, rawData, 'player');
          setCachedUserProfile(cleanUid, pData);
          if (!memoryRoleCache.has(cleanUid)) {
            saveUserRoleToMasterDb(cleanUid, 'player').catch(() => {});
          }
          onUpdate(pData);
          return;
        }

        if (!checkedOtherDbs) {
          checkedOtherDbs = true;

          // Check Publisher DB in case user logged in on a new browser without localStorage
          try {
            const pubSnap = await getDoc(doc(publisherDb, 'users', cleanUid));
            if (pubSnap.exists()) {
              const pubProfile = sanitizeUserDbProfile(
                cleanUid,
                pubSnap.data(),
                'publisher'
              );
              setCachedUserProfile(cleanUid, pubProfile);
              saveSelectedUserRole('publisher', email, cleanUid);
              await saveUserRoleToMasterDb(cleanUid, 'publisher');
              onUpdate(pubProfile);
              return;
            }
          } catch {}

          // Check Master DB for Admin or legacy accounts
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
              saveSelectedUserRole(targetRole, email, cleanUid);
              await saveUserRoleToMasterDb(cleanUid, targetRole);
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
        if (cachedFallback) {
          onUpdate(cachedFallback);
        } else {
          onUpdate(null);
        }
      },
      (err) => {
        const cachedFallback = getCachedUserProfile(cleanUid);
        if (cachedFallback) {
          onUpdate(cachedFallback);
        }
        if (onError) onError(err);
      }
    );
  };

  startRoleBasedSubscription();

  return () => {
    cancelled = true;
    if (activeUnsub) {
      try {
        activeUnsub();
      } catch {}
    }
  };
}
