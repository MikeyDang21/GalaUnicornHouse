import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlumniProfile, MAX_ALUMNI, MAX_MEMBERS, MemberProfile } from './types';
import {
  MembersSyncStatus,
  deleteMemberFromFirestore,
  fetchMemberByIdFromFirestore,
  loadMembers,
  loadMembersFromIdbCache,
  loadPublicMembersOnceFromFirestore,
  normalizeMemberProfile,
  resetMembersInFirestore,
  resetMembersToDefault,
  saveMemberToFirestore,
  saveMembers,
  subscribeMembersFromFirestore,
  syncMembersBatchToFirestore,
} from './data/members';
import {
  DEFAULT_ALUMNI,
  FOUNDER_ALUMNI_ID,
  FOUNDER_ALUMNI_PROFILE,
  buildRestoredAlumniList,
  deleteAlumniFromFirestore,
  fetchAlumniByIdFromFirestore,
  getAlumniDisplayName,
  isFounderAlumni,
  loadAlumni,
  loadAlumniFromIdbCache,
  loadPublicAlumniOnceFromFirestore,
  normalizeAlumniProfile,
  resetAlumniInFirestore,
  resetAlumniToDefault,
  restoreMissingAlumniInFirestore,
  saveAlumni,
  saveAlumniToFirestore,
  subscribeAlumniFromFirestore,
  syncAlumniBatchToFirestore,
} from './data/alumni';
import { auth, isFirebaseConfigured } from './lib/firebase';
import {
  ShaderInteraction,
  ThermalShaderCanvas,
  ThermalVariant,
  updateThermalShaderInteraction,
} from './components/ThermalShaderCanvas';
import { FilmGrainOverlay } from './components/FilmGrainOverlay';
import { StardustOverlay } from './components/StardustOverlay';
import { HomeEntry } from './components/HomeEntry';
import { StoryStage } from './components/StoryStage';
import { AlumniStoryStage } from './components/AlumniStoryStage';
import { AdminPanel, CloudWriteResult } from './components/AdminPanel';
import {
  BackgroundMusicPlayer,
  MusicPlayerHandle,
} from './components/BackgroundMusicPlayer';
import { IntroStep, MomentPackPhase, UnicornIntroSting } from './components/UnicornIntroSting';
import { UnicornLogoSting } from './components/UnicornLogoSting';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  TrackStartMap,
  WrappedMusicTrack,
  getEffectiveFounderSlideTracks,
  getEffectiveMemberSlideTracks,
  getEffectiveMusicPool,
  getEffectiveThemeTrack,
  loadMusicSettingsOnceFromFirestore,
  loadMusicTrackStarts,
  saveMusicSettingsToFirestore,
  saveMusicTrackStarts,
  subscribeMusicSettingsFromFirestore,
} from './data/projectTracks';

type AppRoute = 'home' | 'story' | 'alumni-story' | 'admin';

function formatCloudErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('Quota exceeded')) {
    return 'Đã vượt hạn mức đọc/ghi Firestore miễn phí hôm nay (đặt lại lúc 0h giờ Thái Bình Dương).';
  }
  if (raw.toLowerCase().includes('permission') || raw.includes('insufficient permissions')) {
    return 'Tài khoản Google hiện tại chưa có quyền ghi quản trị trên Firestore. Thay đổi mới chỉ lưu tạm trên thiết bị này.';
  }
  return 'Không thể đồng bộ lên Firestore lúc này; thay đổi đã được lưu tạm trên thiết bị.';
}

function isAdminLocation(): boolean {
  if (typeof window === 'undefined') return false;
  const normalizedPath = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  if (normalizedPath === '/admin') return true;
  const params = new URLSearchParams(window.location.search);
  if (params.has('admin') || params.get('page') === 'admin') return true;
  const normalizedHash = window.location.hash.replace(/\/+$/, '').toLowerCase();
  return normalizedHash === '#/admin';
}

