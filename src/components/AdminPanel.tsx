import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Eye,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { ADMIN_PIN, MAX_MEMBERS, MemberProfile } from '../types';
import { MemberPortrait } from './MemberPortrait';
import { UnicornMark } from './UnicornMark';
import { compressPortraitFile } from '../utils/imageCompressor';
import { createBlankMember } from '../data/members';

interface AdminPanelProps {
  members: MemberProfile[];
  onSaveAll: (updated: MemberProfile[]) => boolean;
  onResetDefaults: () => void;
  onPreviewMember: (member: MemberProfile) => void;
  onBackHome: () => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  members,
  onSaveAll,
  onResetDefaults,
  onPreviewMember,
  onBackHome,
}) => {
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const [selectedId, setSelectedId] = useState<string>(members[0]?.id || '');
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<MemberProfile | null>(members[0] || null);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = [...members].sort((a, b) => a.rank - b.rank);
    if (!q) return sorted;
    return sorted.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q) ||
        String(m.rank).includes(q)
    );
  }, [members, search]);

  const selectMember = (m: MemberProfile) => {
    setSelectedId(m.id);
    setDraft(JSON.parse(JSON.stringify(m)) as MemberProfile);
    setStatusMsg('');
  };

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim().toUpperCase() === ADMIN_PIN) {
      setUnlocked(true);
      setPinError('');
    } else {
      setPinError('Mã PIN không chính xác. Vui lòng thử lại.');
    }
  };

  const handleAddMember = () => {
    if (members.length >= MAX_MEMBERS) {
      setStatusMsg(`Đã đạt giới hạn tối đa ${MAX_MEMBERS} thành viên.`);
      return;
    }
    const blank = createBlankMember(members.length);
    const next = [...members, blank];
    const ok = onSaveAll(next);
    if (ok) {
      selectMember(blank);
      setStatusMsg('Đã thêm thành viên mới.');
    } else {
      setStatusMsg('Bộ nhớ trình duyệt đầy — hãy giảm dung lượng hoặc số lượng ảnh.');
    }
  };

  const handleSaveDraft = () => {
    if (!draft) return;
    const next = members.map((m) => (m.id === draft.id ? draft : m));
    const ok = onSaveAll(next);
    setStatusMsg(
      ok
        ? 'Đã lưu thông tin thành viên.'
        : 'Lỗi lưu trữ: dung lượng localStorage đã đạt giới hạn.'
    );
  };

  const handleDeleteMember = () => {
    if (!draft) return;
    if (members.length <= 1) {
      setStatusMsg('Cần giữ lại ít nhất 1 thành viên.');
      return;
    }
    const next = members.filter((m) => m.id !== draft.id);
    onSaveAll(next);
    selectMember(next[0]);
    setStatusMsg('Đã xóa thành viên.');
  };

  const handleUploadPortrait = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !draft) return;
    setUploadingImg(true);
    setStatusMsg('');
    try {
      const compressed = await compressPortraitFile(file, 480, 0.82);
      const updated = { ...draft, portraitUrl: compressed };
      setDraft(updated);
      const next = members.map((m) => (m.id === updated.id ? updated : m));
      const ok = onSaveAll(next);
      setStatusMsg(
        ok
          ? 'Đã nén vuông 480x480 và cập nhật ảnh chân dung.'
          : 'Ảnh đã nén nhưng vượt giới hạn lưu trữ trình duyệt.'
      );
    } catch {
      setStatusMsg('Không thể xử lý tệp ảnh này.');
    } finally {
      setUploadingImg(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCopyShareLink = () => {
    if (!draft) return;
    const url = `${window.location.origin}/?member=${encodeURIComponent(draft.id)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  if (!unlocked) {
    return (
      <div className="relative z-20 flex min-h-[100dvh] w-full items-center justify-center px-5">
        <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-black/65 p-7 backdrop-blur-xl shadow-2xl">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2.5">
              <UnicornMark className="h-9 w-9" />
              <span className="font-syne-wrapped text-[15px] font-extrabold text-white">
                UNICORN ADMIN
              </span>
            </div>
            <button
              type="button"
              onClick={onBackHome}
              className="text-[12.5px] font-semibold text-white/65 hover:text-white cursor-pointer"
            >
              ← Trang chủ
            </button>
          </div>

          <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-[#FCA5A5]/15 text-[#FCA5A5]">
            <Lock className="h-5 w-5" />
          </div>

          <h1 className="font-display-wrapped text-[22px] font-extrabold text-white">
            Quản lý 50 thành viên
          </h1>
          <p className="mt-1.5 text-[13px] text-white/70">
            Nhập mã PIN quản trị viên để chỉnh sửa hồ sơ và tải ảnh chân dung.
          </p>

          <form onSubmit={handlePinSubmit} className="mt-5 space-y-3.5">
            <input
              type="password"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Nhập mã PIN (UNICORN2026)"
              autoFocus
              className="h-12 w-full rounded-xl border border-white/15 bg-white/8 px-4 text-[14px] font-bold tracking-widest text-white placeholder:tracking-normal placeholder:font-normal placeholder:text-white/40 focus:border-[#FCA5A5] focus:outline-none"
            />

            {pinError && (
              <p className="text-[12.5px] font-semibold text-[#F87171]">{pinError}</p>
            )}

            <button
              type="submit"
              className="h-12 w-full rounded-xl bg-[#FCA5A5] text-[14px] font-extrabold text-[#141414] transition-colors hover:bg-[#FECACA] cursor-pointer"
            >
              Mở khóa trang quản trị
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="relative z-20 min-h-[100dvh] w-full bg-[#141414]/88 backdrop-blur-md">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/12 bg-[#141414]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackHome}
              className="flex h-10 items-center gap-1.5 rounded-lg bg-white/10 px-3 text-[13px] font-bold text-white hover:bg-white/18 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Trang Wrapped</span>
            </button>
            <span className="hidden sm:inline font-syne-wrapped text-[15px] font-extrabold text-white">
              ADMIN · {members.length}/{MAX_MEMBERS} THÀNH VIÊN
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                onResetDefaults();
                setStatusMsg('Đã khôi phục dữ liệu mẫu ban đầu.');
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[12.5px] font-bold text-white/80 hover:bg-white/10 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Khôi phục mẫu</span>
            </button>

            <button
              type="button"
              onClick={handleAddMember}
              disabled={members.length >= MAX_MEMBERS}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#D9F99D] px-3.5 text-[13px] font-extrabold text-[#141414] hover:bg-[#ECFCCB] disabled:opacity-40 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Thêm thành viên</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-5 py-6 lg:grid-cols-[320px_1fr]">
        {/* Left: Roster List */}
        <aside className="flex flex-col rounded-2xl border border-white/12 bg-black/45 p-4 lg:max-h-[calc(100dvh-110px)]">
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-white/45" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Lọc theo tên hoặc #hạng..."
              className="h-10 w-full rounded-lg border border-white/12 bg-white/6 pl-9 pr-3 text-[13px] text-white placeholder:text-white/45 focus:border-[#FCA5A5] focus:outline-none"
            />
          </div>

          <div className="flex-1 space-y-1.5 overflow-y-auto pr-1 max-h-[320px] lg:max-h-none">
            {filteredList.map((m) => {
              const active = m.id === selectedId;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => selectMember(m)}
                  className={`flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#FCA5A5]/18 border border-[#FCA5A5]/45'
                      : 'border border-transparent hover:bg-white/6'
                  }`}
                >
                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg">
                    <MemberPortrait member={m} className="h-full w-full" roundedClass="rounded-lg" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13.5px] font-bold text-white">
                      {m.name}
                    </div>
                    <div className="truncate text-[11.5px] text-white/60">
                      #{m.rank}/50 · {m.daysTogether} ngày
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right: Member Editor */}
        {draft ? (
          <section className="rounded-2xl border border-white/12 bg-black/45 p-5 sm:p-6 space-y-6">
            {/* Action Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <h2 className="font-display-wrapped text-[22px] font-extrabold text-white">
                  {draft.name}
                </h2>
                <p className="text-[12.5px] text-white/65">
                  ID: {draft.id} · Hạng #{draft.rank}/50
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[12.5px] font-bold text-white hover:bg-white/10 cursor-pointer"
                >
                  {copiedLink ? <Check className="h-4 w-4 text-[#D9F99D]" /> : <Copy className="h-4 w-4" />}
                  <span>{copiedLink ? 'Đã chép link' : 'Link chia sẻ'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    handleSaveDraft();
                    onPreviewMember(draft);
                  }}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#A5B4FC] px-3.5 text-[12.5px] font-extrabold text-[#141414] hover:bg-[#C7D2FE] cursor-pointer"
                >
                  <Eye className="h-4 w-4" />
                  <span>Xem Wrapped</span>
                </button>

                <button
                  type="button"
                  onClick={handleSaveDraft}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#FCA5A5] px-4 text-[12.5px] font-extrabold text-[#141414] hover:bg-[#FECACA] cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  <span>Lưu</span>
                </button>
              </div>
            </div>

            {statusMsg && (
              <div className="rounded-lg border border-[#D9F99D]/35 bg-[#D9F99D]/10 px-4 py-2.5 text-[13px] font-semibold text-[#D9F99D]">
                {statusMsg}
              </div>
            )}

            {/* Portrait Upload + Auto-Compression */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="h-24 w-24 shrink-0 overflow-hidden rounded-[12px] ring-1 ring-white/20">
                <MemberPortrait member={draft} className="h-full w-full" roundedClass="rounded-[12px]" />
              </div>

              <div className="flex-1 space-y-2">
                <div className="text-[14px] font-bold text-white">
                  Ảnh chân dung (tự động cắt vuông & nén 480×480)
                </div>
                <p className="text-[12px] text-white/60">
                  Hỗ trợ JPG/PNG/WebP. Ảnh được tự động nén gọn để lưu trọn vẹn tối đa 50 thành viên.
                </p>
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleUploadPortrait}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingImg}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white text-[12.5px] font-bold text-[#141414] px-3.5 hover:bg-white/90 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{uploadingImg ? 'Đang nén ảnh...' : 'Tải ảnh lên'}</span>
                  </button>

                  {draft.portraitUrl && (
                    <button
                      type="button"
                      onClick={() => setDraft({ ...draft, portraitUrl: '' })}
                      className="inline-flex h-9 items-center rounded-lg border border-white/15 px-3 text-[12px] font-semibold text-white/75 hover:bg-white/10 cursor-pointer"
                    >
                      Dùng ảnh mặc định
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Core Identity & Metrics */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FieldInput
                label="Họ và tên"
                value={draft.name}
                onChange={(v) => setDraft({ ...draft, name: v })}
              />
              <FieldInput
                label="MSSV / Mã định danh (tránh trùng tên)"
                value={draft.mssv || ''}
                onChange={(v) => setDraft({ ...draft, mssv: v })}
              />
              <FieldInput
                label="Chức danh (Role)"
                value={draft.role}
                onChange={(v) => setDraft({ ...draft, role: v })}
              />
              <FieldInput
                label="Bộ phận (Department)"
                value={draft.department}
                onChange={(v) => setDraft({ ...draft, department: v })}
              />
              <div className="grid grid-cols-3 gap-2">
                <FieldInput
                  label="Hạng (1–50)"
                  type="number"
                  value={String(draft.rank)}
                  onChange={(v) =>
                    setDraft({
                      ...draft,
                      rank: Math.min(50, Math.max(1, Number(v) || 1)),
                    })
                  }
                />
                <FieldInput
                  label="Ngày đồng hành"
                  type="number"
                  value={String(draft.daysTogether)}
                  onChange={(v) =>
                    setDraft({
                      ...draft,
                      daysTogether: Math.max(1, Number(v) || 1),
                    })
                  }
                />
                <FieldInput
                  label="Top %"
                  value={draft.topPercent}
                  onChange={(v) => setDraft({ ...draft, topPercent: v })}
                />
              </div>
              <FieldInput
                label="Tiêu đề mở đầu (Slide 1)"
                value={draft.introHeadline}
                onChange={(v) => setDraft({ ...draft, introHeadline: v })}
              />
              <FieldInput
                label="Điểm tổng kết (Slide 5)"
                value={draft.rankScore}
                onChange={(v) => setDraft({ ...draft, rankScore: v })}
              />
            </div>

            {/* Personality Card */}
            <div className="space-y-3 border-t border-white/10 pt-5">
              <h3 className="text-[14px] font-extrabold text-[#A5B4FC]">
                Thẻ tính cách 3D (Slide 3)
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FieldInput
                  label="Hình mẫu tính cách"
                  value={draft.personality.archetype}
                  onChange={(v) =>
                    setDraft({
                      ...draft,
                      personality: { ...draft.personality, archetype: v },
                    })
                  }
                />
                <FieldInput
                  label="Mã thẻ (VD: UNI-03)"
                  value={draft.personality.code}
                  onChange={(v) =>
                    setDraft({
                      ...draft,
                      personality: { ...draft.personality, code: v },
                    })
                  }
                />
                <FieldInput
                  label="Mô tả ngắn trên thẻ"
                  value={draft.personality.tagline}
                  onChange={(v) =>
                    setDraft({
                      ...draft,
                      personality: { ...draft.personality, tagline: v },
                    })
                  }
                />
                <FieldInput
                  label="Câu nói dấu ấn 2026 (Mặt sau thẻ)"
                  value={draft.personality.quote}
                  onChange={(v) =>
                    setDraft({
                      ...draft,
                      personality: { ...draft.personality, quote: v },
                    })
                  }
                />
              </div>
            </div>

            {/* Top 5 Projects */}
            <div className="space-y-3 border-t border-white/10 pt-5">
              <h3 className="text-[14px] font-extrabold text-[#D9F99D]">
                Top 5 dự án tham gia (Slide 4 & Poster)
              </h3>
              <div className="space-y-2.5">
                {draft.projects.slice(0, 5).map((proj, idx) => (
                  <div
                    key={proj.id || idx}
                    className="grid grid-cols-1 gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-3 sm:grid-cols-[28px_1.4fr_1fr_1fr]"
                  >
                    <div className="flex items-center font-extrabold tabular-nums text-[#D9F99D]">
                      #{idx + 1}
                    </div>
                    <input
                      type="text"
                      value={proj.name}
                      onChange={(e) => {
                        const updatedProjects = [...draft.projects];
                        updatedProjects[idx] = { ...proj, name: e.target.value };
                        setDraft({ ...draft, projects: updatedProjects });
                      }}
                      placeholder="Tên dự án"
                      className="h-9 rounded-lg border border-white/12 bg-black/40 px-3 text-[13px] font-semibold text-white focus:border-[#D9F99D] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={proj.role}
                      onChange={(e) => {
                        const updatedProjects = [...draft.projects];
                        updatedProjects[idx] = { ...proj, role: e.target.value };
                        setDraft({ ...draft, projects: updatedProjects });
                      }}
                      placeholder="Vai trò"
                      className="h-9 rounded-lg border border-white/12 bg-black/40 px-3 text-[13px] text-white/85 focus:border-[#D9F99D] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={proj.impact}
                      onChange={(e) => {
                        const updatedProjects = [...draft.projects];
                        updatedProjects[idx] = { ...proj, impact: e.target.value };
                        setDraft({ ...draft, projects: updatedProjects });
                      }}
                      placeholder="Kết quả"
                      className="h-9 rounded-lg border border-white/12 bg-black/40 px-3 text-[13px] text-white/85 focus:border-[#D9F99D] focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Danger Zone */}
            <div className="flex items-center justify-end border-t border-white/10 pt-4">
              <button
                type="button"
                onClick={handleDeleteMember}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#F87171]/35 px-3.5 text-[12.5px] font-bold text-[#F87171] hover:bg-[#F87171]/15 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                <span>Xóa thành viên này</span>
              </button>
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
};

const FieldInput: React.FC<{
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: 'text' | 'number';
}> = ({ label, value, onChange, type = 'text' }) => (
  <label className="block">
    <span className="mb-1 block text-[11.5px] font-bold text-white/70">{label}</span>
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-10 w-full rounded-lg border border-white/12 bg-white/6 px-3 text-[13.5px] font-semibold text-white focus:border-[#FCA5A5] focus:outline-none"
    />
  </label>
);
