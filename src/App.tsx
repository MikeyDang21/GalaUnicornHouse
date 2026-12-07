import { useCallback, useEffect, useRef, useState } from 'react';
import { MemberProfile } from './types';
import { loadMembers, resetMembersToDefault, saveMembers } from './data/members';
import {
  ShaderInteraction,
  ThermalShaderCanvas,
  ThermalVariant,
} from './components/ThermalShaderCanvas';
import { FilmGrainOverlay } from './components/FilmGrainOverlay';
import { HomeEntry } from './components/HomeEntry';
import { StoryStage } from './components/StoryStage';
import { AdminPanel } from './components/AdminPanel';
import {
  BackgroundMusicPlayer,
  MusicPlayerHandle,
} from './components/BackgroundMusicPlayer';
import { UnicornIntroSting } from './components/UnicornIntroSting';

type AppRoute = 'home' | 'story' | 'admin';

export default function App() {
  const [members, setMembers] = useState<MemberProfile[]>(() => loadMembers());
  const [route, setRoute] = useState<AppRoute>(() => {
    if (typeof window !== 'undefined' && window.location.pathname === '/admin') {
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
  const [showIntroSting, setShowIntroSting] = useState(false);
  const musicRef = useRef<MusicPlayerHandle | null>(null);

  // Auto-enter story if ?member=id query param matches a member
  useEffect(() => {
    if (route === 'home' && activeMemberId) {
      const found = members.find((m) => m.id === activeMemberId);
      if (found) {
        setRoute('story');
      }
    }
  }, [activeMemberId, members, route]);

  // Sync browser back/forward button
  useEffect(() => {
    const onPopState = () => {
      if (window.location.pathname === '/admin') {
        musicRef.current?.stop();
        setRoute('admin');
      } else {
        const params = new URLSearchParams(window.location.search);
        const qMember = params.get('member');
        if (qMember && members.some((m) => m.id === qMember)) {
          setActiveMemberId(qMember);
          setRoute('story');
        } else {
          musicRef.current?.stop();
          setRoute('home');
          setThermalVariant('selector');
        }
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [members]);

  const activeMember =
    members.find((m) => m.id === activeMemberId) || members[0];

  const handleSelectMember = useCallback((m: MemberProfile) => {
    setSoundEnabled(true);
    musicRef.current?.playWithFadeIn();
    setActiveMemberId(m.id);
    setThermalVariant('intro');
    setShowIntroSting(true);
    setRoute('story');
    window.history.pushState({}, '', `/?member=${encodeURIComponent(m.id)}`);
  }, []);

  const handleExitStory = useCallback(() => {
    musicRef.current?.stop();
    setShowIntroSting(false);
    setActiveMemberId('');
    setRoute('home');
    setThermalVariant('selector');
    window.history.pushState({}, '', '/');
  }, []);

  const handlePlayDemo = useCallback(() => {
    const demoMember = members[0];
    if (!demoMember) return;
    setSoundEnabled(true);
    musicRef.current?.playWithFadeIn();
    setActiveMemberId(demoMember.id);
    setThermalVariant('intro');
    setShowIntroSting(true);
    setRoute('story');
    window.history.pushState({}, '', `/?member=${encodeURIComponent(demoMember.id)}`);
  }, [members]);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (next) {
        musicRef.current?.unmuteAndPlay();
      } else {
        musicRef.current?.muteAndPause();
      }
      return next;
    });
  }, []);

  const handleSaveAll = useCallback((updated: MemberProfile[]) => {
    const ok = saveMembers(updated);
    if (ok) {
      setMembers(updated);
    }
    return ok;
  }, []);

  const handleResetDefaults = useCallback(() => {
    const defaults = resetMembersToDefault();
    setMembers(defaults);
  }, []);

  return (
    <div className="relative min-h-[100dvh] w-full bg-[#141414] text-white overflow-x-hidden">
      {/* Persistent Hidden 1x1 YouTube Background Music Player (2026 Spotify Wrapped Theme) */}
      <BackgroundMusicPlayer
        ref={musicRef}
        isStoryActive={route === 'story'}
        soundEnabled={soundEnabled}
      />

      {/* Persistent 60fps Topographic Thermal Camera Wave Shader */}
      <ThermalShaderCanvas
        variant={route === 'story' ? thermalVariant : 'selector'}
        interaction={shaderInteraction}
        className="fixed inset-0 h-full w-full z-0"
      />

      {/* Tactile Analog Film Grain Overlay (opacity: 0.11) */}
      <FilmGrainOverlay opacity={0.11} />

      {/* Active Route View */}
      {route === 'home' && (
        <HomeEntry
          members={members}
          onSelectMember={handleSelectMember}
          onPlayDemo={handlePlayDemo}
        />
      )}

      {route === 'story' && activeMember && showIntroSting && (
        <UnicornIntroSting onComplete={() => setShowIntroSting(false)} />
      )}

      {route === 'story' && activeMember && !showIntroSting && (
        <StoryStage
          member={activeMember}
          allMembers={members}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          onExit={handleExitStory}
          onVariantChange={setThermalVariant}
          onShaderInteraction={setShaderInteraction}
        />
      )}

      {route === 'admin' && (
        <AdminPanel
          members={members}
          onSaveAll={handleSaveAll}
          onResetDefaults={handleResetDefaults}
          onPreviewMember={handleSelectMember}
          onBackHome={handleExitStory}
        />
      )}
    </div>
  );
}