export default function App() {
  const [members, setMembers] = useState<MemberProfile[]>(() => loadMembers());
  const [syncStatus, setSyncStatus] = useState<MembersSyncStatus>('fallback');
  const [alumni, setAlumni] = useState<AlumniProfile[]>(() => loadAlumni());
  const [alumniSyncStatus, setAlumniSyncStatus] = useState<MembersSyncStatus>('fallback');
  const [route, setRoute] = useState<AppRoute>(() => {
    if (isAdminLocation()) {
      return 'admin';
    }
    return 'home';
  });
  const [activeMemberId, setActiveMemberId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const qMember = params.get('member');
      if (qMember) return qMember;
    }
    return '';
  });
  const [activeAlumniId, setActiveAlumniId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const qAlumni = params.get('alumni');
      if (qAlumni) return qAlumni;
    }
    return '';
  });
  const [thermalVariant, setThermalVariant] = useState<ThermalVariant>('selector');
  const handleShaderInteraction = useCallback((next: ShaderInteraction) => {
    updateThermalShaderInteraction(next);
  }, []);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isMusicPlaying, setIsMusicPlaying] = useState(false);
  const [activeProjectTrack, setActiveProjectTrack] = useState<WrappedMusicTrack | null>(null);
  const [activeAlumniTrack, setActiveAlumniTrack] = useState<WrappedMusicTrack | null>(null);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [showIntroSting, setShowIntroSting] = useState(false);
  const [showAlumniLogoIntro, setShowAlumniLogoIntro] = useState(false);
  const [introInitialStep, setIntroInitialStep] = useState<IntroStep>('logo');
  const [introPackPhase, setIntroPackPhase] = useState<MomentPackPhase>('sealed');
  const [introThermalVariant, setIntroThermalVariant] = useState<ThermalVariant>('days');
  const [musicTrackStarts, setMusicTrackStarts] = useState<TrackStartMap>(() =>
    loadMusicTrackStarts()
  );
  const musicRef = useRef<MusicPlayerHandle | null>(null);
  const cloudMembersSyncedRef = useRef(false);
  const cloudAlumniSyncedRef = useRef(false);
  const cloudMusicSyncedRef = useRef(false);
  const fetchedMemberIdsRef = useRef<Set<string>>(new Set());
  const fetchedAlumniIdsRef = useRef<Set<string>>(new Set());

  const effectiveThemeTrack = useMemo(
    () => getEffectiveThemeTrack(musicTrackStarts),
    [musicTrackStarts]
  );
  const effectiveMusicPool = useMemo(
    () => getEffectiveMusicPool(musicTrackStarts),
    [musicTrackStarts]
  );
  const effectiveMemberTracks = useMemo(
    () => getEffectiveMemberSlideTracks(musicTrackStarts),
    [musicTrackStarts]
  );
  const effectiveFounderTracks = useMemo(
    () => getEffectiveFounderSlideTracks(musicTrackStarts),
    [musicTrackStarts]
  );

  const upsertSingleMemberInState = useCallback((fresh: MemberProfile) => {
    setMembers((prev) => {
      const idx = prev.findIndex((m) => m.id === fresh.id);
      const next =
        idx >= 0
          ? prev.map((m, i) => (i === idx ? fresh : m))
          : [...prev, fresh].slice(0, MAX_MEMBERS);
      saveMembers(next);
      return next;
    });
  }, []);

  const upsertSingleAlumniInState = useCallback((fresh: AlumniProfile) => {
    setAlumni((prev) => {
      const idx = prev.findIndex((a) => a.id === fresh.id);
      const next =
        idx >= 0
          ? prev.map((a, i) => (i === idx ? fresh : a))
          : [...prev, fresh].slice(0, MAX_ALUMNI);
      saveAlumni(next);
      return next;
    });
  }, []);

  // Use live onSnapshot listeners in Admin for real-time collaboration;
  // on public Wrapped views, hydrate IndexedDB immediately and load Alumni, Members,
  // and Music independently (never block Alumni behind 50 heavy Member documents).
  useEffect(() => {
    if (route === 'admin') {
      cloudMembersSyncedRef.current = true;
      cloudAlumniSyncedRef.current = true;
      cloudMusicSyncedRef.current = true;
      fetchedMemberIdsRef.current.clear();
      fetchedAlumniIdsRef.current.clear();
      const unsubMembers = subscribeMembersFromFirestore(
        (cloudMembers) => {
          setMembers(cloudMembers);
        },
        (status) => {
          setSyncStatus(status);
        }
      );
      const unsubAlumni = subscribeAlumniFromFirestore(
        (cloudAlumni) => {
          setAlumni(cloudAlumni);
        },
        (status) => {
          setAlumniSyncStatus(status);
        }
      );
      const unsubMusic = subscribeMusicSettingsFromFirestore((cloudStarts) => {
        setMusicTrackStarts(cloudStarts);
      });

      return () => {
        unsubMembers();
        unsubAlumni();
        unsubMusic();
      };
    }

    let cancelled = false;
    let retryTimer: number | null = null;
    let retryCount = 0;

    // 1. Hydrate full portraits from IndexedDB immediately if localStorage overflowed earlier
    void loadMembersFromIdbCache().then((cachedMembers) => {
      if (cancelled || cloudMembersSyncedRef.current || !cachedMembers) return;
      setMembers((prev) => {
        const prevMap = new Map(prev.map((m) => [m.id, m]));
        return cachedMembers.map((cm) => {
          const existing = prevMap.get(cm.id);
          if (existing?.portraitUrl && !cm.portraitUrl) {
            return { ...cm, portraitUrl: existing.portraitUrl };
          }
          return cm;
        });
      });
    });

    void loadAlumniFromIdbCache().then((cachedAlumni) => {
      if (cancelled || cloudAlumniSyncedRef.current || !cachedAlumni) return;
      setAlumni((prev) => {
        const prevMap = new Map(prev.map((a) => [a.id, a]));
        return cachedAlumni.map((ca) => {
          const existing = prevMap.get(ca.id);
          if (existing?.portraitUrl && !ca.portraitUrl) {
            return { ...ca, portraitUrl: existing.portraitUrl };
          }
          return ca;
        });
      });
    });

    // 2. Fire independent non-blocking cloud reads with automatic retry on transient failures
    const runPublicSync = () => {
      if (cancelled) return;

      if (!cloudAlumniSyncedRef.current) {
        void loadPublicAlumniOnceFromFirestore().then((alumniRes) => {
          if (cancelled) return;
          if (alumniRes.alumni) {
            cloudAlumniSyncedRef.current = true;
            setAlumni((prev) => {
              const prevById = new Map(prev.map((a) => [a.id, a]));
              return alumniRes.alumni!.map((ca) => {
                const singleFetched =
                  fetchedAlumniIdsRef.current.has(ca.id) ? prevById.get(ca.id) : undefined;
                if (singleFetched?.portraitUrl && !ca.portraitUrl) {
                  return singleFetched;
                }
                return ca;
              });
            });
          } else if (alumniRes.status === 'cloud-empty') {
            cloudAlumniSyncedRef.current = true;
          } else {
            scheduleRetry();
          }
          setAlumniSyncStatus(alumniRes.status);
        });
      }

      if (!cloudMembersSyncedRef.current) {
        void loadPublicMembersOnceFromFirestore().then((membersRes) => {
          if (cancelled) return;
          if (membersRes.members) {
            cloudMembersSyncedRef.current = true;
            setMembers((prev) => {
              const prevById = new Map(prev.map((m) => [m.id, m]));
              return membersRes.members!.map((cm) => {
                const singleFetched =
                  fetchedMemberIdsRef.current.has(cm.id) ? prevById.get(cm.id) : undefined;
                if (singleFetched?.portraitUrl && !cm.portraitUrl) {
                  return singleFetched;
                }
                return cm;
              });
            });
          } else if (membersRes.status === 'cloud-empty') {
            cloudMembersSyncedRef.current = true;
          } else {
            scheduleRetry();
          }
          setSyncStatus(membersRes.status);
        });
      }

      if (!cloudMusicSyncedRef.current) {
        void loadMusicSettingsOnceFromFirestore().then((musicStarts) => {
          if (cancelled) return;
          if (musicStarts) {
            cloudMusicSyncedRef.current = true;
            setMusicTrackStarts(musicStarts);
          }
        });
      }
    };

    const scheduleRetry = () => {
      if (cancelled || retryTimer !== null || retryCount >= 3) return;
      retryCount += 1;
      retryTimer = window.setTimeout(() => {
        retryTimer = null;
        runPublicSync();
      }, 2200 * retryCount);
    };

    const handleResumeSync = () => {
      if (document.visibilityState === 'hidden') return;
      if (!cloudAlumniSyncedRef.current || !cloudMembersSyncedRef.current) {
        runPublicSync();
      }
    };

    runPublicSync();
    window.addEventListener('online', handleResumeSync);
    document.addEventListener('visibilitychange', handleResumeSync);

    return () => {
      cancelled = true;
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
      }
      window.removeEventListener('online', handleResumeSync);
      document.removeEventListener('visibilitychange', handleResumeSync);
    };
  }, [route]);

  // Priority single-document fetch for the currently opened Member or Alumni
  // so their portrait loads in ~150ms even if the 50-doc collection sync is still in flight
  useEffect(() => {
    if (route === 'story' && activeMemberId) {
      if (fetchedMemberIdsRef.current.has(activeMemberId)) return;
      let cancelled = false;
      let retryTimer: number | null = null;

      const fetchSingle = (attempt: number) => {
        void fetchMemberByIdFromFirestore(activeMemberId).then((fresh) => {
          if (cancelled) return;
          if (fresh) {
            fetchedMemberIdsRef.current.add(activeMemberId);
            upsertSingleMemberInState(fresh);
          } else if (attempt < 2 && navigator.onLine !== false) {
            retryTimer = window.setTimeout(() => fetchSingle(attempt + 1), 1500);
          }
        });
      };

      fetchSingle(0);
      return () => {
        cancelled = true;
        if (retryTimer !== null) window.clearTimeout(retryTimer);
      };
    }

    if (route === 'alumni-story' && activeAlumniId) {
      if (fetchedAlumniIdsRef.current.has(activeAlumniId)) return;
      let cancelled = false;
      let retryTimer: number | null = null;

      const fetchSingle = (attempt: number) => {
        void fetchAlumniByIdFromFirestore(activeAlumniId).then((fresh) => {
          if (cancelled) return;
          if (fresh) {
            fetchedAlumniIdsRef.current.add(activeAlumniId);
            upsertSingleAlumniInState(fresh);
          } else if (attempt < 2 && navigator.onLine !== false) {
            retryTimer = window.setTimeout(() => fetchSingle(attempt + 1), 1500);
          }
        });
      };

      fetchSingle(0);
      return () => {
        cancelled = true;
        if (retryTimer !== null) window.clearTimeout(retryTimer);
      };
    }
  }, [
    activeAlumniId,
    activeMemberId,
    route,
    upsertSingleAlumniInState,
    upsertSingleMemberInState,
  ]);

  // Auto-enter story if ?member=id or ?alumni=id query param matches
  useEffect(() => {
    if (route === 'home' && activeAlumniId) {
      const foundAlumni =
        alumni.find((a) => a.id === activeAlumniId) ||
        (activeAlumniId === FOUNDER_ALUMNI_ID ? FOUNDER_ALUMNI_PROFILE : undefined);
      if (foundAlumni) {
        setActiveProjectTrack(null);
        setActiveAlumniTrack(null);
        setShowAlumniLogoIntro(true);
        setThermalVariant('days');
        setRoute('alumni-story');
        return;
      }
    }
    if (route === 'home' && activeMemberId) {
      const found = members.find((m) => m.id === activeMemberId);
      if (found) {
        setRoute('story');
      }
    }
  }, [activeAlumniId, activeMemberId, alumni, members, route]);

  // Sync browser back/forward button & hash navigation
  useEffect(() => {
    const syncFromLocation = () => {
      if (isAdminLocation()) {
        musicRef.current?.stop();
        setActiveProjectTrack(null);
        setActiveAlumniTrack(null);
        setShowAlumniLogoIntro(false);
        setRoute('admin');
      } else {
        const params = new URLSearchParams(window.location.search);
        const qAlumni = params.get('alumni');
        const qMember = params.get('member');
        if (
          qAlumni &&
          (alumni.some((a) => a.id === qAlumni) || qAlumni === FOUNDER_ALUMNI_ID)
        ) {
          setActiveProjectTrack(null);
          setActiveAlumniTrack(null);
          setActiveAlumniId(qAlumni);
          setActiveMemberId('');
          setShowAlumniLogoIntro(true);
          setThermalVariant('days');
          setRoute('alumni-story');
        } else if (qMember && members.some((m) => m.id === qMember)) {
          setActiveAlumniTrack(null);
          setShowAlumniLogoIntro(false);
          setActiveMemberId(qMember);
          setActiveAlumniId('');
          setRoute('story');
        } else {
          musicRef.current?.stop();
          setActiveProjectTrack(null);
          setActiveAlumniTrack(null);
          setShowAlumniLogoIntro(false);
          setActiveMemberId('');
          setActiveAlumniId('');
          setRoute('home');
          setThermalVariant('selector');
        }
      }
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, [alumni, members]);

  const activeMember =
    members.find((m) => m.id === activeMemberId) || members[0];

  const activeAlumni =
    alumni.find((a) => a.id === activeAlumniId) ||
    (activeAlumniId === FOUNDER_ALUMNI_ID ? FOUNDER_ALUMNI_PROFILE : alumni[0]);

  const handleSelectMember = useCallback((m: MemberProfile) => {
    setActiveProjectTrack(null);
    setActiveAlumniTrack(null);
    setShowAlumniLogoIntro(false);
    musicRef.current?.playWithFadeIn();
    setSoundEnabled(true);
    setActiveAlumniId('');
    setActiveMemberId(m.id);
    setThermalVariant('globe');
    setIntroInitialStep('logo');
    setIntroPackPhase('sealed');
    setIntroThermalVariant('days');
    setShowIntroSting(true);
    setRoute('story');
    window.history.pushState({}, '', `/?member=${encodeURIComponent(m.id)}`);
  }, []);

  const handleSelectAlumni = useCallback(
    (a: AlumniProfile) => {
      setActiveProjectTrack(null);
      const firstTrack = isFounderAlumni(a)
        ? effectiveFounderTracks[0]
        : effectiveMusicPool[0];
      if (firstTrack) {
        setActiveAlumniTrack(firstTrack);
        musicRef.current?.loadTrack(firstTrack);
      } else {
        setActiveAlumniTrack(null);
        musicRef.current?.playWithFadeIn();
      }
      setSoundEnabled(true);
      setActiveMemberId('');
      setActiveAlumniId(a.id);
      setShowIntroSting(false);
      setShowAlumniLogoIntro(true);
      setThermalVariant('days');
      setRoute('alumni-story');
      window.history.pushState({}, '', `/?alumni=${encodeURIComponent(a.id)}`);
    },
    [effectiveFounderTracks, effectiveMusicPool]
  );

  const handleExitStory = useCallback(() => {
    musicRef.current?.stop();
    setActiveProjectTrack(null);
    setActiveAlumniTrack(null);
    setIsMusicPlaying(false);
    setIsShareModalOpen(false);
    setShowIntroSting(false);
    setShowAlumniLogoIntro(false);
    setIntroInitialStep('logo');
    setIntroPackPhase('sealed');
    setIntroThermalVariant('days');
    setActiveMemberId('');
    setActiveAlumniId('');
    setRoute('home');
    setThermalVariant('selector');
    window.history.pushState({}, '', '/');
  }, []);

  const handlePlayDemo = useCallback(() => {
    const demoMember = members[0];
    if (!demoMember) return;
    setActiveProjectTrack(null);
    setActiveAlumniTrack(null);
    musicRef.current?.playWithFadeIn();
    setSoundEnabled(true);
    setActiveMemberId(demoMember.id);
    setThermalVariant('globe');
    setIntroInitialStep('logo');
    setIntroPackPhase('sealed');
    setIntroThermalVariant('days');
    setShowIntroSting(true);
    setRoute('story');
    window.history.pushState({}, '', `/?member=${encodeURIComponent(demoMember.id)}`);
  }, [members]);

  const handleToggleSound = useCallback(() => {
    const currentlyPlaying = soundEnabled && isMusicPlaying;
    if (currentlyPlaying) {
      musicRef.current?.muteAndPause();
      setSoundEnabled(false);
      setIsMusicPlaying(false);
    } else {
      musicRef.current?.unmuteAndPlay();
      setSoundEnabled(true);
    }
  }, [isMusicPlaying, soundEnabled]);

  const handleSelectMemberSlideTrack = useCallback((track: WrappedMusicTrack) => {
    setActiveAlumniTrack(null);
    setActiveProjectTrack(track);
    setSoundEnabled(true);
    musicRef.current?.loadTrack(track);
  }, []);

  const handleSelectAlumniSlideTrack = useCallback((track: WrappedMusicTrack) => {
    setActiveProjectTrack(null);
    setActiveAlumniTrack(track);
    setSoundEnabled(true);
    musicRef.current?.loadTrack(track);
  }, []);

  const handleUpsertMember = useCallback(
    async (
      member: MemberProfile,
      nextList: MemberProfile[]
    ): Promise<CloudWriteResult> => {
      const cleanMember = normalizeMemberProfile(member);
      const cleanList = nextList.map((m) =>
        m.id === cleanMember.id ? cleanMember : m
      );
      const localOk = saveMembers(cleanList);
      setMembers(cleanList);

      if (!isFirebaseConfigured) {
        return { localSaved: localOk, cloudSaved: false };
      }
      if (!auth?.currentUser) {
        return {
          localSaved: localOk,
          cloudSaved: false,
          message:
            'Đã lưu tạm trên trình duyệt. Hãy đăng nhập Google Admin để đồng bộ lên Firestore.',
        };
      }

      try {
        const { activitiesSynced } = await saveMemberToFirestore(cleanMember);
        return {
          localSaved: localOk,
          cloudSaved: true,
          ...(activitiesSynced
            ? {}
            : {
                message:
                  'Đã đồng bộ hồ sơ, Thẻ 3D & Slide 4 lên Firestore (cần cập nhật firestore.rules trên Firebase Console để đồng bộ cả nhật ký hoạt động).',
              }),
        };
      } catch (err) {
        return {
          localSaved: localOk,
          cloudSaved: false,
          message: formatCloudErrorMessage(err),
        };
      }
    },
    []
  );

  const handleBatchUpdateMembers = useCallback(
    async (
      nextList: MemberProfile[],
      changedIds?: string[]
    ): Promise<CloudWriteResult> => {
      const cleanList = nextList
        .slice(0, MAX_MEMBERS)
        .map((m) => normalizeMemberProfile(m));
      const localOk = saveMembers(cleanList);
      setMembers(cleanList);

      if (!isFirebaseConfigured) {
        return { localSaved: localOk, cloudSaved: false };
      }
      if (!auth?.currentUser) {
        return {
          localSaved: localOk,
          cloudSaved: false,
          message:
            'Đã lưu thay đổi cục bộ trên trình duyệt. Hãy đăng nhập Google Admin để đồng bộ lên Firestore.',
        };
      }

      try {
        const { activitiesSynced } = await syncMembersBatchToFirestore(
          cleanList,
          changedIds
        );
        return {
          localSaved: localOk,
          cloudSaved: true,
          ...(activitiesSynced
            ? {}
            : {
                message:
                  'Đã đồng bộ hồ sơ, Thẻ 3D & Slide 4 lên Firestore (cần cập nhật firestore.rules trên Firebase Console để lưu kèm nhật ký hoạt động).',
              }),
        };
      } catch (err) {
        return {
          localSaved: localOk,
          cloudSaved: false,
          message: formatCloudErrorMessage(err),
        };
      }
    },
    []
  );

  const handleDeleteMember = useCallback(
    async (
      memberId: string,
      nextList: MemberProfile[]
    ): Promise<CloudWriteResult> => {
      const localOk = saveMembers(nextList);
      setMembers(nextList);

      if (!isFirebaseConfigured) {
        return { localSaved: localOk, cloudSaved: false };
      }
      if (!auth?.currentUser) {
        return {
          localSaved: localOk,
          cloudSaved: false,
          message:
            'Đã xóa tạm trên trình duyệt. Đăng nhập Google Admin để xóa trên Firestore.',
        };
      }

      try {
        await deleteMemberFromFirestore(memberId);
        return { localSaved: localOk, cloudSaved: true };
      } catch (err) {
        return {
          localSaved: localOk,
          cloudSaved: false,
          message: formatCloudErrorMessage(err),
        };
      }
    },
    []
  );

  const handleResetDefaults = useCallback(async (): Promise<CloudWriteResult> => {
    const defaults = resetMembersToDefault();
    setMembers(defaults);

    if (!isFirebaseConfigured) {
      return { localSaved: true, cloudSaved: false };
    }
    if (!auth?.currentUser) {
      return {
        localSaved: true,
        cloudSaved: false,
        message:
          'Đã khôi phục dữ liệu mẫu cục bộ. Đăng nhập Google Admin để đồng bộ lên Firestore.',
      };
    }

    try {
      const { members: synced, activitiesSynced } =
        await resetMembersInFirestore(members);
      setMembers(synced);
      return {
        localSaved: true,
        cloudSaved: true,
        ...(activitiesSynced
          ? {}
          : {
              message:
                'Đã khôi phục dữ liệu mẫu lên Firestore (cần cập nhật firestore.rules trên Firebase Console để lưu kèm nhật ký 8 hoạt động).',
            }),
      };
    } catch (err) {
      return {
        localSaved: true,
        cloudSaved: false,
        message: formatCloudErrorMessage(err),
      };
    }
  }, [members]);

  const handleSyncAllToCloud = useCallback(async (): Promise<CloudWriteResult> => {
    if (!isFirebaseConfigured || !auth?.currentUser) {
      return {
        localSaved: true,
        cloudSaved: false,
        message: 'Vui lòng đăng nhập Google Admin trước khi đồng bộ lên Firestore.',
      };
    }
    try {
      const { activitiesSynced } = await syncMembersBatchToFirestore(members);
      return {
        localSaved: true,
        cloudSaved: true,
        ...(activitiesSynced
          ? {}
          : {
              message:
                'Đã đồng bộ hồ sơ & Slide lên Firestore (cần cập nhật firestore.rules trên Firebase Console để lưu kèm nhật ký hoạt động).',
            }),
      };
    } catch (err) {
      return {
        localSaved: true,
        cloudSaved: false,
        message: formatCloudErrorMessage(err),
      };
    }
  }, [members]);

  const handleUpsertAlumni = useCallback(
    async (
      alumniItem: AlumniProfile,
      nextList: AlumniProfile[]
    ): Promise<CloudWriteResult> => {
      const cleanAlumni = normalizeAlumniProfile(alumniItem);
      const cleanList = nextList
        .slice(0, MAX_ALUMNI)
        .map((a) => (a.id === cleanAlumni.id ? cleanAlumni : normalizeAlumniProfile(a)));
      const localOk = saveAlumni(cleanList);
      setAlumni(cleanList);

      if (!isFirebaseConfigured) {
        return { localSaved: localOk, cloudSaved: false };
      }
      if (!auth?.currentUser) {
        return {
          localSaved: localOk,
          cloudSaved: false,
          message:
            'Đã lưu tạm trên trình duyệt. Hãy đăng nhập Google Admin để đồng bộ lên Firestore.',
        };
      }

      try {
        await saveAlumniToFirestore(cleanAlumni);
        return {
          localSaved: localOk,
          cloudSaved: true,
        };
      } catch (err) {
        return {
          localSaved: localOk,
          cloudSaved: false,
          message: formatCloudErrorMessage(err),
        };
      }
    },
    []
  );

  const handleDeleteAlumni = useCallback(
    async (
      alumniId: string,
      nextList: AlumniProfile[]
    ): Promise<CloudWriteResult> => {
      const cleanList = nextList.slice(0, MAX_ALUMNI);
      const localOk = saveAlumni(cleanList);
      setAlumni(cleanList);

      if (!isFirebaseConfigured) {
        return { localSaved: localOk, cloudSaved: false };
      }
      if (!auth?.currentUser) {
        return {
          localSaved: localOk,
          cloudSaved: false,
          message:
            'Đã xóa tạm trên trình duyệt. Đăng nhập Google Admin để xóa trên Firestore.',
        };
      }

      try {
        await deleteAlumniFromFirestore(alumniId);
        return { localSaved: localOk, cloudSaved: true };
      } catch (err) {
        return {
          localSaved: localOk,
          cloudSaved: false,
          message: formatCloudErrorMessage(err),
        };
      }
    },
    []
  );

  const handleResetAlumniDefaults = useCallback(async (): Promise<CloudWriteResult> => {
    const defaults = resetAlumniToDefault();
    setAlumni(defaults);

    if (!isFirebaseConfigured) {
      return { localSaved: true, cloudSaved: false };
    }
    if (!auth?.currentUser) {
      return {
        localSaved: true,
        cloudSaved: false,
        message:
          `Đã khôi phục ${DEFAULT_ALUMNI.length} Cựu thành viên & Khách mời mẫu cục bộ. Đăng nhập Google Admin để đồng bộ lên Firestore.`,
      };
    }

    try {
      const synced = await resetAlumniInFirestore(alumni);
      setAlumni(synced);
      return {
        localSaved: true,
        cloudSaved: true,
      };
    } catch (err) {
      return {
        localSaved: true,
        cloudSaved: false,
        message: formatCloudErrorMessage(err),
      };
    }
  }, [alumni]);

  const handleRestoreMissingAlumni = useCallback(async (): Promise<
    CloudWriteResult & { addedCount: number; restoredNames: string[] }
  > => {
    const { nextList, addedItems } = buildRestoredAlumniList(alumni);
    const restoredNames = addedItems.map((a) => getAlumniDisplayName(a));
    if (addedItems.length === 0) {
      return {
        localSaved: true,
        cloudSaved: Boolean(isFirebaseConfigured && auth?.currentUser),
        addedCount: 0,
        restoredNames: [],
        message: `Danh sách Cựu thành viên & Khách mời đã có đầy đủ cả ${DEFAULT_ALUMNI.length} hồ sơ gốc.`,
      };
    }

    const localOk = saveAlumni(nextList);
    setAlumni(nextList);

    if (!isFirebaseConfigured) {
      return {
        localSaved: localOk,
        cloudSaved: false,
        addedCount: addedItems.length,
        restoredNames,
      };
    }
    if (!auth?.currentUser) {
      return {
        localSaved: localOk,
        cloudSaved: false,
        addedCount: addedItems.length,
        restoredNames,
        message: `Đã khôi phục cục bộ ${addedItems.length} Cựu thành viên bị thiếu (${restoredNames.join(', ')}). Hãy đăng nhập Google Admin để đồng bộ lên Firestore.`,
      };
    }

    try {
      const synced = await restoreMissingAlumniInFirestore(alumni);
      setAlumni(synced.alumni);
      return {
        localSaved: true,
        cloudSaved: true,
        addedCount: synced.addedItems.length,
        restoredNames: synced.addedItems.map((a) => getAlumniDisplayName(a)),
      };
    } catch (err) {
      return {
        localSaved: localOk,
        cloudSaved: false,
        addedCount: addedItems.length,
        restoredNames,
        message: formatCloudErrorMessage(err),
      };
    }
  }, [alumni]);

  const handleSyncAllAlumniToCloud = useCallback(async (): Promise<CloudWriteResult> => {
    if (!isFirebaseConfigured || !auth?.currentUser) {
      return {
        localSaved: true,
        cloudSaved: false,
        message: 'Vui lòng đăng nhập Google Admin trước khi đồng bộ lên Firestore.',
      };
    }
    try {
      await syncAlumniBatchToFirestore(alumni);
      return {
        localSaved: true,
        cloudSaved: true,
      };
    } catch (err) {
      return {
        localSaved: true,
        cloudSaved: false,
        message: formatCloudErrorMessage(err),
      };
    }
  }, [alumni]);

  const handleSaveMusicStarts = useCallback(
    async (nextStarts: TrackStartMap): Promise<CloudWriteResult> => {
      const localOk = saveMusicTrackStarts(nextStarts);
      setMusicTrackStarts(nextStarts);

      if (!isFirebaseConfigured) {
        return { localSaved: localOk, cloudSaved: false };
      }
      if (!auth?.currentUser) {
        return {
          localSaved: localOk,
          cloudSaved: false,
          message:
            'Đã lưu điệp khúc tạm trên thiết bị. Hãy đăng nhập Google Admin để đồng bộ lên Firestore cho mọi người.',
        };
      }

      try {
        const synced = await saveMusicSettingsToFirestore(nextStarts);
        setMusicTrackStarts(synced);
        return { localSaved: localOk, cloudSaved: true };
      } catch (err) {
        return {
          localSaved: localOk,
          cloudSaved: false,
          message: formatCloudErrorMessage(err),
        };
      }
    },
    []
  );

  return (
    <ErrorBoundary>
      <div className="relative min-h-[100dvh] w-full bg-[#141414] text-white overflow-x-hidden">
        {/* Persistent Hidden 2x2 YouTube Background Music Player (2026 Spotify Wrapped Theme) */}
        <BackgroundMusicPlayer
          ref={musicRef}
          isStoryActive={route === 'story' || route === 'alumni-story'}
          soundEnabled={soundEnabled}
          themeTrack={effectiveThemeTrack}
          onPlaybackStateChange={setIsMusicPlaying}
        />

        {/* Persistent Topographic Thermal Camera Wave Shader (paused on /admin and when share modal is open) */}
        <ThermalShaderCanvas
          variant={
            route === 'story'
              ? showIntroSting
                ? introThermalVariant
                : thermalVariant
              : route === 'alumni-story'
                ? thermalVariant
                : 'selector'
          }
          paused={
            route === 'admin' ||
            ((route === 'story' || route === 'alumni-story') && isShareModalOpen)
          }
          className="fixed inset-0 h-full w-full z-0"
        />

        {/* Drifting Twinkling Stardust Particles & Film Grain (disabled in /admin for zero-jitter typing) */}
        {route !== 'admin' && <StardustOverlay />}
        {route !== 'admin' && <FilmGrainOverlay opacity={0.18} />}

        {/* Active Route View */}
        {route === 'home' && (
          <HomeEntry
            members={members}
            alumni={alumni}
            onSelectMember={handleSelectMember}
            onSelectAlumni={handleSelectAlumni}
            onPlayDemo={handlePlayDemo}
          />
        )}

        {route === 'story' && activeMember && showIntroSting && (
          <UnicornIntroSting
            member={activeMember}
            initialStep={introInitialStep}
            initialPackPhase={introPackPhase}
            soundEnabled={soundEnabled}
            isMusicPlaying={isMusicPlaying}
            onToggleSound={handleToggleSound}
            onBackHome={handleExitStory}
            onVariantChange={setIntroThermalVariant}
            onShaderInteraction={handleShaderInteraction}
            onComplete={() => setShowIntroSting(false)}
          />
        )}

        {route === 'story' && activeMember && !showIntroSting && (
          <StoryStage
            member={activeMember}
            musicPool={effectiveMemberTracks}
            soundEnabled={soundEnabled}
            isMusicPlaying={soundEnabled && isMusicPlaying}
            activeTrack={activeProjectTrack}
            onSelectSlideTrack={handleSelectMemberSlideTrack}
            onToggleSound={handleToggleSound}
            onExit={handleExitStory}
            onRewindToIntroPack={() => {
              setActiveProjectTrack(null);
              if (soundEnabled) {
                musicRef.current?.playWithFadeIn();
              }
              setIntroInitialStep('momentPack');
              setIntroPackPhase('revealed');
              setIntroThermalVariant('pack');
              setShowIntroSting(true);
            }}
            onVariantChange={setThermalVariant}
            onShaderInteraction={handleShaderInteraction}
            onShareOpenChange={setIsShareModalOpen}
          />
        )}

        {route === 'alumni-story' && activeAlumni && showAlumniLogoIntro && (
          <UnicornLogoSting
            soundEnabled={soundEnabled}
            onBackHome={handleExitStory}
            onComplete={() => setShowAlumniLogoIntro(false)}
          />
        )}

        {route === 'alumni-story' && activeAlumni && !showAlumniLogoIntro && (
          <AlumniStoryStage
            alumni={activeAlumni}
            musicPool={effectiveMusicPool}
            founderSlideTracks={effectiveFounderTracks}
            soundEnabled={soundEnabled}
            isMusicPlaying={soundEnabled && isMusicPlaying}
            activeTrack={activeAlumniTrack}
            onSelectPhotoTrack={handleSelectAlumniSlideTrack}
            onToggleSound={handleToggleSound}
            onExit={handleExitStory}
            onVariantChange={setThermalVariant}
            onShaderInteraction={handleShaderInteraction}
            onShareOpenChange={setIsShareModalOpen}
          />
        )}

        {route === 'admin' && (
          <AdminPanel
            members={members}
            syncStatus={syncStatus}
            alumni={alumni}
            alumniSyncStatus={alumniSyncStatus}
            musicTrackStarts={musicTrackStarts}
            onSaveMusicStarts={handleSaveMusicStarts}
            onUpsertMember={handleUpsertMember}
            onBatchUpdateMembers={handleBatchUpdateMembers}
            onDeleteMember={handleDeleteMember}
            onResetDefaults={handleResetDefaults}
            onSyncAllToCloud={handleSyncAllToCloud}
            onPreviewMember={handleSelectMember}
            onUpsertAlumni={handleUpsertAlumni}
            onDeleteAlumni={handleDeleteAlumni}
            onResetAlumniDefaults={handleResetAlumniDefaults}
            onRestoreMissingAlumni={handleRestoreMissingAlumni}
            onSyncAllAlumniToCloud={handleSyncAllAlumniToCloud}
            onPreviewAlumni={handleSelectAlumni}
            onBackHome={handleExitStory}
          />
        )}
      </div>
    </ErrorBoundary>
  );
}
