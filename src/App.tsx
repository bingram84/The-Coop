import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, reauthenticateWithCredential, reauthenticateWithPopup, signInWithCredential, signInWithPopup, signOut, GoogleAuthProvider, type User } from 'firebase/auth';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { collection, doc, onSnapshot, type SnapshotMetadata } from 'firebase/firestore';
import {
  Beef,
  CalendarCheck,
  Egg,
  GitFork,
  Home,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Mic,
  MoreHorizontal,
  Package,
  Rabbit as RabbitIcon,
  Users,
  X,
} from 'lucide-react';
import { auth, db, googleProvider } from './firebase';
import {
  feedPct,
  isLowFeed,
  todayIso,
  type Bird,
  type Coop,
  type EggLog,
  type Farm,
  type FarmMember,
  type Hutch,
  type FeedLog,
  type JoinRequest,
  type MaintenanceTask,
  type MeatLog,
  type MemberRole,
  type NavSection,
  type Rabbit,
  type RabbitLitter,
  type UserProfile,
} from './types';
import {
  addJoinedFarmToProfile,
  approveJoinRequest,
  completeMaintenanceTask,
  createBird,
  createCoop,
  createEggLog,
  createFeedLog,
  createMaintenanceTask,
  createMeatLog,
  deleteCoop,
  deleteRecord,
  ensureUserAndFarm,
  rejectJoinRequest,
  removeMember,
  rotateFarmInviteCode,
  seedSampleHomestead,
  setMemberStatus,
  submitJoinRequestByCode,
  switchActiveFarm,
  updateBird,
  updateBirdSlaughterDate,
  updateCoop,
  updateFarmPlan,
  updateFarmSettings,
  verifyFeedLog,
  verifyRecord,
} from './lib/farmService';
import { FEED_QUEUE_CHANGED, listFeedOperations, removeFeedOperation, type FeedOperation } from './lib/feedQueue';
import { applyFeedOperation } from './lib/feedOperations';
import { watchAvailableFarms, type AvailableFarm } from './lib/farmAccess';
import { parseVoiceCommand, speakFeedback } from './lib/voiceParser';
import {
  getNotificationStatus,
  requestPushPermission,
  sendLowFeedNotification,
  type NotificationStatus,
} from './lib/notifications';
import { TopBannerAd } from './components/AdComponents';
import { VoiceCommandDrawer } from './components/VoiceControlBar';
import { DashboardView } from './components/DashboardView';
import { CoopsView } from './components/CoopsView';
import { EggsView, FeedView } from './components/EggsFeedView';
import { MeatView } from './components/MeatView';
import { FlockTreeView } from './components/FlockTreeView';
import { ScheduleView } from './components/ScheduleView';
import { TeamAndPlansView } from './components/TeamAndPlansView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { SignInPromptModal } from './components/SignInModal';
import { getPreviewData } from './lib/previewData';
import { useAndroidAds } from './lib/useAndroidAds';
import { RabbitsView } from './components/RabbitsView';
import { deleteHutch, saveHutch, saveLitter, saveRabbit } from './lib/rabbitService';

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'coops', label: 'Coops', icon: Home },
  { id: 'eggs', label: 'Eggs', icon: Egg },
  { id: 'feed', label: 'Feed', icon: Package },
  { id: 'meat', label: 'Meat', icon: Beef },
  { id: 'flock', label: 'Flock & Tree', icon: GitFork },
  { id: 'rabbits', label: 'Rabbits', icon: RabbitIcon },
  { id: 'schedule', label: 'Schedules', icon: CalendarCheck },
  { id: 'team', label: 'Team & Plans', icon: Users },
];

const MOBILE_PRIMARY_TABS: Array<{ id: NavSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
  { id: 'eggs', label: 'Eggs', icon: Egg },
  { id: 'feed', label: 'Feed', icon: Package },
  { id: 'flock', label: 'Flock', icon: GitFork },
];

