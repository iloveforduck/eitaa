import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Crown,
  Eye,
  EyeOff,
  Headphones,
  KeyRound,
  LogOut,
  MapPin,
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  Play,
  Plus,
  Radar,
  RefreshCw,
  Send,
  ShieldAlert,
  Shuffle,
  Users,
  Vote,
  X,
} from 'lucide-react';
import { GENERATED_ASSETS } from '../../data/assets';
import { SPY_PACKS } from '../../data/spyLocations';
import { useSocket } from '../../hooks/useSocket';
import { playChatPing, playPoint, playTap, playWin } from '../../utils/soundFx';
import { triggerHaptic } from '../../utils/eitaa';
import { PlatformAvatar } from '../os/PlatformAvatar';
import { PLATFORM_META, type MessengerPlatform, type PublicPlayerProfile } from '../../types/profile';

interface PublicRoom {
  code: string;
  title: string;
  playerCount: number;
  phase: 'lobby' | 'playing' | 'voting' | 'ended';
  pack: string;
  spyCount: number;
  voiceCount: number;
}

interface SpyPlayerView {
  id: string;
  name: string;
  handle?: string;
  platform?: MessengerPlatform;
  avatarColor: string;
  avatarUrl?: string;
  isHost: boolean;
  voiceJoined: boolean;
  isMuted: boolean;
  isSpeaking: boolean;
  hasVoted: boolean;
  isSpy?: boolean;
  role?: string;
}

interface SpyMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderColor: string;
  text: string;
  timestamp: number;
  kind: 'chat' | 'system';
}

interface SpyRoomState {
  code: string;
  title: string;
  hostId: string;
  phase: 'lobby' | 'playing' | 'voting' | 'ended';
  spyCount: number;
  durationSec: number;
  pack: 'all' | 'public' | 'travel' | 'iran' | 'work';
  roundNumber: number;
  startedAt: number | null;
  endsAt: number | null;
  players: SpyPlayerView[];
  messages: SpyMessage[];
  voteCounts: Record<string, number>;
  result: {
    winner: 'spy' | 'citizens';
    reason: string;
    spyNames: string[];
    spyIds: string[];
    locationName: string;
    guessedLocationName?: string;
    accusedName?: string;
  } | null;
  self: {
    id: string;
    name: string;
    isHost: boolean;
    isSpy: boolean;
    role: string | null;
    locationId: string | null;
    locationName: string | null;
    voteTarget: string | null;
    voiceJoined: boolean;
    isMuted: boolean;
  } | null;
  packLocations: Array<{ id: string; name: string; pack: string }>;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

interface SpyOnlineAppProps {
  playerName: string;
  onChangePlayerName: (name: string) => void;
  playerProfile?: PublicPlayerProfile;
  initialRoomCode?: string;
  onVoiceStatusChange?: (active: boolean, roomCode?: string) => void;
}

export function SpyOnlineApp({
  playerName,
  onChangePlayerName,
  playerProfile,
  initialRoomCode,
  onVoiceStatusChange,
}: SpyOnlineAppProps) {
  const [rooms, setRooms] = useState<PublicRoom[]>([]);
  const [room, setRoom] = useState<SpyRoomState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [joinCode, setJoinCode] = useState(initialRoomCode || '');
  const [newRoomTitle, setNewRoomTitle] = useState('');
  const [newPack, setNewPack] = useState<'all' | 'public' | 'travel' | 'iran' | 'work'>('iran');
  const [newDuration, setNewDuration] = useState(300);
  const [newSpyCount, setNewSpyCount] = useState(1);
  const [menuTab, setMenuTab] = useState<'random' | 'code'>(initialRoomCode ? 'code' : 'random');
  const [searching, setSearching] = useState(false);
  const [searchSec, setSearchSec] = useState(0);
  const [searchStage, setSearchStage] = useState(0);
  const [matchFound, setMatchFound] = useState(false);
  const pendingRoomRef = useRef<SpyRoomState | null>(null);
  const matchTimerRef = useRef<number | null>(null);
  const searchingRef = useRef(false);
  searchingRef.current = searching;

  const [chatText, setChatText] = useState('');
  const [roleRevealed, setRoleRevealed] = useState(false);
  const [crossedIds, setCrossedIds] = useState<string[]>([]);
  const [showGuessModal, setShowGuessModal] = useState(false);
  const [activeTab, setActiveTab] = useState<'game' | 'chat' | 'places'>('game');
  const [copied, setCopied] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);

  // Real WebRTC Voice Chat state
  const [voiceActive, setVoiceActive] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const audioElsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const vadTimerRef = useRef<number | null>(null);
  const vadCtxRef = useRef<AudioContext | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const prevMsgLenRef = useRef(0);
  const roomRef = useRef<SpyRoomState | null>(null);
  roomRef.current = room;

  const sendRef = useRef<(payload: Record<string, unknown>) => void>(() => {});
  const onVoiceStatusChangeRef = useRef(onVoiceStatusChange);
  onVoiceStatusChangeRef.current = onVoiceStatusChange;
  const voiceActiveRef = useRef(false);
  voiceActiveRef.current = voiceActive;

  const cleanupPeer = useCallback((peerId: string) => {
    const pc = peersRef.current.get(peerId);
    if (pc) {
      try { pc.close(); } catch {}
      peersRef.current.delete(peerId);
    }
    const audio = audioElsRef.current.get(peerId);
    if (audio) {
      audio.srcObject = null;
      audio.remove();
      audioElsRef.current.delete(peerId);
    }
  }, []);

  const stopVoice = useCallback((notifyServer = true) => {
    const wasActive = voiceActiveRef.current || Boolean(localStreamRef.current) || peersRef.current.size > 0;
    if (vadTimerRef.current !== null) {
      window.clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    if (vadCtxRef.current) {
      vadCtxRef.current.close().catch(() => {});
      vadCtxRef.current = null;
    }
    for (const peerId of Array.from(peersRef.current.keys())) {
      cleanupPeer(peerId);
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (wasActive) {
      voiceActiveRef.current = false;
      setVoiceActive(false);
      setMicMuted(false);
      onVoiceStatusChangeRef.current?.(false);
      if (notifyServer) {
        sendRef.current({ type: 'spy:voice_leave' });
      }
    }
  }, [cleanupPeer]);
  const stopVoiceRef = useRef(stopVoice);
  stopVoiceRef.current = stopVoice;

  const createPeerConnection = useCallback(
    (peerId: string, initiator: boolean) => {
      let pc = peersRef.current.get(peerId);
      if (pc) return pc;
      pc = new RTCPeerConnection(RTC_CONFIG);
      peersRef.current.set(peerId, pc);

      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          pc.addTrack(track, localStreamRef.current);
        }
      }

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          sendRef.current({
            type: 'webrtc:ice',
            targetId: peerId,
            data: e.candidate,
          });
        }
      };

