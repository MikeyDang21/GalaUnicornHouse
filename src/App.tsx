import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_MEMBERS, MemberProfile } from './types';
import {
  MembersSyncStatus,
  deleteMemberFromFirestore,
  loadMembers,
  normalizeMemberProfile,
  resetMembersInFirestore,
  resetMembersToDefault,
  saveMemberToFirestore,
  saveMembers,
  subscribeMembersFromFirestore,
  syncMembersBatchToFirestore,
} from './data/members';
import { auth, isFirebaseConfigured } from './lib/firebase';
import {
  ShaderInteraction,
  ThermalShaderCanvas,
  ThermalVariant,
} from './components/ThermalShaderCanvas';
import { FilmGrainOverlay } from './components/FilmGrainOverlay';
import { StardustOverlay } from './components/StardustOverlay';
import { HomeEntry } from './components/HomeEntry';
import { StoryStage } from './components/StoryStage';
import { AdminPanel, CloudWriteResult } from './components/AdminPanel';
import {
  BackgroundMusicPlayer,
  MusicPlayerHandle,
} from './components/BackgroundMusicPlayer';
import { IntroStep, MomentPackPhase, UnicornIntroSting } from './components/UnicornIntroSting';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WrappedMusicTrack } from './data/projectTracks';

type AppRoute = 'home' | 'story' | 'admin';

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
  const [thermalVariant, setThermalVariant] = useState<ThermalVariant>('selector');
  const [shaderInteraction, setShaderInteraction] = useState<ShaderInteraction>({
    nx: 0,
    ny: 0,
    impulse: 0,
  });
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isMusicPlaying, setIsMusicPlaying] = useState(false);
  const [activeProjectTrack, setActiveProjectTrack] = useState<WrappedMusicTrack | null>(null);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [showIntroSting, setShowIntroSting] = useState(false);
  const [introInitialStep, setIntroInitialStep] = useState<IntroStep>('logo');
  const [introPackPhase, setIntroPackPhase] = useState<MomentPackPhase>('sealed');
  const [introThermalVariant, setIntroThermalVariant] = useState<ThermalVariant>('days');
  const musicRef = useRef<MusicPlayerHandle | null>(null);

  // Real-time Firestore listener (falls back silently to DEFAULT_MEMBERS / localStorage if unconfigured or offline)
  useEffect(() => {
    const unsubscribe = subscribeMembersFromFirestore(
      (cloudMembers) => {
        setMembers(cloudMembers);
      },
      (status) => {
        setSyncStatus(status);
      }
    );
    return unsubscribe;
  }, []);

  // Auto-enter story if ?member=id query param matches a member
  useEffect(() => {
    if (route === 'home' && activeMemberId) {
      const found = members.find((m) => m.id === activeMemberId);
      if (found) {
        setRoute('story');
      }
    }
  }, [activeMemberId, members, route]);

  // Sync browser back/forward button & hash navigation
  useEffect(() => {
    const syncFromLocation = () => {
      if (isAdminLocation()) {
        musicRef.current?.stop();
        setActiveProjectTrack(null);
        setRoute('admin');
      } else {
        const params = new URLSearchParams(window.location.search);
        const qMember = params.get('member');
        if (qMember && members.some((m) => m.id === qMember)) {
          setActiveMemberId(qMember);
          setRoute('story');
        } else {
          musicRef.current?.stop();
          setActiveProjectTrack(null);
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
  }, [members]);

  const activeMember =
    members.find((m) => m.id === activeMemberId) || members[0];

  const handleSelectMember = useCallback((m: MemberProfile) => {
    setActiveProjectTrack(null);
    musicRef.current?.playWithFadeIn();
    setSoundEnabled(true);
    setActiveMemberId(m.id);
    setThermalVariant('globe');
    setIntroInitialStep('logo');
    setIntroPackPhase('sealed');
    setIntroThermalVariant('days');
    setShowIntroSting(true);
    setRoute('story');
    window.history.pushState({}, '', `/?member=${encodeURIComponent(m.id)}`);
  }, []);

  const handleExitStory = useCallback(() => {
    musicRef.current?.stop();
    setActiveProjectTrack(null);
    setIsMusicPlaying(false);
    setIsShareModalOpen(false);
    setShowIntroSting(false);
    setIntroInitialStep('logo');
    setIntroPackPhase('sealed');
    setIntroThermalVariant('days');
    setActiveMemberId('');
    setRoute('home');
    setThermalVariant('selector');
    window.history.pushState({}, '', '/');
  }, []);

  const handlePlayDemo = useCallback(() => {
    const demoMember = members[0];
    if (!demoMember) return;
    setActiveProjectTrack(null);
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

  const handlePlayProjectTrack = useCallback(
    (track: WrappedMusicTrack) => {
      if (activeProjectTrack?.videoId === track.videoId) {
        if (soundEnabled && isMusicPlaying) {
          musicRef.current?.muteAndPause();
          setSoundEnabled(false);
          setIsMusicPlaying(false);
        } else {
          setSoundEnabled(true);
          musicRef.current?.unmuteAndPlay();
        }
        return;
      }
      setActiveProjectTrack(track);
      setSoundEnabled(true);
      musicRef.current?.loadTrack(track);
    },
    [activeProjectTrack, isMusicPlaying, soundEnabled]
  );

  const handleLeaveProjectsSlide = useCallback(() => {
    if (!activeProjectTrack) return;
    setActiveProjectTrack(null);
    setSoundEnabled(true);
    musicRef.current?.playWithFadeIn();
  }, [activeProjectTrack]);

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
                  'Đã đồng bộ điểm, Thẻ 3D & Slide 4 lên Firestore (cần cập nhật firestore.rules trên Firebase Console để đồng bộ cả nhật ký 8 hoạt động).',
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
    async (nextList: MemberProfile[]): Promise<CloudWriteResult> => {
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
            'Đã tính điểm & xếp hạng tự động trên trình duyệt. Hãy đăng nhập Google Admin để đồng bộ lên Firestore.',
        };
      }

      try {
        const { activitiesSynced } = await syncMembersBatchToFirestore(cleanList);
        return {
          localSaved: localOk,
          cloudSaved: true,
          ...(activitiesSynced
            ? {}
            : {
                message:
                  'Đã tính điểm & đồng bộ hạng/Thẻ 3D/Slide 4 lên Firestore (cần cập nhật firestore.rules trên Firebase Console để lưu kèm nhật ký 8 hoạt động).',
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
                'Đã đồng bộ điểm & Slide lên Firestore (cần cập nhật firestore.rules trên Firebase Console để lưu kèm nhật ký 8 hoạt động).',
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

  return (
    <ErrorBoundary>
      <div className="relative min-h-[100dvh] w-full bg-[#141414] text-white overflow-x-hidden">
        {/* Persistent Hidden 2x2 YouTube Background Music Player (2026 Spotify Wrapped Theme) */}
        <BackgroundMusicPlayer
          ref={musicRef}
          isStoryActive={route === 'story'}
          soundEnabled={soundEnabled}
          onPlaybackStateChange={setIsMusicPlaying}
        />

        {/* Persistent Topographic Thermal Camera Wave Shader (40fps cap, paused when hidden/modal open) */}
        <ThermalShaderCanvas
          variant={
            route === 'story'
              ? showIntroSting
                ? introThermalVariant
                : thermalVariant
              : 'selector'
          }
          interaction={shaderInteraction}
          paused={route === 'story' && isShareModalOpen}
          className="fixed inset-0 h-full w-full z-0"
        />

        {/* Drifting Twinkling Stardust Particles in front of thermal corner waves across all slides */}
        <StardustOverlay />

        {/* Tactile Analog TV Static / Film Grain Overlay */}
        <FilmGrainOverlay opacity={0.18} />

        {/* Active Route View */}
        {route === 'home' && (
          <HomeEntry
            members={members}
            onSelectMember={handleSelectMember}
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
            onShaderInteraction={setShaderInteraction}
            onComplete={() => setShowIntroSting(false)}
          />
        )}

        {route === 'story' && activeMember && !showIntroSting && (
          <StoryStage
            member={activeMember}
            allMembers={members}
            soundEnabled={soundEnabled}
            isMusicPlaying={soundEnabled && isMusicPlaying}
            activeTrack={activeProjectTrack}
            onPlayProjectTrack={handlePlayProjectTrack}
            onLeaveProjectsSlide={handleLeaveProjectsSlide}
            onToggleSound={handleToggleSound}
            onExit={handleExitStory}
            onRewindToIntroPack={() => {
              handleLeaveProjectsSlide();
              setIntroInitialStep('momentPack');
              setIntroPackPhase('revealed');
              setIntroThermalVariant('pack');
              setShowIntroSting(true);
            }}
            onVariantChange={setThermalVariant}
            onShaderInteraction={setShaderInteraction}
            onShareOpenChange={setIsShareModalOpen}
          />
        )}

        {route === 'admin' && (
          <AdminPanel
            members={members}
            syncStatus={syncStatus}
            onUpsertMember={handleUpsertMember}
            onBatchUpdateMembers={handleBatchUpdateMembers}
            onDeleteMember={handleDeleteMember}
            onResetDefaults={handleResetDefaults}
            onSyncAllToCloud={handleSyncAllToCloud}
            onPreviewMember={handleSelectMember}
            onBackHome={handleExitStory}
          />
        )}
      </div>
    </ErrorBoundary>
  );
}