const MOBILE_MORE_ITEMS: Array<{ id: NavSection; label: string; desc: string; icon: typeof LayoutDashboard }> = [
  { id: 'coops', label: 'Coops & Pens', desc: 'Manage separated coops & silos', icon: Home },
  { id: 'meat', label: 'Meat Production', desc: 'Harvest weights & dressing %', icon: Beef },
  { id: 'rabbits', label: 'Rabbits & Hutches', desc: 'Breeding, litters & target dates', icon: RabbitIcon },
  { id: 'schedule', label: 'Schedules', desc: 'Cleaning, water & health tasks', icon: CalendarCheck },
  { id: 'team', label: 'Team, Plans & Export', desc: 'Workers, billing, CSV/JSON backups', icon: Users },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');

  const [activeFarmId, setActiveFarmId] = useState<string>('');
  const [farm, setFarm] = useState<Farm | null>(null);
  const [availableFarms, setAvailableFarms] = useState<AvailableFarm[]>([]);
  const [coops, setCoops] = useState<Coop[]>([]);
  const [birds, setBirds] = useState<Bird[]>([]);
  const [hutches, setHutches] = useState<Hutch[]>([]);
  const [rabbits, setRabbits] = useState<Rabbit[]>([]);
  const [litters, setLitters] = useState<RabbitLitter[]>([]);
  const [eggLogs, setEggLogs] = useState<EggLog[]>([]);
  const [feedLogs, setFeedLogs] = useState<FeedLog[]>([]);
  const [meatLogs, setMeatLogs] = useState<MeatLog[]>([]);
  const [tasks, setTasks] = useState<MaintenanceTask[]>([]);
  const [members, setMembers] = useState<FarmMember[]>([]);
  const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([]);
  const [syncedCollections, setSyncedCollections] = useState<Record<string, boolean>>({});
  const [dataError, setDataError] = useState('');
  const [pendingFeedCount, setPendingFeedCount] = useState<number | null>(null);
  const [pendingFeedOperations, setPendingFeedOperations] = useState<FeedOperation[]>([]);
  const [feedQueueError, setFeedQueueError] = useState('');

  const [section, setSection] = useState<NavSection>('dashboard');
  const [selectedCoopId, setSelectedCoopId] = useState<string>('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [lastVoiceReply, setLastVoiceReply] = useState('');
  const [toast, setToast] = useState<string>('');
  const [seeding, setSeeding] = useState(false);
  const [notifStatus, setNotifStatus] = useState<NotificationStatus>(() => getNotificationStatus());
  const [previewData] = useState(() => getPreviewData());
  const [signInModalOpen, setSignInModalOpen] = useState(false);
  const [signInActionLabel, setSignInActionLabel] = useState('save changes');
  const androidAds = useAndroidAds(authReady, user, farm?.id === activeFarmId ? farm.plan : undefined, section, setSection);

  const isGuest = !user;

  const requireAuth = useCallback(
    (actionLabel: string): boolean => {
      if (user && farm && farm.id === activeFarmId) return true;
      setSignInActionLabel(actionLabel);
      setSignInModalOpen(true);
      return false;
    },
    [user, farm, activeFarmId]
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? '' : cur));
    }, 3500);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setFarm(null);
        setActiveFarmId('');
        setCoops([]);
        setBirds([]);
        setHutches([]);
        setRabbits([]);
        setLitters([]);
        setEggLogs([]);
        setFeedLogs([]);
        setMeatLogs([]);
        setTasks([]);
        setMembers([]);
        setJoinRequests([]);
        setAuthReady(true);
        return;
      }

      try {
        const userProf = await ensureUserAndFarm(nextUser);
        setProfile(userProf);
        const targetFarmId = userProf.activeFarmId || userProf.defaultFarmId;
        setActiveFarmId(targetFarmId);

      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to load workspace.';
        setAuthError(message);
        setDataError(message);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  // Effective read-only preview vs live Firestore data
  const activeFarm: Farm = !isGuest && farm ? farm : previewData.farm;
  const displayCoops = !isGuest ? coops : previewData.coops;
  const displayBirds = !isGuest ? birds : previewData.birds;
  const displayEggLogs = !isGuest ? eggLogs : previewData.eggLogs;
  const displayFeedLogs = !isGuest ? feedLogs : previewData.feedLogs;
  const displayMeatLogs = !isGuest ? meatLogs : previewData.meatLogs;
  const displayTasks = !isGuest ? tasks : previewData.tasks;

  // Derived role (guests see owner layout read-only so they can explore every tab)
  const role: MemberRole = isGuest ? 'owner' : farm && user && farm.ownerId === user.uid ? 'owner' : 'worker';
  const uid = user?.uid || '';
  const userName = user?.displayName || user?.email?.split('@')[0] || 'Guest';
  const canExport = isGuest || (
    farm?.id === activeFarmId &&
    !dataError &&
    pendingFeedCount === 0 &&
    !feedQueueError &&
    ['farm', 'coops', 'birds', 'eggLogs', 'feedLogs', 'meatLogs', 'maintenance', 'hutches', 'rabbits', 'rabbitLitters']
      .every((name) => syncedCollections[`${activeFarmId}:${name}`])
  );
  const farmDataLoaded = isGuest || (
    farm?.id === activeFarmId &&
    ['farm', 'coops', 'birds', 'eggLogs', 'feedLogs', 'meatLogs', 'maintenance', 'hutches', 'rabbits', 'rabbitLitters']
      .every((name) => `${activeFarmId}:${name}` in syncedCollections)
  );

  useEffect(() => {
    if (!uid) {
      setPendingFeedCount(null);
      setPendingFeedOperations([]);
      setFeedQueueError('');
      return;
    }

    let cancelled = false;
    let processing = false;
    const processQueue = async () => {
      if (processing) return;
      processing = true;
      try {
        const operations = await listFeedOperations(uid);
        if (!cancelled) {
          setPendingFeedCount(operations.length);
          setPendingFeedOperations(operations);
        }
        if (!navigator.onLine) return;
        for (const operation of operations) {
          if (cancelled || auth.currentUser?.uid !== uid) return;
          await applyFeedOperation(db, operation);
          await removeFeedOperation(operation.id);
        }
        const remaining = await listFeedOperations(uid);
        if (!cancelled) {
          setPendingFeedCount(remaining.length);
          setPendingFeedOperations(remaining);
          setFeedQueueError('');
        }
      } catch (error) {
        console.error('Unable to sync queued feed changes:', error);
        if (!cancelled) {
          setFeedQueueError(error instanceof Error ? error.message : 'Unable to sync queued feed changes.');
        }
      } finally {
        processing = false;
      }
    };

    const trigger = () => {
      setPendingFeedCount(null);
      void processQueue();
    };
    window.addEventListener(FEED_QUEUE_CHANGED, trigger);
    window.addEventListener('online', trigger);
    const timer = window.setInterval(trigger, 30000);
    trigger();
    return () => {
      cancelled = true;
      window.removeEventListener(FEED_QUEUE_CHANGED, trigger);
      window.removeEventListener('online', trigger);
      window.clearInterval(timer);
    };
  }, [uid]);

  useEffect(() => {
    if (!uid || !profile) {
      setAvailableFarms([]);
      return;
    }

    setAvailableFarms([]);
    return watchAvailableFarms(db, uid, profile, setAvailableFarms, (error) => {
      console.error('Unable to load farm access:', error);
      setDataError('Unable to load farm access. Please reconnect or sign in again.');
    });
  }, [uid, profile?.defaultFarmId, profile?.joinedFarmIds]);

  // Live farm & subcollection listeners (gated on authReady + uid + activeFarmId)
  useEffect(() => {
    if (!authReady || !uid || !activeFarmId) return;

    const unsubs: Array<() => void> = [];
    setHutches([]);
    setRabbits([]);
    setLitters([]);
    setSyncedCollections({});
    setDataError('');
    const setSynced = (name: string, metadata: SnapshotMetadata) => {
      setSyncedCollections((prev) => ({
        ...prev,
        [`${activeFarmId}:${name}`]: !metadata.fromCache && !metadata.hasPendingWrites,
      }));
    };
    const onListError = (name: string, error: Error) => {
      console.error(`Unable to load ${name}:`, error);
      setDataError(`Unable to load ${name}. Reconnect or sign in again before exporting.`);
    };

    unsubs.push(
      onSnapshot(
        doc(db, 'farms', activeFarmId),
        { includeMetadataChanges: true },
        (snap) => {
          setSynced('farm', snap.metadata);
          if (snap.exists()) {
            setFarm({ id: snap.id, ...(snap.data() as Omit<Farm, 'id'>) });
          } else if (profile?.defaultFarmId && profile.defaultFarmId !== activeFarmId) {
            setActiveFarmId(profile.defaultFarmId);
          }
        },
        (error) => {
          // If revoked worker loses access, revert to personal farm
          if (error.code === 'permission-denied' && profile?.defaultFarmId && profile.defaultFarmId !== activeFarmId) {
            setActiveFarmId(profile.defaultFarmId);
            void switchActiveFarm(uid, profile.defaultFarmId);
            showToast('Access to that farm ended. Switched to your personal homestead.');
          } else {
            console.error('Unable to load farm:', error);
            setDataError('Unable to load this farm. Please reconnect or sign in again.');
          }
        }
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'farms', activeFarmId, 'coops'),
        { includeMetadataChanges: true },
        (snap) => { setSynced('coops', snap.metadata); setCoops(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Coop, 'id'>) }))); },
        (err) => onListError('coops', err)
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'farms', activeFarmId, 'birds'),
        { includeMetadataChanges: true },
        (snap) => { setSynced('birds', snap.metadata); setBirds(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Bird, 'id'>) }))); },
        (err) => onListError('birds', err)
      )
    );

    unsubs.push(onSnapshot(collection(db, 'farms', activeFarmId, 'hutches'), { includeMetadataChanges: true },
      (snap) => { setSynced('hutches', snap.metadata); setHutches(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Hutch, 'id'>) }))); },
      (error) => onListError('hutches', error)));
    unsubs.push(onSnapshot(collection(db, 'farms', activeFarmId, 'rabbits'), { includeMetadataChanges: true },
      (snap) => { setSynced('rabbits', snap.metadata); setRabbits(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Rabbit, 'id'>) }))); },
      (error) => onListError('rabbits', error)));
    unsubs.push(onSnapshot(collection(db, 'farms', activeFarmId, 'rabbitLitters'), { includeMetadataChanges: true },
      (snap) => { setSynced('rabbitLitters', snap.metadata); setLitters(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RabbitLitter, 'id'>) }))); },
      (error) => onListError('rabbit litters', error)));

    unsubs.push(
      onSnapshot(
        collection(db, 'farms', activeFarmId, 'eggLogs'),
        { includeMetadataChanges: true },
        (snap) => { setSynced('eggLogs', snap.metadata); setEggLogs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EggLog, 'id'>) }))); },
        (err) => onListError('egg logs', err)
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'farms', activeFarmId, 'feedLogs'),
        { includeMetadataChanges: true },
        (snap) => { setSynced('feedLogs', snap.metadata); setFeedLogs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FeedLog, 'id'>) }))); },
        (err) => onListError('feed logs', err)
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'farms', activeFarmId, 'meatLogs'),
        { includeMetadataChanges: true },
        (snap) => { setSynced('meatLogs', snap.metadata); setMeatLogs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MeatLog, 'id'>) }))); },
        (err) => onListError('meat logs', err)
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'farms', activeFarmId, 'maintenance'),
        { includeMetadataChanges: true },
        (snap) => { setSynced('maintenance', snap.metadata); setTasks(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MaintenanceTask, 'id'>) }))); },
        (err) => onListError('maintenance tasks', err)
      )
    );

    return () => unsubs.forEach((fn) => fn());
  }, [authReady, uid, activeFarmId, profile?.defaultFarmId, showToast]);

  // Owner-only listeners for members & joinRequests
  useEffect(() => {
    if (!authReady || !uid || !activeFarmId || !farm || farm.ownerId !== uid) {
      setMembers([]);
      setJoinRequests([]);
      return;
    }

    const u1 = onSnapshot(
      collection(db, 'farms', activeFarmId, 'members'),
      (snap) => setMembers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FarmMember, 'id'>) }))),
      (err) => { console.error('Unable to load workers:', err); setDataError('Unable to load workers. Please reconnect or sign in again.'); }
    );

    const u2 = onSnapshot(
      collection(db, 'farms', activeFarmId, 'joinRequests'),
      (snap) => setJoinRequests(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<JoinRequest, 'id'>) }))),
      (err) => { console.error('Unable to load join requests:', err); setDataError('Unable to load join requests. Please reconnect or sign in again.'); }
    );

    return () => {
      u1();
      u2();
    };
  }, [authReady, uid, activeFarmId, farm]);

  // Low-feed notifications while the app is open
  useEffect(() => {
    if (isGuest || !farm || !farm.lowFeedNotifyEnabled || notifStatus !== 'granted') return;
    for (const c of coops) {
      if (isLowFeed(c)) {
        sendLowFeedNotification(c.id, c.name, feedPct(c), c.feedStockLbs);
      }
    }
  }, [isGuest, coops, farm, notifStatus]);

  const navigate = useCallback(
    (next: NavSection) => {
      androidAds.navigate(next);
      setMobileMenuOpen(false);
    },
    [androidAds.navigate]
  );

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError('');
    try {
      if (Capacitor.isNativePlatform()) {
        const result = await FirebaseAuthentication.signInWithGoogle();
        const idToken = result.credential?.idToken;
        if (!idToken) throw new Error('Google sign-in did not return an ID token.');
        await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
      } else {
        await signInWithPopup(auth, googleProvider);
      }
      setSignInModalOpen(false);
      showToast('Signed in — your changes now save to the cloud.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in was cancelled or blocked.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleAccountDeletion = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) throw new Error('Sign in before requesting account deletion.');
    if (Capacitor.isNativePlatform()) {
      const result = await FirebaseAuthentication.signInWithGoogle();
      const idToken = result.credential?.idToken;
      if (!idToken) throw new Error('Google sign-in did not return an ID token.');
      await reauthenticateWithCredential(currentUser, GoogleAuthProvider.credential(idToken));
    } else {
      await reauthenticateWithPopup(currentUser, googleProvider);
    }
    await currentUser.getIdToken(true);
    const requestDeletion = httpsCallable<void, { accepted: boolean }>(
      getFunctions(undefined, 'us-east1'),
      'requestAccountDeletion'
    );
    const result = await requestDeletion();
    if (!result.data.accepted) throw new Error('The deletion request was not accepted.');
    showToast('Deletion requested. Contact support if you need help with your request.');
    try {
      await signOut(auth);
    } catch (error) {
      console.error('Deletion was requested, but sign-out failed:', error);
      throw new Error('Deletion was requested, but sign-out failed. Please sign out manually.');
    }
  };

  const handleEnablePush = async () => {
    const res = await requestPushPermission();
    setNotifStatus(res);
    if (res === 'granted') {
      showToast('Low-feed browser notifications enabled while the app is open.');
      for (const c of coops) {
        if (isLowFeed(c)) {
          sendLowFeedNotification(c.id, c.name, feedPct(c), c.feedStockLbs);
        }
      }
    } else if (res === 'denied') {
      showToast('Browser notifications blocked. Enable them in browser settings.');
    }
  };

  const handleVerifyItem = async (
    type: 'birds' | 'eggLogs' | 'feedLogs' | 'meatLogs' | 'maintenance' | 'rabbits' | 'rabbitLitters',
    id: string
  ) => {
    if (!requireAuth('verify entries')) return;
    if (!farm || role !== 'owner') return;
    if (type === 'feedLogs') {
      const log = feedLogs.find((l) => l.id === id);
      if (log) {
        try {
          await verifyFeedLog(farm.id, uid, id);
          showToast('Verification saved on this device and waiting to sync.');
        } catch (error) {
          setFeedQueueError(error instanceof Error ? error.message : 'Unable to save verification on this device.');
        }
      }
      return;
    } else {
      await verifyRecord(farm.id, uid, type, id);
    }
    showToast('Entry verified and saved permanently.');
  };

  const handleDeleteItem = async (
    type: 'birds' | 'eggLogs' | 'feedLogs' | 'meatLogs' | 'maintenance' | 'rabbits' | 'rabbitLitters',
    id: string
  ) => {
    if (!requireAuth('delete records')) return;
    if (!farm || role !== 'owner') return;
    if (
      type === 'feedLogs' &&
      feedLogs.find((log) => log.id === id)?.verificationStatus === 'verified' &&
      !window.confirm('Deleting this feed entry will not change the current stock balance. Continue?')
    ) return;
    await deleteRecord(farm.id, type, id);
    showToast('Record deleted.');
  };

  const handleVoiceCommand = async (raw: string) => {
    const action = parseVoiceCommand(raw, displayCoops, displayTasks);
    setLastVoiceReply(action.reply);
    speakFeedback(action.reply);

    if (action.type === 'navigate') {
      navigate(action.section);
      return;
    }

    if (action.type === 'read_status') {
      const low = displayCoops.filter(isLowFeed);
      const summary =
        displayCoops.length === 0
          ? 'No coops configured yet.'
          : low.length > 0
            ? `${low.length} coop low on feed: ${low.map((c) => `${c.name} at ${feedPct(c)} percent`).join(', ')}.`
            : `All ${displayCoops.length} coops are stocked above threshold.`;
      setLastVoiceReply(summary);
      speakFeedback(summary);
      return;
    }

    if (!requireAuth('log voice entries')) return;
    if (!farm || !user) return;

    const fallbackCoop =
      (selectedCoopId !== 'all' ? coops.find((c) => c.id === selectedCoopId) : coops[0]) || coops[0];

    if (action.type === 'log_eggs' && fallbackCoop) {
      const targetId = action.coopId || fallbackCoop.id;
      await createEggLog(farm.id, uid, userName, role, {
        coopId: targetId,
        count: action.count,
        crackedCount: 0,
        date: todayIso(),
        notes: 'Logged via voice command',
      });
      showToast(action.reply);
      return;
    }

    if (action.type === 'log_feed' && fallbackCoop) {
      const target = coops.find((c) => c.id === action.coopId) || fallbackCoop;
      try {
        await createFeedLog(farm.id, uid, userName, role, target, {
          type: action.feedType,
          amountLbs: action.amountLbs,
          feedBrand: '',
          costUsd: 0,
          date: todayIso(),
          notes: 'Logged via voice command',
        });
        showToast('Feed entry saved on this device and waiting to sync.');
      } catch (error) {
        setFeedQueueError(error instanceof Error ? error.message : 'Unable to save the feed entry on this device.');
      }
      return;
    }

    if (action.type === 'log_meat' && fallbackCoop) {
      const targetId = action.coopId || coops.find((c) => c.purpose === 'meat')?.id || fallbackCoop.id;
      await createMeatLog(farm.id, uid, userName, role, {
        coopId: targetId,
        birdId: '',
        birdName: 'Voice Harvest Entry',
        entryType: 'harvest',
        quantity: 1,
        liveWeightLbs: action.liveWeightLbs,
        dressedWeightLbs: action.dressedWeightLbs,
        withdrawalCleared: true,
        date: todayIso(),
        notes: 'Logged via voice command',
      });
      showToast(action.reply);
      return;
    }

    if (action.type === 'complete_task') {
      const task = tasks.find((t) => t.id === action.taskId);
      if (task) {
        await completeMaintenanceTask(farm.id, uid, userName, role, task.id, task.frequencyDays);
        showToast(action.reply);
      }
    }
  };

  if (!authReady || androidAds.startupPending) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="text-sm text-[#475569]">Loading Feathers and Fluff...</div>
      </div>
    );
  }

  const activeNav = NAV_ITEMS.find((n) => n.id === section) || NAV_ITEMS[0];
  const isMoreSectionActive = ['coops', 'meat', 'rabbits', 'schedule', 'team'].includes(section);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <TopBannerAd plan={activeFarm.plan} />
      {androidAds.privacyRequired && (
        <div className="bg-white px-4 py-1 text-right text-xs text-[#475569]">
          <button type="button" className="underline" disabled={androidAds.privacyPending}
            onClick={() => void androidAds.showPrivacyOptions()}>
            Advertising privacy settings
          </button>
        </div>
      )}
      <OfflineIndicator />
      {dataError && (
        <div role="alert" className="bg-[#FEF2F2] px-4 py-2 text-sm text-[#B91C1C]">
          {dataError}
        </div>
      )}
      {!isGuest && farmDataLoaded && !canExport && (
        <div role="status" className="bg-[#FFFBEB] px-4 py-1 text-xs text-[#92400E]">
          Exports are unavailable until farm records and queued feed changes have synced.
        </div>
      )}
      {!isGuest && (feedQueueError || (pendingFeedCount !== null && pendingFeedCount > 0)) && (
        <div role={feedQueueError ? 'alert' : 'status'} className="bg-[#FFFBEB] px-4 py-2 text-sm text-[#92400E]">
          {feedQueueError
            ? `Feed changes could not sync: ${feedQueueError} Changes already saved on this device will be retried while the app is open.`
            : `${pendingFeedCount} feed change${pendingFeedCount === 1 ? '' : 's'} saved on this device, waiting to sync. Keep the app open or reopen it when online.`}
          {feedQueueError && pendingFeedOperations.map((operation) => (
            <div key={operation.id} className="mt-1 flex flex-wrap items-center gap-2">
              <span>
                {operation.kind === 'create'
                  ? `${operation.input.type} ${operation.input.amountLbs} lb`
                  : 'Feed verification'} · {operation.farmId}
              </span>
              <button type="button" className="underline" onClick={async () => {
                if (!window.confirm('Remove this queued change from this device? It may already have synced; removing it will not undo a change that reached the server.')) return;
                try {
                  await removeFeedOperation(operation.id);
                } catch (error) {
                  setFeedQueueError(error instanceof Error ? error.message : 'Unable to remove the local change.');
                }
              }}>
                Remove local copy
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex-1 flex min-h-0">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex w-60 flex-col bg-white border-r border-[#E2E8F0] shrink-0">
          <div className="h-16 px-5 flex items-center justify-between border-b border-[#E2E8F0]">
            <span className="text-xl font-bold font-display tracking-tight text-[#0F172A]">Feathers and Fluff</span>
            <span className="text-[11px] text-[#475569] capitalize">{role}</span>
          </div>

          <div className="p-3 border-b border-[#E2E8F0]">
            {!isGuest && availableFarms.length > 1 ? (
              <select
                value={activeFarmId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setActiveFarmId(nextId);
                  setSelectedCoopId('all');
                  void switchActiveFarm(uid, nextId);
                }}
                className="w-full px-2.5 py-1.5 text-xs font-medium bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg"
              >
                {availableFarms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.role})
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-xs font-medium text-[#0F172A] truncate px-2">{activeFarm.name}</p>
            )}
          </div>

          <nav className="flex-1 p-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#ECFDF5] text-[#006045]'
                      : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t border-[#E2E8F0] space-y-2.5">
            <PWAInstallButton compact />
            {isGuest ? (
              <button
                type="button"
                onClick={() => {
                  setSignInActionLabel('save your homestead data');
                  setSignInModalOpen(true);
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold bg-[#006045] text-white rounded-lg hover:bg-[#007A55] cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign in with Google
              </button>
            ) : (
              <>
                <div className="text-xs">
                  <p className="font-medium text-[#0F172A] truncate">{userName}</p>
                  <p className="text-[#475569] capitalize">{activeFarm.plan} plan</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] border border-[#E2E8F0] rounded-lg cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              </>
            )}
          </div>
        </aside>

        {/* Mobile "More" Bottom Sheet */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex items-end">
            <div
              className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative w-full bg-white rounded-t-3xl p-5 pb-safe space-y-4 border-t border-[#E2E8F0] shadow-2xl max-h-[85vh] overflow-y-auto">
              <div className="w-10 h-1.5 bg-[#CBD5E1] rounded-full mx-auto -mt-1" />
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-base font-bold font-display text-[#0F172A] truncate">{activeFarm.name}</p>
                  <p className="text-xs text-[#475569] capitalize truncate">
                    {isGuest ? 'Read-only preview · Free ad-supported' : `${userName} · ${role} · ${activeFarm.plan} plan`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#475569] cursor-pointer"
                  aria-label="Close menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {!isGuest && availableFarms.length > 1 && (
                <select
                  aria-label="Switch farm"
                  value={activeFarmId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setActiveFarmId(nextId);
                    setSelectedCoopId('all');
                    void switchActiveFarm(uid, nextId);
                    setMobileMenuOpen(false);
                  }}
                  className="w-full min-h-[44px] px-3 py-2 text-sm font-medium bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl"
                >
                  {availableFarms.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.role})
                    </option>
                  ))}
                </select>
              )}

              <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-2xl overflow-hidden">
                {MOBILE_MORE_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(item.id)}
                      className={`w-full min-h-[56px] px-4 py-3 flex items-center gap-3.5 text-left active:bg-[#ECFDF5] transition-colors cursor-pointer ${
                        active ? 'bg-[#ECFDF5] text-[#006045]' : 'bg-white text-[#0F172A]'
                      }`}
                    >
                      <Icon className="w-5 h-5 shrink-0 text-[#006045]" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">{item.label}</p>
                        <p className="text-xs text-[#475569] truncate">{item.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2.5 pt-1">
                <PWAInstallButton />
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setVoiceOpen(true);
                  }}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#ECFDF5] text-[#006045] text-sm font-medium cursor-pointer"
                >
                  <Mic className="w-4 h-4" />
                  Hands-Free Voice Mode
                </button>
                {isGuest ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setSignInActionLabel('save changes');
                      setSignInModalOpen(true);
                    }}
                    className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#006045] text-white text-sm font-semibold cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" />
                    Sign in with Google
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] text-sm font-medium text-[#475569] cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign out
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Main Workspace */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="sticky top-0 z-30 h-12 lg:h-16 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0] px-3.5 lg:px-8 flex items-center justify-between gap-3 shrink-0 pt-safe">
            <div className="flex items-center gap-2 min-w-0">
              <span className="lg:hidden text-xs font-bold font-display text-[#006045] shrink-0">Feathers &amp; Fluff</span>
              <span className="lg:hidden text-[#CBD5E1] shrink-0">/</span>
              <h1 className="text-sm sm:text-base lg:text-lg font-bold font-display text-[#0F172A] truncate">
                {activeNav.label}
              </h1>
              <span className="hidden lg:inline text-xs text-[#475569] truncate">
                / {activeFarm.name}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {displayCoops.length > 0 && section !== 'team' && (
                <select
                  aria-label="Filter by coop"
                  value={selectedCoopId}
                  onChange={(e) => setSelectedCoopId(e.target.value)}
                  className="px-2 py-1.5 min-h-[36px] text-xs font-medium bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg max-w-[116px] sm:max-w-[160px]"
                >
                  <option value="all">All Coops</option>
                  {displayCoops.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => setVoiceOpen((o) => !o)}
                aria-label="Voice commands"
                className={`inline-flex items-center justify-center gap-1.5 min-w-[36px] min-h-[36px] px-2.5 sm:px-3 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  voiceOpen ? 'bg-[#006045] text-white' : 'bg-[#ECFDF5] text-[#006045] hover:bg-[#DCFCE7]'
                }`}
              >
                <Mic className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                <span className="hidden sm:inline">Voice</span>
              </button>
              {isGuest && (
                <button
                  type="button"
                  onClick={() => {
                    setSignInActionLabel('save changes');
                    setSignInModalOpen(true);
                  }}
                  className="inline-flex items-center justify-center gap-1 min-h-[36px] px-3 text-xs font-semibold bg-[#006045] text-white rounded-lg hover:bg-[#007A55] cursor-pointer whitespace-nowrap"
                >
                  Sign in
                </button>
              )}
            </div>
          </header>

          {isGuest && (
            <div className="bg-[#FFFBEB] border-b border-[#FDE68A] px-3.5 lg:px-8 py-1.5 flex items-center justify-between gap-3 text-xs text-[#92400E]">
              <div className="flex items-center gap-1.5 min-w-0 truncate">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Read-only preview — explore everything freely.</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSignInActionLabel('save your homestead data');
                  setSignInModalOpen(true);
                }}
                className="font-semibold underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign in to edit
              </button>
            </div>
          )}

          <main className="flex-1 px-3.5 py-4 pb-24 lg:p-8 lg:pb-8 max-w-7xl w-full mx-auto">
            {!farmDataLoaded ? (
              <p role="status" className="text-sm text-[#475569]">Loading farm records...</p>
            ) : (
            <>
            {section === 'dashboard' && (
              <DashboardView
                farm={activeFarm}
                role={role}
                coops={displayCoops}
                birds={displayBirds}
                eggLogs={displayEggLogs}
                feedLogs={displayFeedLogs}
                meatLogs={displayMeatLogs}
                tasks={displayTasks}
                hutches={isGuest ? previewData.hutches : hutches}
                rabbits={isGuest ? previewData.rabbits : rabbits}
                litters={isGuest ? previewData.litters : litters}
                selectedCoopId={selectedCoopId}
                notifStatus={notifStatus}
                onEnablePush={() => void handleEnablePush()}
                seeding={seeding}
                onSeedSample={async () => {
                  if (!requireAuth('load sample data into your farm')) return;
                  if (!farm) return;
                  setSeeding(true);
                  try {
                    await seedSampleHomestead(farm.id, uid, userName);
                    showToast('Loaded sample homestead with 3 coops, family tree, and logs.');
                  } finally {
                    setSeeding(false);
                  }
                }}
                onNavigate={navigate}
                onVerifyItem={(t, id) => void handleVerifyItem(t, id)}
                onDeleteItem={(t, id) => void handleDeleteItem(t, id)}
                onQuickLogEggs={async (count) => {
                  if (!requireAuth(`log +${count} eggs`)) return;
                  if (!farm) return;
                  const target =
                    (selectedCoopId !== 'all' ? coops.find((c) => c.id === selectedCoopId) : coops[0]) || coops[0];
                  if (!target) return;
                  await createEggLog(farm.id, uid, userName, role, {
                    coopId: target.id,
                    count,
                    crackedCount: 0,
                    date: todayIso(),
                    notes: 'Quick dashboard log',
                  });
                  showToast(`Logged +${count} eggs for ${target.name}.`);
                }}
              />
            )}

            {section === 'coops' && (
              <CoopsView
                coops={displayCoops}
                birds={displayBirds}
                role={role}
                onCreate={async (input) => {
                  if (!requireAuth('create a coop')) return;
                  if (!farm) return;
                  await createCoop(farm.id, uid, input);
                  showToast(`Added coop "${input.name}".`);
                }}
                onUpdate={async (coopId, input, originalFeedStockLbs) => {
                  if (!requireAuth('edit coop settings')) return;
                  if (!farm) return;
                  await updateCoop(farm.id, coopId, input, originalFeedStockLbs);
                  showToast(`Updated "${input.name}".`);
                }}
                onDelete={async (coopId) => {
                  if (!requireAuth('delete a coop')) return;
                  if (!farm) return;
                  await deleteCoop(farm.id, coopId);
                  if (selectedCoopId === coopId) setSelectedCoopId('all');
                  showToast('Coop deleted.');
                }}
                onSelectCoop={(cid) => {
                  setSelectedCoopId(cid);
                  navigate('dashboard');
                }}
              />
            )}

            {section === 'eggs' && (
              <EggsView
                coops={displayCoops}
                logs={displayEggLogs}
                role={role}
                canExport={canExport}
                selectedCoopId={selectedCoopId}
                onLogEggs={async (input) => {
                  if (!requireAuth('log eggs')) return;
                  if (!farm) return;
                  await createEggLog(farm.id, uid, userName, role, input);
                  showToast(role === 'owner' ? `Saved ${input.count} eggs.` : `Submitted ${input.count} eggs for owner review.`);
                }}
                onVerify={(id) => void handleVerifyItem('eggLogs', id)}
                onDelete={(id) => void handleDeleteItem('eggLogs', id)}
              />
            )}

            {section === 'feed' && (
              <FeedView
                coops={displayCoops}
                logs={displayFeedLogs}
                role={role}
                canExport={canExport}
                selectedCoopId={selectedCoopId}
                notifStatus={notifStatus}
                onEnablePush={() => void handleEnablePush()}
                onLogFeed={async (coop, input) => {
                  if (!requireAuth('log feed changes')) return;
                  if (!farm) return;
                  await createFeedLog(farm.id, uid, userName, role, coop, input);
                  showToast('Feed entry saved on this device and waiting to sync.');
                }}
                onVerifyFeed={(log) => void handleVerifyItem('feedLogs', log.id)}
                onDelete={(id) => void handleDeleteItem('feedLogs', id)}
              />
            )}

            {section === 'meat' && (
              <MeatView
                coops={displayCoops}
                birds={displayBirds}
                logs={displayMeatLogs}
                role={role}
                canExport={canExport}
                selectedCoopId={selectedCoopId}
                onLogMeat={async (input) => {
                  if (!requireAuth('log meat production')) return;
                  if (!farm) return;
                  await createMeatLog(farm.id, uid, userName, role, input);
                  showToast(role === 'owner' ? 'Meat log saved.' : 'Meat log submitted for owner review.');
                }}
                onUpdateSlaughterDate={async (birdId, slaughterDate) => {
                  if (!requireAuth('update slaughter date')) return;
                  if (!farm) return;
                  await updateBirdSlaughterDate(farm.id, birdId, slaughterDate);
                  showToast(slaughterDate ? `Slaughter date set to ${slaughterDate}.` : 'Slaughter date cleared.');
                }}
                onVerify={(id) => void handleVerifyItem('meatLogs', id)}
                onDelete={(id) => void handleDeleteItem('meatLogs', id)}
              />
            )}

            {section === 'flock' && (
              <FlockTreeView
                farm={activeFarm}
                coops={displayCoops}
                birds={displayBirds}
                role={role}
                canExport={canExport}
                selectedCoopId={selectedCoopId}
                onCreateBird={async (input) => {
                  if (!requireAuth('add a bird to your flock')) return;
                  if (!farm) return;
                  await createBird(farm.id, uid, userName, role, input);
                  showToast(role === 'owner' ? `Added ${input.name} to flock.` : `Submitted ${input.name} for owner review.`);
                }}
                onUpdateBird={async (birdId, input) => {
                  if (!requireAuth('edit bird lineage')) return;
                  if (!farm) return;
                  await updateBird(farm.id, birdId, input);
                  showToast(`Updated ${input.name}.`);
                }}
                onVerifyBird={(id) => void handleVerifyItem('birds', id)}
                onDeleteBird={(id) => void handleDeleteItem('birds', id)}
                onOpenPlans={() => navigate('team')}
              />
            )}

            {section === 'rabbits' && (
              <RabbitsView
                hutches={isGuest ? previewData.hutches : hutches}
                rabbits={isGuest ? previewData.rabbits : rabbits}
                litters={isGuest ? previewData.litters : litters}
                role={role}
                uid={uid}
                isGuest={isGuest}
                onSaveHutch={async (input, id) => {
                  if (!requireAuth('manage hutches') || !farm) throw new Error('Sign in before managing hutches.');
                  await saveHutch(farm.id, uid, input, id);
                  showToast('Hutch saved.');
                }}
                onSaveRabbit={async (input, id) => {
                  if (!requireAuth('manage rabbits') || !farm) throw new Error('Sign in before managing rabbits.');
                  await saveRabbit(farm.id, uid, userName, role, input, id);
                  showToast(role === 'owner' ? 'Rabbit saved.' : 'Rabbit submitted for owner review.');
                }}
                onSaveLitter={async (input, id) => {
                  if (!requireAuth('manage litters') || !farm) throw new Error('Sign in before managing litters.');
                  await saveLitter(farm.id, uid, userName, role, input, id);
                  showToast(role === 'owner' ? 'Litter saved.' : 'Litter submitted for owner review.');
                }}
                onDeleteHutch={async (id) => {
                  if (!requireAuth('delete hutches') || !farm) throw new Error('Sign in before deleting hutches.');
                  await deleteHutch(farm.id, id);
                  showToast('Hutch deleted.');
                }}
                onDeleteRecord={async (type, id) => {
                  if (!requireAuth('delete records') || !farm) throw new Error('Sign in before deleting records.');
                  await deleteRecord(farm.id, type, id);
                  showToast('Record deleted.');
                }}
                onVerify={async (type, id) => {
                  if (!requireAuth('verify entries') || !farm) throw new Error('Sign in before verifying entries.');
                  await verifyRecord(farm.id, uid, type, id);
                  showToast('Entry verified.');
                }}
              />
            )}

            {section === 'schedule' && (
              <ScheduleView
                coops={displayCoops}
                tasks={displayTasks}
                role={role}
                canExport={canExport}
                selectedCoopId={selectedCoopId}
                onCreateTask={async (input) => {
                  if (!requireAuth('create a maintenance schedule')) return;
                  if (!farm) return;
                  await createMaintenanceTask(farm.id, uid, role, input);
                  showToast('Schedule added.');
                }}
                onCompleteTask={async (task) => {
                  if (!requireAuth('complete maintenance tasks')) return;
                  if (!farm) return;
                  await completeMaintenanceTask(farm.id, uid, userName, role, task.id, task.frequencyDays);
                  showToast(role === 'owner' ? `Completed "${task.title}".` : `Marked "${task.title}" pending owner verification.`);
                }}
                onVerifyTask={(id) => void handleVerifyItem('maintenance', id)}
                onDeleteTask={(id) => void handleDeleteItem('maintenance', id)}
              />
            )}

            {section === 'team' && (
              <TeamAndPlansView
                farm={activeFarm}
                role={role}
                members={members}
                joinRequests={joinRequests}
                coops={displayCoops}
                birds={displayBirds}
                hutches={isGuest ? previewData.hutches : hutches}
                rabbits={isGuest ? previewData.rabbits : rabbits}
                litters={isGuest ? previewData.litters : litters}
                eggLogs={displayEggLogs}
                feedLogs={displayFeedLogs}
                meatLogs={displayMeatLogs}
                tasks={displayTasks}
                canExport={canExport}
                onRenameFarm={async (name) => {
                  if (!requireAuth('rename your farm')) return;
                  if (!farm) return;
                  await updateFarmSettings(farm.id, { name });
                  showToast('Farm name updated.');
                }}
                onRotateInvite={async () => {
                  if (!requireAuth('rotate invite codes')) return;
                  if (!farm) return;
                  const code = await rotateFarmInviteCode(farm);
                  showToast(`New invite code generated: ${code}`);
                }}
                onJoinByCode={async (code) => {
                  if (!requireAuth('join a family farm')) {
                    throw new Error('Sign in with Google to join a farm.');
                  }
                  if (!user || !profile) throw new Error('Your profile is still loading. Please try again.');
                  if (profile.joinedFarmIds.length >= 10) {
                    throw new Error('You can keep track of up to 10 farms.');
                  }
                  const res = await submitJoinRequestByCode(user, code);
                  const nextIds = await addJoinedFarmToProfile(uid, profile.joinedFarmIds, res.farmId);
                  setProfile({ ...profile, joinedFarmIds: nextIds });
                  return `Request sent to "${res.farmName}". Once the owner approves you, switch to their farm in the sidebar.`;
                }}
                onApproveRequest={async (req) => {
                  if (!requireAuth('approve workers')) return;
                  if (!farm) return;
                  await approveJoinRequest(farm.id, uid, req.uid, req.displayName);
                  showToast(`Approved ${req.displayName} as a coop worker.`);
                }}
                onRejectRequest={async (reqUid) => {
                  if (!requireAuth('decline requests')) return;
                  if (!farm) return;
                  await rejectJoinRequest(farm.id, reqUid);
                  showToast('Join request declined.');
                }}
                onToggleMemberStatus={async (memberUid, next) => {
                  if (!requireAuth('manage workers')) return;
                  if (!farm) return;
                  await setMemberStatus(farm.id, memberUid, next);
                  showToast(next === 'revoked' ? 'Worker access revoked.' : 'Worker access restored.');
                }}
                onRemoveMember={async (memberUid) => {
                  if (!requireAuth('remove workers')) return;
                  if (!farm) return;
                  await removeMember(farm.id, memberUid);
                  showToast('Worker removed.');
                }}
                onSelectPlan={async (plan) => {
                  if (!requireAuth('change subscription plans')) return;
                  if (!farm) return;
                  await updateFarmPlan(farm.id, plan);
                  showToast(`Switched to ${plan === 'free' ? 'Starter' : plan === 'plus' ? 'Homestead Plus' : 'Commercial Pro'} plan.`);
                }}
                onVerifyItem={(t, id) => void handleVerifyItem(t, id)}
                onDeleteItem={(t, id) => void handleDeleteItem(t, id)}
                onRequestAccountDeletion={!isGuest && import.meta.env.VITE_COOP_ACCOUNT_DELETION === 'enabled'
                  ? handleAccountDeletion : undefined}
              />
            )}
            </>
            )}
          </main>
        </div>
      </div>

      {/* Mobile Fixed Bottom Thumb Navigation Bar */}
      <nav
        aria-label="Primary mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E2E8F0] pb-safe"
      >
        <div className="grid grid-cols-5 h-14">
          {MOBILE_PRIMARY_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigate(tab.id)}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] active:scale-[0.95] transition-transform cursor-pointer ${
                  active ? 'text-[#006045]' : 'text-[#475569]'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.9} />
                <span className={`text-[10px] leading-none tracking-tight ${active ? 'font-semibold' : 'font-medium'}`}>
                  {tab.label}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] active:scale-[0.95] transition-transform cursor-pointer ${
              isMoreSectionActive || mobileMenuOpen ? 'text-[#006045]' : 'text-[#475569]'
            }`}
          >
            <MoreHorizontal className="w-5 h-5" strokeWidth={isMoreSectionActive || mobileMenuOpen ? 2.4 : 1.9} />
            <span className={`text-[10px] leading-none tracking-tight ${isMoreSectionActive || mobileMenuOpen ? 'font-semibold' : 'font-medium'}`}>
              More
            </span>
          </button>
        </div>
      </nav>

      {/* Hands-Free Voice Control Drawer */}
      <VoiceCommandDrawer
        open={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        onCommand={(phrase) => void handleVoiceCommand(phrase)}
        lastReply={lastVoiceReply}
      />

      {/* Sign-in Prompt Modal for read-only preview edits */}
      <SignInPromptModal
        open={signInModalOpen}
        actionLabel={signInActionLabel}
        signingIn={signingIn}
        authError={authError}
        onSignIn={() => void handleSignIn()}
        onClose={() => setSignInModalOpen(false)}
      />

      {/* Toast feedback positioned above mobile bottom nav */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-16 lg:bottom-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 bg-[#0F172A] text-white text-xs font-medium rounded-xl shadow-lg max-w-[90vw] truncate"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