      pc.ontrack = (e) => {
        const stream = e.streams[0];
        if (!stream) return;
        let audio = audioElsRef.current.get(peerId);
        if (!audio) {
          audio = document.createElement('audio');
          audio.autoplay = true;
          document.body.appendChild(audio);
          audioElsRef.current.set(peerId, audio);
        }
        audio.srcObject = stream;
        audio.muted = deafened;
      };

      pc.onconnectionstatechange = () => {
        if (pc?.connectionState === 'failed' || pc?.connectionState === 'closed') {
          cleanupPeer(peerId);
        }
      };

      if (initiator) {
        pc.createOffer()
          .then((offer) => pc!.setLocalDescription(offer).then(() => offer))
          .then((offer) => {
            sendRef.current({ type: 'webrtc:offer', targetId: peerId, data: offer });
          })
          .catch(() => {});
      }

      return pc;
    },
    [cleanupPeer, deafened]
  );

  const { status, send } = useSocket(async (msg) => {
    switch (msg.type) {
      case 'welcome':
        if (Array.isArray(msg.rooms)) setRooms(msg.rooms);
        if (playerName || playerProfile) {
          sendRef.current({ type: 'profile:update', name: playerName, profile: playerProfile });
        }
        break;
      case 'spy:rooms':
        if (Array.isArray(msg.rooms)) setRooms(msg.rooms);
        break;
      case 'spy:matched': {
        setMatchFound(true);
        playPoint();
        triggerHaptic('success');
        if (matchTimerRef.current !== null) window.clearTimeout(matchTimerRef.current);
        matchTimerRef.current = window.setTimeout(() => {
          searchingRef.current = false;
          setSearching(false);
          setMatchFound(false);
          if (pendingRoomRef.current) {
            setRoom(pendingRoomRef.current);
            pendingRoomRef.current = null;
          }
          matchTimerRef.current = null;
        }, 1250);
        break;
      }
      case 'spy:state': {
        const nextRoom = msg.room as SpyRoomState;
        setError(null);
        const prevPhase = roomRef.current?.phase;
        if (searchingRef.current) {
          pendingRoomRef.current = nextRoom;
          break;
        }
        setRoom(nextRoom);
        if (prevPhase !== nextRoom.phase) {
          if (nextRoom.phase === 'playing') {
            setRoleRevealed(false);
            setCrossedIds([]);
            playPoint();
          } else if (nextRoom.phase === 'ended') {
            playWin();
            setShowGuessModal(false);
          }
        }
        if (nextRoom.messages.length > prevMsgLenRef.current) {
          const last = nextRoom.messages[nextRoom.messages.length - 1];
          if (last && last.kind === 'chat' && last.senderId !== nextRoom.self?.id) {
            playChatPing();
          }
        }
        prevMsgLenRef.current = nextRoom.messages.length;
        break;
      }
      case 'spy:left':
        stopVoice(false);
        setRoom(null);
        setSearching(false);
        setMatchFound(false);
        pendingRoomRef.current = null;
        setCrossedIds([]);
        setRoleRevealed(false);
        break;
      case 'spy:error':
        setError(String(msg.message || 'خطا در اتصال به اتاق.'));
        break;
      case 'voice:peers': {
        const peers = (msg.peers || []) as string[];
        for (const peerId of peers) {
          createPeerConnection(peerId, true);
        }
        break;
      }
      case 'voice:peer_joined':
        // The newcomer creates offers to existing peers; we wait for offer
        break;
      case 'voice:peer_left':
        cleanupPeer(String(msg.peerId));
        break;
      case 'webrtc:offer': {
        const fromId = String(msg.fromId);
        const pc = createPeerConnection(fromId, false);
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.data));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendRef.current({ type: 'webrtc:answer', targetId: fromId, data: answer });
        } catch {}
        break;
      }
      case 'webrtc:answer': {
        const pc = peersRef.current.get(String(msg.fromId));
        if (pc && pc.signalingState !== 'stable') {
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.data));
          } catch {}
        }
        break;
      }
      case 'webrtc:ice': {
        const pc = peersRef.current.get(String(msg.fromId));
        if (pc && msg.data) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(msg.data));
          } catch {}
        }
        break;
      }
    }
  });
  sendRef.current = send;

  // Cleanup voice and matchmaking timers only on unmount
  useEffect(() => {
    return () => {
      if (matchTimerRef.current !== null) window.clearTimeout(matchTimerRef.current);
      stopVoiceRef.current(true);
    };
  }, []);

  // Live matchmaking elapsed timer & rotating radar status copy
  useEffect(() => {
    if (!searching) {
      setSearchSec(0);
      setSearchStage(0);
      return;
    }
    const secId = window.setInterval(() => setSearchSec((s) => s + 1), 1000);
    const stageId = window.setInterval(() => setSearchStage((st) => (st + 1) % 3), 1600);
    return () => {
      window.clearInterval(secId);
      window.clearInterval(stageId);
    };
  }, [searching]);

  // Sync deafened state to remote audio tags
  useEffect(() => {
    for (const audio of audioElsRef.current.values()) {
      audio.muted = deafened;
    }
  }, [deafened]);

  // Join initial room from Eitaa start_param if provided
  useEffect(() => {
    if (initialRoomCode) {
      send({ type: 'spy:join', code: initialRoomCode, name: playerName, profile: playerProfile });
    } else {
      send({ type: 'spy:list_rooms' });
    }
  }, [initialRoomCode, playerName, playerProfile, send]);

  // Round countdown timer
  useEffect(() => {
    if (!room?.endsAt || (room.phase !== 'playing' && room.phase !== 'voting')) {
      setTimeLeft(0);
      return;
    }
    const update = () => {
      setTimeLeft(Math.max(0, Math.ceil((room.endsAt! - Date.now()) / 1000)));
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [room?.endsAt, room?.phase]);

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [room?.messages.length]);

  const startVoice = async () => {
    setVoiceError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceError('مرورگر یا محیط فعلی از میکروفون زنده پشتیبانی نمی‌کند.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      localStreamRef.current = stream;
      voiceActiveRef.current = true;
      setVoiceActive(true);
      setMicMuted(false);
      onVoiceStatusChangeRef.current?.(true, room?.code);
      send({ type: 'spy:voice_join', isMuted: false });

      // Live speaking detection via Web Audio AnalyserNode
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        const ctx = new Ctx();
        vadCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const buf = new Uint8Array(analyser.frequencyBinCount);
        let lastSpeaking = false;
        vadTimerRef.current = window.setInterval(() => {
          const track = stream.getAudioTracks()[0];
          if (!track || !track.enabled) {
            if (lastSpeaking) {
              lastSpeaking = false;
              sendRef.current({ type: 'spy:voice_speaking', speaking: false });
            }
            return;
          }
          analyser.getByteFrequencyData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i++) sum += buf[i];
          const avg = sum / buf.length;
          const speaking = avg > 22;
          if (speaking !== lastSpeaking) {
            lastSpeaking = speaking;
            sendRef.current({ type: 'spy:voice_speaking', speaking });
          }
        }, 200);
      }
      triggerHaptic('success');
    } catch {
      setVoiceError('دسترسی به میکروفون رد شد. لطفاً مجوز میکروفون را در تنظیمات مرورگر یا ایتا فعال کنید.');
    }
  };

  const toggleMic = () => {
    const next = !micMuted;
    setMicMuted(next);
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => (t.enabled = !next));
    }
    send({ type: 'spy:voice_mute', isMuted: next });
    triggerHaptic('select');
  };

  const createRoom = () => {
    playTap();
    triggerHaptic('medium');
    send({
      type: 'spy:create',
      name: playerName.trim() || 'بازیکن',
      profile: playerProfile ? { ...playerProfile, name: playerName.trim() || playerProfile.name } : undefined,
      title: newRoomTitle.trim() || undefined,
      pack: newPack,
      durationSec: newDuration,
      spyCount: newSpyCount,
    });
  };

  const startRandomMatch = () => {
    if (status !== 'open' || searchingRef.current) return;
    setError(null);
    playTap();
    triggerHaptic('light');
    searchingRef.current = true;
    setSearching(true);
    setMatchFound(false);
    setSearchSec(0);
    setSearchStage(0);
    pendingRoomRef.current = null;
    if (matchTimerRef.current !== null) window.clearTimeout(matchTimerRef.current);
    // Keep radar active briefly so the matchmaking search feels intentional & smooth
    matchTimerRef.current = window.setTimeout(() => {
      send({
        type: 'spy:random_match',
        name: playerName.trim() || 'بازیکن',
        profile: playerProfile ? { ...playerProfile, name: playerName.trim() || playerProfile.name } : undefined,
        pack: newPack,
        durationSec: newDuration,
        spyCount: newSpyCount,
      });
    }, 950);
  };

  const cancelRandomMatch = () => {
    if (matchTimerRef.current !== null) {
      window.clearTimeout(matchTimerRef.current);
      matchTimerRef.current = null;
    }
    const hadPending = Boolean(pendingRoomRef.current);
    pendingRoomRef.current = null;
    searchingRef.current = false;
    setSearching(false);
    setMatchFound(false);
    if (hadPending) {
      send({ type: 'spy:leave' });
    }
  };

  const joinByCode = (code: string) => {
    if (!code.trim()) {
      setError('لطفاً کد اتاق را وارد کنید.');
      return;
    }
    playTap();
    send({
      type: 'spy:join',
      code: code.trim().toUpperCase(),
      name: playerName.trim() || 'بازیکن',
      profile: playerProfile ? { ...playerProfile, name: playerName.trim() || playerProfile.name } : undefined,
    });
  };

  const sendChat = (e?: React.FormEvent) => {
    e?.preventDefault();
    const txt = chatText.trim();
    if (!txt) return;
    send({
      type: 'spy:chat',
      id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      text: txt,
    });
    setChatText('');
  };

  const copyInviteLink = () => {
    if (!room) return;
    const url = `${window.location.origin}?tgWebAppStartParam=spy_${room.code}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    triggerHaptic('success');
    setTimeout(() => setCopied(false), 1800);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const reasonText = useMemo(() => {
    if (!room?.result) return '';
    switch (room.result.reason) {
      case 'spy_caught':
        return `بازیکنان به‌درستی ${room.result.accusedName || 'جاسوس'} را شناسایی کردند!`;
      case 'wrong_accusal':
        return `${room.result.accusedName || 'شهروند'} بی‌گناه بود و جاسوس فرار کرد!`;
      case 'no_consensus':
        return 'رای‌گیری به نتیجه مشخصی نرسید و جاسوس پیروز شد.';
      case 'spy_guessed':
        return `جاسوس مکان واقعی (${room.result.locationName}) را درست حدس زد!`;
      case 'spy_failed_guess':
        return `جاسوس مکان را اشتباه حدس زد (${room.result.guessedLocationName}).`;
      case 'time_up':
        return 'زمان تمام شد و جاسوس ناشناس باقی ماند!';
      default:
        return '';
    }
  }, [room?.result]);

  // ---------------------------------------------------------------------------
  // VIEW 1: Redesigned Tactical Hub (Random Matchmaking Primary + Code Section)
  // ---------------------------------------------------------------------------
  const SEARCH_MESSAGES = [
    'در حال اسکن اتاق‌های فعال...',
    'در حال جستجوی حریف و بررسی پینگ...',
    'در حال آماده‌سازی کانال امن عملیات...',
  ];

  if (!room) {
    return (
      <div className="min-h-full bg-[radial-gradient(ellipse_at_top,_rgba(245,158,11,0.12),_transparent_52%),#05070e] text-white p-4 sm:p-6">
        {/* Radar Matchmaking Overlay (outside transformed container so fixed centers cleanly) */}
        {searching && (
          <div className="fixed inset-0 z-50 bg-slate-950/92 flex items-center justify-center p-4 animate-os-backdrop-in">
              <div className="w-full max-w-sm rounded-[32px] bg-[#0c111c]/95 border border-amber-400/25 p-7 sm:p-8 flex flex-col items-center text-center gap-5 shadow-[0_28px_90px_rgba(0,0,0,0.65)] animate-calm-fade">
                {/* Animated Concentric Radar */}
                <div className="relative w-36 h-36 flex items-center justify-center">
                  <span
                    className={`absolute inset-0 rounded-full border ${
                      matchFound ? 'border-emerald-400/60' : 'border-amber-400/35 animate-speaking-ring'
                    }`}
                  />
                  <span
                    className={`absolute inset-4 rounded-full border ${
                      matchFound ? 'border-emerald-400/45' : 'border-amber-400/25'
                    }`}
                  />
                  <span
                    className={`absolute inset-8 rounded-full border ${
                      matchFound ? 'border-emerald-400/40' : 'border-amber-400/20'
                    }`}
                  />
                  {!matchFound && (
                    <svg
                      viewBox="0 0 120 120"
                      className="absolute inset-0 w-full h-full animate-spin"
                      style={{ animationDuration: '2.8s' }}
                    >
                      <defs>
                        <linearGradient id="radarSweep" x1="0%" y1="0%" x2="100%" y2="0%">
                          <stop offset="0%" stopColor="rgba(251,191,36,0)" />
                          <stop offset="100%" stopColor="rgba(251,191,36,0.45)" />
                        </linearGradient>
                      </defs>
                      <path d="M60,60 L60,4 A56,56 0 0,1 106,29 Z" fill="url(#radarSweep)" />
                    </svg>
                  )}
                  <div
                    className={`relative z-10 w-14 h-14 rounded-2xl flex items-center justify-center shadow-lg transition-all duration-300 ${
                      matchFound
                        ? 'bg-emerald-500 text-slate-950 scale-110'
                        : 'bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950'
                    }`}
                  >
                    {matchFound ? <Check className="w-7 h-7 stroke-[2.8]" /> : <Radar className="w-7 h-7" />}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h3 className={`text-lg font-black ${matchFound ? 'text-emerald-300' : 'text-white'}`}>
                    {matchFound ? 'اتاق عملیات پیدا شد!' : 'در حال پیدا کردن حریف'}
                  </h3>
                  <p className="text-xs text-white/60 leading-relaxed min-h-[1.25rem]">
                    {matchFound ? 'در حال ورود به لابی امن...' : SEARCH_MESSAGES[searchStage]}
                  </p>
                </div>

                {playerProfile && (
                  <div className="w-full rounded-2xl bg-white/[0.05] border border-white/10 px-3.5 py-2.5 flex items-center gap-3 text-right">
                    <PlatformAvatar
                      name={playerName.trim() || playerProfile.name}
                      avatarUrl={playerProfile.avatarUrl}
                      avatarColor={playerProfile.avatarColor}
                      platform={playerProfile.platform}
                      size="sm"
                      dotBorderClass="ring-[#0c111c]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate">{playerName.trim() || playerProfile.name}</div>
                      <div className="text-[10px] text-white/50 truncate" dir="ltr">
                        {playerProfile.handle ? `@${playerProfile.handle.replace(/^@+/, '')} · ` : ''}
                        {PLATFORM_META[playerProfile.platform].name}
                      </div>
                    </div>
                  </div>
                )}

                {!matchFound && (
                  <>
                    <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/[0.06] border border-white/10 text-xs font-mono-num text-amber-300">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{formatTimer(searchSec)}</span>
                    </div>
                    <button
                      onClick={cancelRandomMatch}
                      className="w-full py-2.5 rounded-2xl bg-white/[0.08] hover:bg-rose-500/20 hover:text-rose-200 border border-white/10 text-xs font-bold transition-all active:scale-[0.98]"
                    >
                      لغو جستجو
                    </button>
                  </>
                )}
              </div>
          </div>
        )}

        <div className="max-w-5xl mx-auto space-y-5 animate-calm-fade">
          {/* Compact Key-Art Header + Mode Switcher */}
          <div className="relative rounded-[28px] overflow-hidden border border-amber-400/20 min-h-[170px] sm:min-h-[195px] flex items-end">
            <img
              src={GENERATED_ASSETS.spyKeyArt}
              alt="جاسوس آنلاین"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-l from-slate-950/95 via-slate-950/70 to-slate-950/25" />
            <div className="relative w-full p-5 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="max-w-lg space-y-1.5">
                <div className="inline-flex items-center gap-2 text-[11px] text-amber-300 font-semibold bg-slate-950/65 backdrop-blur-md border border-amber-300/30 px-3 py-1 rounded-full">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>{status === 'open' ? 'سرور آنلاین · ویس و چت زنده' : 'در حال اتصال...'}</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight drop-shadow-sm">جاسوس آنلاین</h2>
                <p className="text-xs text-white/75 leading-relaxed">
                  همه مکان را می‌دانند جز جاسوس — با بازی تصادفی سریع وارد میدان شوید یا با کد دوستانتان بازی کنید.
                </p>
              </div>
              <div className="inline-flex p-1 rounded-full bg-slate-950/80 backdrop-blur-md border border-white/15 shrink-0 self-start sm:self-end">
                <button
                  onClick={() => setMenuTab('random')}
                  className={`px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                    menuTab === 'random'
                      ? 'bg-gradient-to-l from-amber-400 to-orange-400 text-slate-950 shadow-sm'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>بازی تصادفی</span>
                </button>
                <button
                  onClick={() => setMenuTab('code')}
                  className={`px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                    menuTab === 'code'
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>کد و اتاق خصوصی</span>
                </button>
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 px-4 py-3 text-xs sm:text-sm text-rose-200 flex items-center justify-between animate-calm-fade">
              <span>{error}</span>
              <button onClick={() => setError(null)} aria-label="بستن خطا">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* TAB 1: RANDOM MATCHMAKING (Primary) */}
          {menuTab === 'random' ? (
            <div className="space-y-4 animate-calm-fade">
              <section className="rounded-[30px] bg-[#0c111c]/90 border border-amber-400/20 p-6 sm:p-8 shadow-[0_24px_70px_rgba(0,0,0,0.45)] space-y-6">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                  <div className="space-y-2 max-w-md">
                    <div className="text-[10px] font-mono-num tracking-widest text-amber-300/80 uppercase">
                      QUICK MATCH · RADAR
                    </div>
                    <h3 className="text-xl sm:text-2xl font-black tracking-tight">
                      شروع سریع با بازیکنان آنلاین
                    </h3>
                    <p className="text-xs sm:text-sm text-white/60 leading-relaxed">
                      به‌صورت خودکار بهترین اتاق عمومی در حال انتظار را پیدا می‌کنیم یا یک اتاق آماده برای شما باز می‌شود.
                    </p>
                  </div>

                  <div className="flex flex-col gap-3 w-full lg:w-[340px] shrink-0">
                    <div className="flex items-center gap-3">
                      {playerProfile && (
                        <PlatformAvatar
                          name={playerName.trim() || playerProfile.name}
                          avatarUrl={playerProfile.avatarUrl}
                          avatarColor={playerProfile.avatarColor}
                          platform={playerProfile.platform}
                          size="md"
                          dotBorderClass="ring-[#0c111c]"
                        />
                      )}
                      <div className="flex-1 min-w-0">
                        <label className="text-[11px] text-white/55 block mb-1">نام نمایشی شما</label>
                        <input
                          value={playerName}
                          onChange={(e) => {
                            onChangePlayerName(e.target.value);
                            send({
                              type: 'profile:update',
                              name: e.target.value,
                              profile: playerProfile ? { ...playerProfile, name: e.target.value } : undefined,
                            });
                          }}
                          maxLength={24}
                          placeholder="مثلاً علی"
                          className="w-full px-4 py-2.5 rounded-2xl bg-white/[0.05] border border-white/12 text-sm font-medium focus:outline-none focus:border-amber-400/55 transition-colors"
                        />
                      </div>
                    </div>
                    <button
                      onClick={startRandomMatch}
                      disabled={status !== 'open'}
                      className="w-full py-3.5 rounded-2xl bg-gradient-to-l from-amber-300 via-amber-400 to-orange-400 hover:brightness-105 disabled:opacity-50 text-slate-950 font-black text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.985] shadow-[0_14px_34px_rgba(245,158,11,0.32)]"
                    >
                      <Radar className="w-5 h-5" />
                      <span>پیدا کردن حریف (بازی تصادفی)</span>
                    </button>
                  </div>
                </div>

                {/* Quick Pack Selector Pills */}
                <div className="pt-4 border-t border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-white/65 font-semibold">بسته مکان‌های موردعلاقه</span>
                    <span className="text-[11px] font-num text-amber-200/80">
                      {rooms.length} اتاق عمومی در حال اجرا
                    </span>
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                    {SPY_PACKS.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => {
                          playTap();
                          setNewPack(p.id);
                        }}
                        className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap shrink-0 border transition-all ${
                          newPack === p.id
                            ? 'bg-amber-400/20 text-amber-200 border-amber-300/45'
                            : 'bg-white/[0.04] text-white/65 border-white/10 hover:bg-white/[0.09]'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* Quick Switch Strip to Code Mode & Open Rooms */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <button
                  onClick={() => setMenuTab('code')}
                  className="rounded-[24px] bg-white/[0.04] hover:bg-white/[0.07] border border-white/10 p-4 sm:p-5 text-right flex items-center justify-between gap-3 transition-all group"
                >
                  <div className="space-y-1">
                    <div className="text-sm font-bold flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-amber-300" />
                      <span>ورود با کد یا ساخت اتاق دوستانه</span>
                    </div>
                    <p className="text-[11px] text-white/55">
                      اگر کد دعوت دارید یا می‌خواهید با دوستانتان خصوصی بازی کنید.
                    </p>
                  </div>
                  <span className="text-xs font-bold text-amber-300 shrink-0 group-hover:-translate-x-0.5 transition-transform">
                    باز کردن ←
                  </span>
                </button>

                <div className="rounded-[24px] bg-white/[0.04] border border-white/10 p-4 sm:p-5 flex items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-sm font-bold flex items-center gap-2">
                      <Users className="w-4 h-4 text-sky-300" />
                      <span>لابی‌های فعال اکنون</span>
                    </div>
                    <p className="text-[11px] text-white/55 font-num">
                      {rooms.length === 0
                        ? 'فعلاً اتاقی باز نیست — با بازی تصادفی اولین نفر باشید!'
                        : `${rooms.length} اتاق فعال با ${rooms.reduce((s, r) => s + r.playerCount, 0)} بازیکن آنلاین`}
                    </p>
                  </div>
                  <button
                    onClick={() => send({ type: 'spy:list_rooms' })}
                    aria-label="بروزرسانی اتاق‌ها"
                    className="p-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] transition-colors shrink-0"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* TAB 2: DEDICATED CODE & PRIVATE ROOM SECTION */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start animate-calm-fade">
              {/* Create Private Room */}
              <section className="lg:col-span-5 rounded-[28px] bg-[#0c111c]/95 border border-amber-400/20 p-5 sm:p-6 space-y-4 shadow-[0_18px_50px_rgba(0,0,0,0.42)]">
                <div className="flex items-center justify-between">
                  <h3 className="text-base sm:text-lg font-bold flex items-center gap-2">
                    <Plus className="w-5 h-5 text-amber-400" />
                    <span>ساخت اتاق اختصاصی</span>
                  </h3>
                  <span className="text-[10px] font-mono-num text-amber-300/70">PRIVATE</span>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="text-xs text-white/50 block mb-1">نام مستعار مامور</label>
                    <input
                      value={playerName}
                      onChange={(e) => {
                        onChangePlayerName(e.target.value);
                        send({ type: 'profile:update', name: e.target.value });
                      }}
                      maxLength={24}
                      placeholder="مثلاً علی رضایی"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-sm focus:outline-none focus:border-amber-400/50 transition-colors"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-white/50 block mb-1">عنوان اتاق (اختیاری)</label>
                    <input
                      value={newRoomTitle}
                      onChange={(e) => setNewRoomTitle(e.target.value)}
                      maxLength={30}
                      placeholder="مثلاً دورهمی دوستان"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-sm focus:outline-none focus:border-amber-400/50 transition-colors"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-white/50 block mb-1">بسته مکان‌ها</label>
                    <select
                      value={newPack}
                      onChange={(e) => setNewPack(e.target.value as typeof newPack)}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#141a26] border border-white/10 text-sm focus:outline-none focus:border-amber-400/50"
                    >
                      {SPY_PACKS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-white/50 block mb-1">تعداد جاسوس</label>
                      <select
                        value={newSpyCount}
                        onChange={(e) => setNewSpyCount(Number(e.target.value))}
                        className="w-full px-3 py-2.5 rounded-xl bg-[#141a26] border border-white/10 text-sm"
                      >
                        <option value={1}>۱ جاسوس</option>
                        <option value={2}>۲ جاسوس</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-white/50 block mb-1">مهلت دور</label>
                      <select
                        value={newDuration}
                        onChange={(e) => setNewDuration(Number(e.target.value))}
                        className="w-full px-3 py-2.5 rounded-xl bg-[#141a26] border border-white/10 text-sm"
                      >
                        <option value={180}>۳ دقیقه</option>
                        <option value={300}>۵ دقیقه</option>
                        <option value={480}>۸ دقیقه</option>
                      </select>
                    </div>
                  </div>
                  <button
                    onClick={createRoom}
                    disabled={status !== 'open'}
                    className="w-full py-3 rounded-2xl bg-gradient-to-l from-amber-400 to-orange-400 hover:brightness-105 disabled:opacity-50 text-slate-950 font-extrabold text-sm transition-all active:scale-[0.985]"
                  >
                    ساخت اتاق و دریافت کد
                  </button>
                </div>
              </section>

              {/* Join by Invite Code + Room List */}
              <section className="lg:col-span-7 space-y-4">
                <div className="rounded-[26px] bg-white/[0.045] border border-white/10 p-5 space-y-3">
                  <h3 className="text-base font-bold flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-amber-300" />
                    <span>ورود با کد اتاق</span>
                  </h3>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <input
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      maxLength={6}
                      dir="ltr"
                      placeholder="ABCD"
                      className="flex-1 px-4 py-2.5 rounded-xl bg-slate-950/70 border border-white/12 text-base font-mono-num text-center uppercase tracking-[0.3em] focus:outline-none focus:border-amber-400/50"
                    />
                    <button
                      onClick={() => joinByCode(joinCode)}
                      className="px-6 py-2.5 rounded-xl bg-white text-slate-950 font-bold text-sm shrink-0 hover:bg-slate-200 transition-colors"
                    >
                      ورود به اتاق
                    </button>
                  </div>
                </div>

                <div className="rounded-[26px] bg-white/[0.045] border border-white/10 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold flex items-center gap-2">
                      <Users className="w-4 h-4 text-sky-400" />
                      <span>اتاق‌های فعال ({rooms.length})</span>
                    </h3>
                    <button
                      onClick={() => send({ type: 'spy:list_rooms' })}
                      aria-label="بروزرسانی اتاق‌ها"
                      className="p-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12]"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  </div>
                  {rooms.length === 0 ? (
                    <div className="py-8 text-center text-xs text-white/50">
                      هنوز اتاقی ساخته نشده. یک اتاق بسازید یا از تب بازی تصادفی استفاده کنید.
                    </div>
                  ) : (
                    <div className="divide-y divide-white/10">
                      {rooms.map((r) => (
                        <div key={r.code} className="py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="font-semibold text-sm flex items-center gap-2">
                              <span className="truncate">{r.title}</span>
                              <span className="font-mono-num text-xs text-amber-300">{r.code}</span>
                            </div>
                            <div className="text-xs text-white/50 mt-0.5 font-num">
                              {r.playerCount} بازیکن · {r.voiceCount} در ویس ·{' '}
                              {r.phase === 'lobby' ? 'در لابی' : r.phase === 'ended' ? 'پایان دور' : 'در حال بازی'}
                            </div>
                          </div>
                          <button
                            onClick={() => joinByCode(r.code)}
                            className="px-4 py-2 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 border border-amber-300/30 text-xs font-bold shrink-0"
                          >
                            پیوستن
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // VIEW 2: Active Room (Lobby / Playing / Voting / Results) + Live Chat + Voice
  // ---------------------------------------------------------------------------
  const self = room.self;
  const isHost = Boolean(self?.isHost);
  const canGuess = Boolean(self?.isSpy && (room.phase === 'playing' || room.phase === 'voting'));

  return (
    <div className="h-full bg-slate-950 text-white flex flex-col overflow-hidden">
      {/* Top Room Header */}
      <div className="px-4 py-3 border-b border-white/10 bg-slate-900/90 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="px-3 py-1 rounded-lg bg-amber-400/15 border border-amber-400/30 font-mono-num font-bold text-amber-300 text-sm">
            {room.code}
          </div>
          <div className="min-w-0">
            <h2 className="font-bold text-sm sm:text-base truncate">{room.title}</h2>
            <div className="text-[11px] text-slate-400 flex items-center gap-2 font-num">
              <span>{room.players.length} بازیکن</span>
              <span aria-hidden="true">·</span>
              <span>
                {room.phase === 'lobby'
                  ? 'در انتظار شروع'
                  : room.phase === 'playing'
                    ? `دور ${room.roundNumber}`
                    : room.phase === 'voting'
                      ? 'رای‌گیری فعال'
                      : 'نتیجه دور'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {timeLeft > 0 && (room.phase === 'playing' || room.phase === 'voting') && (
            <div
              className={`px-3 py-1.5 rounded-xl font-mono-num font-bold text-sm flex items-center gap-1.5 ${
                timeLeft <= 30 ? 'bg-rose-500/20 text-rose-300' : 'bg-white/10 text-white'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>{formatTimer(timeLeft)}</span>
            </div>
          )}
          <button
            onClick={copyInviteLink}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium inline-flex items-center gap-1.5"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'کپی شد' : 'دعوت'}</span>
          </button>
          <button
            onClick={() => send({ type: 'spy:leave' })}
            aria-label="خروج از اتاق"
            className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-medium inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">خروج</span>
          </button>
        </div>
      </div>

      {/* Live Voice Chat Bar */}
      <div className="px-4 py-2.5 border-b border-white/10 bg-slate-900/50 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {!voiceActive ? (
            <button
              onClick={startVoice}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              <Mic className="w-4 h-4" />
              <span>ورود به ویس زنده</span>
            </button>
          ) : (
            <>
              <button
                onClick={toggleMic}
                className={`px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 ${
                  micMuted ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'
                }`}
              >
                {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                <span>{micMuted ? 'میکروفون بسته' : 'میکروفون باز'}</span>
              </button>
              <button
                onClick={() => setDeafened((d) => !d)}
                aria-label="بی‌صدا کردن خروجی"
                className={`p-2 rounded-xl text-xs ${
                  deafened ? 'bg-amber-500/25 text-amber-300' : 'bg-white/10 text-slate-200'
                }`}
              >
                <Headphones className="w-4 h-4" />
              </button>
              <button
                onClick={() => stopVoice(true)}
                aria-label="خروج از ویس"
                className="p-2 rounded-xl bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
              >
                <PhoneOff className="w-4 h-4" />
              </button>
            </>
          )}

          {/* Voice participants pills */}
          <div className="flex items-center gap-1.5 pr-1">
            {room.players
              .filter((p) => p.voiceJoined)
              .map((p) => (
                <div
                  key={p.id}
                  className={`flex items-center gap-1.5 pl-2.5 pr-1 py-1 rounded-full text-[11px] bg-white/10 ${
                    p.isSpeaking ? 'ring-2 ring-emerald-400' : ''
                  }`}
                >
                  <PlatformAvatar
                    name={p.name}
                    avatarUrl={p.avatarUrl}
                    avatarColor={p.avatarColor}
                    platform={p.platform || 'eitaa'}
                    size="xs"
                    dotBorderClass="ring-slate-900"
                  />
                  <span className="max-w-[70px] truncate">{p.name}</span>
                  {p.isMuted && <MicOff className="w-3 h-3 text-rose-400" />}
                </div>
              ))}
          </div>
        </div>
        {voiceError && <div className="text-[11px] text-rose-300">{voiceError}</div>}
      </div>

      {/* Mobile Tab Switcher */}
      <div className="lg:hidden grid grid-cols-3 border-b border-white/10 bg-slate-900/40 text-xs font-medium">
        <button
          onClick={() => setActiveTab('game')}
          className={`py-2.5 flex items-center justify-center gap-1.5 ${activeTab === 'game' ? 'text-amber-300 border-b-2 border-amber-400' : 'text-slate-400'}`}
        >
          <ShieldAlert className="w-4 h-4" />
          <span>بازی</span>
        </button>
        <button
          onClick={() => setActiveTab('chat')}
          className={`py-2.5 flex items-center justify-center gap-1.5 ${activeTab === 'chat' ? 'text-amber-300 border-b-2 border-amber-400' : 'text-slate-400'}`}
        >
          <MessageSquare className="w-4 h-4" />
          <span>چت ({room.messages.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('places')}
          className={`py-2.5 flex items-center justify-center gap-1.5 ${activeTab === 'places' ? 'text-amber-300 border-b-2 border-amber-400' : 'text-slate-400'}`}
        >
          <MapPin className="w-4 h-4" />
          <span>مکان‌ها</span>
        </button>
      </div>

      {/* Main Content Split */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-hidden">
        {/* Game Panel (Players + Secret Card + Voting + Results) */}
        <div
          className={`lg:col-span-7 overflow-y-auto os-scroll p-4 sm:p-5 space-y-5 ${
            activeTab !== 'game' ? 'hidden lg:block' : ''
          }`}
        >
          {/* Result Banner */}
          {room.phase === 'ended' && room.result && (
            <div
              className={`rounded-3xl p-5 border space-y-3 ${
                room.result.winner === 'citizens'
                  ? 'bg-emerald-500/15 border-emerald-400/35'
                  : 'bg-rose-500/15 border-rose-400/35'
              }`}
            >
              <div className="text-xl font-extrabold">
                {room.result.winner === 'citizens' ? 'شهروندان پیروز شدند!' : 'جاسوس پیروز شد!'}
              </div>
              <p className="text-sm text-slate-200">{reasonText}</p>
              <div className="text-xs text-slate-300 space-y-1">
                <div>مکان واقعی: <strong className="text-white">{room.result.locationName}</strong></div>
                <div>جاسوس‌ها: <strong className="text-amber-300">{room.result.spyNames.join('، ')}</strong></div>
              </div>
              {isHost && (
                <button
                  onClick={() => send({ type: 'spy:next_round' })}
                  className="px-4 py-2.5 rounded-xl bg-white text-slate-950 font-bold text-xs inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>بازگشت به لابی و دور جدید</span>
                </button>
              )}
            </div>
          )}

          {/* Secret Role Card (when playing or voting) */}
          {(room.phase === 'playing' || room.phase === 'voting') && self && (
            <button
              onClick={() => {
                triggerHaptic('light');
                setRoleRevealed((r) => !r);
              }}
              className={`w-full rounded-3xl p-6 text-center border transition-all ${
                !roleRevealed
                  ? 'bg-slate-900 border-white/15 hover:border-amber-400/40'
                  : self.isSpy
                    ? 'bg-rose-950/70 border-rose-400/50'
                    : 'bg-emerald-950/60 border-emerald-400/40'
              }`}
            >
              <div className="inline-flex items-center gap-1.5 text-xs text-slate-300 mb-2">
                {roleRevealed ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                <span>{roleRevealed ? 'برای مخفی‌کردن دوباره بزنید' : 'برای مشاهده مخفیانه نقش خود بزنید'}</span>
              </div>
              {roleRevealed ? (
                <div className="space-y-1.5">
                  <div className={`text-2xl sm:text-3xl font-extrabold ${self.isSpy ? 'text-rose-300' : 'text-emerald-300'}`}>
                    {self.isSpy ? 'شما جاسوس هستید!' : self.locationName}
                  </div>
                  <div className="text-sm text-slate-200">
                    {self.isSpy
                      ? 'مکان را نمی‌دانید! وانمود کنید می‌دانید و مکان واقعی را کشف کنید.'
                      : `نقش شما در این مکان: ${self.role}`}
                  </div>
                </div>
              ) : (
                <div className="text-xl font-bold text-amber-300 py-2">کارت نقش محرمانه</div>
              )}
            </button>
          )}

          {/* Redesigned Tactical Waiting Lobby Card */}
          {room.phase === 'lobby' && (
            <div className="rounded-[28px] bg-[radial-gradient(ellipse_at_top_right,_rgba(245,158,11,0.14),_transparent_55%),#0c111c] border border-amber-400/20 p-5 sm:p-6 space-y-5 shadow-[0_18px_48px_rgba(0,0,0,0.4)] animate-calm-fade">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-amber-400/15 border border-amber-300/30 flex items-center justify-center text-amber-300 shrink-0">
                    <Radar className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[11px] font-bold text-amber-300 inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span>لابی آماده عملیات</span>
                    </div>
                    <div className="text-xs text-white/60 font-num mt-0.5">
                      ظرفیت: {room.players.length}/۱۲ بازیکن · {SPY_PACKS.find((p) => p.id === room.pack)?.label}
                    </div>
                  </div>
                </div>
                <button
                  onClick={copyInviteLink}
                  className="px-3.5 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-xs font-bold inline-flex items-center gap-1.5 font-mono-num"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-amber-300" />}
                  <span>کد: {room.code}</span>
                </button>
              </div>

              {isHost ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <select
                      value={room.pack}
                      onChange={(e) => send({ type: 'spy:update_settings', pack: e.target.value })}
                      className="px-3 py-2.5 rounded-xl bg-slate-950/75 border border-white/10 text-xs focus:outline-none focus:border-amber-400/45"
                    >
                      {SPY_PACKS.map((p) => (
                        <option key={p.id} value={p.id}>{p.label}</option>
                      ))}
                    </select>
                    <select
                      value={room.spyCount}
                      onChange={(e) => send({ type: 'spy:update_settings', spyCount: Number(e.target.value) })}
                      className="px-3 py-2.5 rounded-xl bg-slate-950/75 border border-white/10 text-xs focus:outline-none focus:border-amber-400/45"
                    >
                      <option value={1}>۱ جاسوس</option>
                      <option value={2}>۲ جاسوس</option>
                    </select>
                    <select
                      value={room.durationSec}
                      onChange={(e) => send({ type: 'spy:update_settings', durationSec: Number(e.target.value) })}
                      className="px-3 py-2.5 rounded-xl bg-slate-950/75 border border-white/10 text-xs focus:outline-none focus:border-amber-400/45"
                    >
                      <option value={180}>۳ دقیقه</option>
                      <option value={300}>۵ دقیقه</option>
                      <option value={480}>۸ دقیقه</option>
                    </select>
                  </div>
                  <button
                    onClick={() => send({ type: 'spy:start' })}
                    disabled={room.players.length < 2}
                    className="w-full py-3.5 rounded-2xl bg-gradient-to-l from-amber-300 via-amber-400 to-orange-400 hover:brightness-105 disabled:opacity-45 text-slate-950 font-black text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.985] shadow-[0_10px_28px_rgba(245,158,11,0.28)]"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>
                      {room.players.length < 2
                        ? 'در انتظار پیوستن حداقل یک بازیکن دیگر...'
                        : `شروع عملیات با ${room.players.length} بازیکن`}
                    </span>
                  </button>
                </>
              ) : (
                <div className="rounded-2xl bg-white/[0.04] border border-white/10 px-4 py-3 text-xs text-white/70 flex items-center gap-2.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
                  <span>در انتظار شروع بازی توسط میزبان اتاق...</span>
                </div>
              )}
              {error && <div className="text-xs text-rose-400">{error}</div>}
            </div>
          )}

          {(room.phase === 'playing' || room.phase === 'voting') && (
            <div className="flex flex-wrap items-center gap-2.5">
              {room.phase === 'playing' && (
                <button
                  onClick={() => send({ type: 'spy:start_vote' })}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <Vote className="w-4 h-4" />
                  <span>اعلام رای‌گیری</span>
                </button>
              )}
              {canGuess && (
                <button
                  onClick={() => setShowGuessModal(true)}
                  className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <MapPin className="w-4 h-4" />
                  <span>حدس مکان (ریسک جاسوس)</span>
                </button>
              )}
            </div>
          )}

          {/* Players Grid */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-400">بازیکنان حاضر در اتاق</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {room.players.map((p) => {
                const votesFor = room.voteCounts[p.id] || 0;
                const votedMe = self?.voteTarget === p.id;
                return (
                  <div
                    key={p.id}
                    className={`relative rounded-2xl p-3.5 bg-slate-900 border transition-all ${
                      p.isSpeaking
                        ? 'border-emerald-400 ring-2 ring-emerald-400/30'
                        : votedMe
                          ? 'border-amber-400'
                          : 'border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="relative">
                        <PlatformAvatar
                          name={p.name}
                          avatarUrl={p.avatarUrl}
                          avatarColor={p.avatarColor}
                          platform={p.platform || 'eitaa'}
                          size="md"
                          dotBorderClass="ring-slate-900"
                        />
                        {p.isSpeaking && (
                          <span className="absolute -inset-0.5 rounded-full border-2 border-emerald-400 animate-speaking-ring pointer-events-none" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold truncate flex items-center gap-1">
                          <span className="truncate">{p.name}</span>
                          {p.isHost && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                        </div>
                        {p.handle && (
                          <div className="text-[10px] text-white/45 truncate font-mono-num" dir="ltr">
                            @{p.handle.replace(/^@+/, '')}
                          </div>
                        )}
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {room.phase === 'ended'
                            ? p.isSpy
                              ? 'جاسوس'
                              : p.role
                            : p.voiceJoined
                              ? p.isMuted
                                ? 'ویس · بسته'
                                : 'ویس · فعال'
                              : PLATFORM_META[p.platform || 'eitaa'].name}
                        </div>
                      </div>
                    </div>

                    {room.phase === 'voting' && p.id !== self?.id && (
                      <button
                        onClick={() => send({ type: 'spy:vote', targetId: p.id })}
                        className={`mt-3 w-full py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                          votedMe
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-white/10 hover:bg-white/20 text-white'
                        }`}
                      >
                        {votedMe ? 'رای شما ثبت شد' : `رای به ${p.name}`}
                      </button>
                    )}

                    {votesFor > 0 && (
                      <span className="absolute top-2 left-2 text-[11px] font-num font-bold text-amber-300">
                        {votesFor} رای
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {room.phase === 'voting' && (
              <button
                onClick={() => send({ type: 'spy:vote', targetId: 'skip' })}
                className={`px-4 py-2 rounded-xl text-xs font-medium ${
                  self?.voteTarget === 'skip'
                    ? 'bg-slate-600 text-white'
                    : 'bg-white/10 hover:bg-white/20 text-slate-300'
                }`}
              >
                رای ممتنع (عبور)
              </button>
            )}
          </div>

          {/* Desktop Locations Checklist */}
          <div className="hidden lg:block space-y-2.5 pt-2">
            <h3 className="text-xs font-semibold text-slate-400">
              دفترچه مکان‌ها (برای خط زدن مکان‌های مشکوک کلیک کنید)
            </h3>
            <div className="grid grid-cols-3 xl:grid-cols-4 gap-2">
              {room.packLocations.map((loc) => {
                const crossed = crossedIds.includes(loc.id);
                return (
                  <button
                    key={loc.id}
                    onClick={() =>
                      setCrossedIds((prev) =>
                        prev.includes(loc.id) ? prev.filter((x) => x !== loc.id) : [...prev, loc.id]
                      )
                    }
                    className={`px-3 py-2 rounded-xl text-xs text-right transition-colors border ${
                      crossed
                        ? 'bg-slate-900/40 border-white/5 text-slate-500 line-through'
                        : 'bg-slate-900 border-white/10 text-slate-200 hover:border-amber-400/40'
                    }`}
                  >
                    {loc.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Mobile Places Tab */}
        <div className={`lg:hidden overflow-y-auto p-4 ${activeTab !== 'places' ? 'hidden' : ''}`}>
          <p className="text-xs text-slate-400 mb-3">برای خط زدن مکان‌هایی که رد شده‌اند روی آن‌ها بزنید:</p>
          <div className="grid grid-cols-2 gap-2">
            {room.packLocations.map((loc) => {
              const crossed = crossedIds.includes(loc.id);
              return (
                <button
                  key={loc.id}
                  onClick={() =>
                    setCrossedIds((prev) =>
                      prev.includes(loc.id) ? prev.filter((x) => x !== loc.id) : [...prev, loc.id]
                    )
                  }
                  className={`px-3 py-2.5 rounded-xl text-xs text-right border ${
                    crossed
                      ? 'bg-slate-900/40 border-white/5 text-slate-500 line-through'
                      : 'bg-slate-900 border-white/10 text-slate-200'
                  }`}
                >
                  {loc.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Chat Column */}
        <aside
          className={`lg:col-span-5 border-t lg:border-t-0 lg:border-r border-white/10 bg-slate-900/60 flex flex-col min-h-[320px] lg:min-h-0 ${
            activeTab !== 'chat' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="px-4 py-3 border-b border-white/10 text-xs font-semibold text-slate-300 flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-amber-400" />
            <span>چت زنده اتاق</span>
          </div>

          <div className="flex-1 overflow-y-auto os-scroll p-4 space-y-2.5">
            {room.messages.map((m) => {
              if (m.kind === 'system') {
                return (
                  <div key={m.id} className="text-center text-[11px] text-slate-400 py-1">
                    {m.text}
                  </div>
                );
              }
              const mine = m.senderId === self?.id;
              return (
                <div key={m.id} className={`flex flex-col ${mine ? 'items-start' : 'items-end'}`}>
                  <div className="text-[10px] text-slate-400 mb-0.5 px-1">
                    {m.senderName}
                  </div>
                  <div
                    className={`max-w-[85%] px-3.5 py-2 rounded-2xl text-sm leading-relaxed ${
                      mine
                        ? 'bg-amber-400 text-slate-950 font-medium rounded-tr-sm'
                        : 'bg-slate-800 text-slate-100 rounded-tl-sm'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              );
            })}
            <div ref={chatEndRef} />
          </div>

          <form onSubmit={sendChat} className="p-3 border-t border-white/10 flex items-center gap-2">
            <input
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="پیام یا سوال خود را بنویسید..."
              aria-label="پیام چت بازی جاسوس"
              maxLength={260}
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-800 border border-white/10 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400/40"
            />
            <button
              type="submit"
              aria-label="ارسال پیام"
              className="p-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </aside>
      </div>

      {/* Spy Guess Location Modal */}
      {showGuessModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowGuessModal(false)}
        >
          <div
            className="w-full max-w-lg max-h-[82vh] overflow-y-auto os-scroll rounded-3xl bg-slate-900 border border-rose-400/30 p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-rose-300">حدس مکان واقعی</h3>
                <p className="text-xs text-slate-400 mt-0.5">اگر درست حدس بزنید فوری برنده می‌شوید!</p>
              </div>
              <button onClick={() => setShowGuessModal(false)} aria-label="بستن">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {room.packLocations.map((loc) => (
                <button
                  key={loc.id}
                  onClick={() => send({ type: 'spy:guess', locationId: loc.id })}
                  className="p-3 rounded-xl bg-slate-800 hover:bg-rose-600 text-sm font-medium text-right transition-colors"
                >
                  {loc.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
