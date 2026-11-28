import React, { useState, useEffect, useRef } from 'react';
import { PhoneCall, PhoneOff, Mic, MicOff, ShieldAlert, VolumeX, Volume2 } from 'lucide-react';

const ICE_CONFIG = {
    iceServers: [
        { urls: 'stun:://google.com' },
        { urls: 'stun:://google.com' },
    ],
};

export default function VoicePanel({ profile, channel, voiceUsers }) {
    const [inVoice, setInVoice] = useState(false);
    const [isMuted, setIsMuted] = useState(false);
    const [clutchMode, setClutchMode] = useState(false);
    const [remoteStreams, setRemoteStreams] = useState([]);

    const localStreamRef = useRef(null);
    const peersRef = useRef({});
    const inVoiceRef = useRef(false);

    useEffect(() => {
        inVoiceRef.current = inVoice;
    }, [inVoice]);

    // Слушаем сигналы WebRTC внутри канала комнаты
    useEffect(() => {
        if (!channel || !profile) return;

        const handleSignal = async ({ payload }) => {
            if (!inVoiceRef.current || payload.to !== profile.id) return;
            const fromId = payload.from;

            if (payload.type === 'offer') {
                const pc = createPeer(fromId);
                await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);
                channel.send({
                    type: 'broadcast',
                    event: 'webrtc',
                    payload: { type: 'answer', from: profile.id, to: fromId, sdp: answer },
                });
            } else if (payload.type === 'answer') {
                const pc = peersRef.current[fromId];
                if (pc) await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
            } else if (payload.type === 'ice') {
                const pc = peersRef.current[fromId];
                if (pc && payload.candidate) {
                    await pc.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => { });
                }
            }
        };

        channel.on('broadcast', { event: 'webrtc' }, handleSignal);

        return () => {
            leaveVoice();
        };
    }, [channel, profile]);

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
            const stream = e.streams;
            if (stream) {
                setRemoteStreams((prev) =>
                    prev.some((s) => s.id === remoteId) ? prev : [...prev, { id: remoteId, stream }]
                );
            }
        };

        return pc;
    };

    const joinVoice = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
                video: false,
            });
            localStreamRef.current = stream;
            setInVoice(true);
            setIsMuted(false);

            if (channel) {
                await channel.track({
                    id: profile.id,
                    username: profile.username,
                    inVoice: true,
                });
            }

            // Инициируем звонок всем, кто уже в войсе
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
            alert('Разреши браузеру доступ к микрофону!');
        }
    };

    const leaveVoice = async () => {
        if (localStreamRef.current) {
            localStreamRef.current.getTracks().forEach((t) => t.stop());
            localStreamRef.current = null;
        }
        Object.values(peersRef.current).forEach((pc) => pc.close());
        peersRef.current = {};
        setRemoteStreams([]);
        setInVoice(false);
        setClutchMode(false);
        if (channel) await channel.untrack().catch(() => { });
    };

    const toggleMute = () => {
        if (!localStreamRef.current) return;
        const tracks = localStreamRef.current.getAudioTracks();
        if (tracks && tracks.length > 0) {
            tracks.enabled = !tracks.enabled;
            setIsMuted(!tracks.enabled);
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
        if (ref.current && stream) ref.current.srcObject = stream;
    }, [stream]);
    useEffect(() => {
        if (ref.current) ref.current.muted = muted;
    }, [muted]);
    return <audio ref={ref} autoPlay playsInline />;
}
