import React, { useState, useEffect, useRef } from 'react';
import { PhoneCall, PhoneOff, Mic, MicOff, ShieldAlert, VolumeX, Volume2 } from 'lucide-react';

const ICE_CONFIG = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        {
            urls: 'turn:openrelay.metered.ca:80',
            username: 'openrelayproject',
            credential: 'openrelayproject',
        },
        {
            urls: 'turn:openrelay.metered.ca:443',
            username: 'openrelayproject',
            credential: 'openrelayproject',
        },
    ],
};


export default function VoicePanel({ profile, channel, voiceUsers }) {
    const uniqueVoiceUsers = Array.from(
        new Map(voiceUsers.map((u) => [u.id, u])).values()
    );

    const [inVoice, setInVoice] = useState(false);
    const [isMuted, setIsMuted] = useState(false);
    const [clutchMode, setClutchMode] = useState(false);
    const [remoteStreams, setRemoteStreams] = useState([]);

    const localStreamRef = useRef(null);
    const peersRef = useRef({});
    const iceQueueRef = useRef({});
    const inVoiceRef = useRef(false);
    const playVoiceCue = (type) => {
        if (localStorage.getItem('sv_sound_join') === 'false') return;
        const vol = Number(localStorage.getItem('sv_notify_vol') ?? 70) / 100;
        if (vol <= 0) return;

        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(type === 'join' ? 440 : 660, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(type === 'join' ? 660 : 440, ctx.currentTime + 0.15);
        gain.gain.setValueAtTime(vol * 0.25, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.2);
    };


    useEffect(() => {
        inVoiceRef.current = inVoice;
    }, [inVoice]);

    // Слушаем сигналы WebRTC внутри канала комнаты
    useEffect(() => {
        if (!channel || !profile?.id) return;

        const flushIceQueue = async (remoteId, pc) => {
            const queue = iceQueueRef.current[remoteId] || [];
            while (queue.length > 0) {
                const candidate = queue.shift();
                await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => { });
            }
        };

        const handleSignal = async ({ payload }) => {
            if (!inVoiceRef.current || payload.to !== profile.id) return;
            const fromId = payload.from;

            if (payload.type === 'offer') {
                const pc = createPeer(fromId);
                await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
                await flushIceQueue(fromId, pc);
                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);
                channel.send({
                    type: 'broadcast',
                    event: 'webrtc',
                    payload: { type: 'answer', from: profile.id, to: fromId, sdp: answer },
                });
            } else if (payload.type === 'answer') {
                const pc = peersRef.current[fromId];
                if (pc) {
                    await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
                    await flushIceQueue(fromId, pc);
                }
            } else if (payload.type === 'ice') {
                const pc = peersRef.current[fromId];
                if (pc && pc.remoteDescription && payload.candidate) {
                    await pc.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => { });
                } else if (payload.candidate) {
                    if (!iceQueueRef.current[fromId]) iceQueueRef.current[fromId] = [];
                    iceQueueRef.current[fromId].push(payload.candidate);
                }
            }
        };

        channel.on('broadcast', { event: 'webrtc' }, handleSignal);

        return () => {
            leaveVoice();
        };
    }, [channel, profile?.id]);

    const createPeer = (remoteId) => {
        if (peersRef.current[remoteId]) {
            peersRef.current[remoteId].close();
        }
        const pc = new RTCPeerConnection(ICE_CONFIG);
        peersRef.current[remoteId] = pc;

        if (localStreamRef.current) {
            localStreamRef.current.getTracks().forEach((track) => {
                pc.addTrack(track, localStreamRef.current);
            });
        }

        pc.onicecandidate = (e) => {
            if (e.candidate && channel) {
                channel.send({
                    type: 'broadcast',
                    event: 'webrtc',
                    payload: { type: 'ice', from: profile.id, to: remoteId, candidate: e.candidate },
                });
            }
        };
        pc.ontrack = (e) => {
            const stream = e.streams[0];
            if (stream) {
                setRemoteStreams((prev) => {
                    const filtered = prev.filter((s) => s.id !== remoteId);
                    return [...filtered, { id: remoteId, stream }];
                });
            }
        };

        return pc;
    };

   

    const joinVoice = async () => {
        try {
            const savedMicId = localStorage.getItem('sv_mic_id');
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    deviceId: savedMicId && savedMicId !== 'default' ? { exact: savedMicId } : undefined,
                    echoCancellation: localStorage.getItem('sv_echo') !== 'false',
                    noiseSuppression: localStorage.getItem('sv_noise') !== 'false',
                    autoGainControl: localStorage.getItem('sv_autogain') !== 'false',
                },
                video: false,
            });
            localStreamRef.current = stream;
            setInVoice(true);
            setIsMuted(false);
            playVoiceCue('join');

            if (channel) {
                await channel.track({
                    id: profile.id,
                    username: profile.username,
                    inVoice: true,
                });
            }

            for (const u of voiceUsers) {
                if (u.id !== profile.id) {
                    const pc = createPeer(u.id);
                    const offer = await pc.createOffer();
                    await pc.setLocalDescription(offer);
                    channel.send({
                        type: 'broadcast',
                        event: 'webrtc',
                        payload: { type: 'offer', from: profile.id, to: u.id, sdp: offer },
                    });
                }
            }
        } catch {
            alert('Разреши браузеру доступ к микрофону или проверь выбранное устройство в настройках!');
        }
    };

    const leaveVoice = async () => {
        if (inVoiceRef.current) playVoiceCue('leave');
        if (localStreamRef.current) {
            localStreamRef.current.getTracks().forEach((t) => t.stop());
            localStreamRef.current = null;
        }
        Object.values(peersRef.current).forEach((pc) => pc.close());
        peersRef.current = {};
        iceQueueRef.current = {};
        setRemoteStreams([]);
        setInVoice(false);
        setClutchMode(false);
        if (channel) await channel.untrack().catch(() => { });
    };

    const toggleMute = () => {
        if (!localStreamRef.current) return;
        const tracks = localStreamRef.current.getAudioTracks();
        if (tracks && tracks.length > 0) {
            tracks[0].enabled = !tracks[0].enabled;
            setIsMuted(!tracks[0].enabled);
        }
    };


    return (
        <div className="bg-[#2b2d31] px-3 py-2.5 border-b border-[#1e1f22] flex items-center justify-between flex-wrap gap-2">
            {remoteStreams.map((item) => (
                <RemoteAudio key={item.id} stream={item.stream} muted={clutchMode} />
            ))}

            <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-bold uppercase text-emerald-400 flex items-center gap-1">
                    <Volume2 className="w-4 h-4" /> ({voiceUsers.length}):
                </span>
                {voiceUsers.length === 0 && <span className="text-xs text-gray-500">тихо</span>}
                {voiceUsers.map((u) => (
                    <span key={u.id} className="text-xs bg-[#1e1f22] text-white px-2 py-0.5 rounded-full border border-emerald-500/40">
                        {u.username}
                    </span>
                ))}
            </div>

            <div className="flex items-center gap-1.5">
                {inVoice && (
                    <>
                        <button
                            type="button"
                            onClick={() => setClutchMode(!clutchMode)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer ${clutchMode ? 'bg-amber-500 text-black' : 'bg-[#1e1f22] text-amber-400 border border-amber-500/30'
                                }`}
                        >
                            {clutchMode ? <VolumeX className="w-4 h-4" /> : <ShieldAlert className="w-4 h-4" />}
                            <span className="hidden sm:inline">{clutchMode ? 'КЛАТЧ' : 'Клатч-мут'}</span>
                        </button>

                        <button
                            type="button"
                            onClick={toggleMute}
                            className={`p-2 rounded-lg cursor-pointer ${isMuted ? 'bg-red-500/20 text-red-400' : 'bg-[#1e1f22] text-gray-200'
                                }`}
                        >
                            {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                        </button>
                    </>
                )}

                {!inVoice ? (
                    <button
                        type="button"
                        onClick={joinVoice}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1 cursor-pointer"
                    >
                        <PhoneCall className="w-4 h-4" /> Войс
                    </button>
                ) : (
                    <button
                        type="button"
                        onClick={leaveVoice}
                        className="bg-red-600 hover:bg-red-500 text-white text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1 cursor-pointer"
                    >
                        <PhoneOff className="w-4 h-4" /> Выйти
                    </button>
                )}
            </div>
        </div>
    );
}

    function RemoteAudio({ stream, muted }) {
        const ref = useRef(null);
        useEffect(() => {
            if (ref.current && stream) {
                ref.current.srcObject = stream;
                const speakerId = localStorage.getItem('sv_speaker_id');
                if (speakerId && speakerId !== 'default' && typeof ref.current.setSinkId === 'function') {
                    ref.current.setSinkId(speakerId).catch(() => { });
                }
                ref.current.play().catch((err) => console.warn('Автоплей заблокирован:', err));
            }
        }, [stream]);
        useEffect(() => {
            if (ref.current) ref.current.muted = muted;
        }, [muted]);
        return <audio ref={ref} autoPlay playsInline />;
    }