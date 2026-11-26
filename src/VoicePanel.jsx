import React, { useState, useEffect, useRef } from 'react';
import Peer from 'peerjs';
import { PhoneCall, PhoneOff, Mic, MicOff, ShieldAlert, VolumeX, Volume2 } from 'lucide-react';

export default function VoicePanel({ profile, channel, voiceUsers }) {
    const [inVoice, setInVoice] = useState(false);
    const [isMuted, setIsMuted] = useState(false);
    const [clutchMode, setClutchMode] = useState(false);
    const [remoteStreams, setRemoteStreams] = useState([]);

    const peerRef = useRef(null);
    const localStreamRef = useRef(null);
    const callsRef = useRef({});

    // При смене комнаты автоматически выходим из старого войса
    useEffect(() => {
        return () => {
            leaveVoice();
        };
    }, [channel]);

    const joinVoice = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
                video: false,
            });
            localStreamRef.current = stream;

            const peer = new Peer();
            peerRef.current = peer;

            peer.on('open', async (peerId) => {
                setInVoice(true);
                setIsMuted(false);

                if (channel) {
                    await channel.track({
                        id: profile.id,
                        username: profile.username,
                        avatar_color: profile.avatar_color,
                        peerId: peerId,
                        inVoice: true,
                    });
                }

                // Звоним всем, кто уже сидит в войсе
                voiceUsers.forEach((u) => {
                    if (u.peerId && u.peerId !== peerId) {
                        const call = peer.call(u.peerId, stream);
                        setupCall(call, u.peerId);
                    }
                });
            });

            peer.on('call', (call) => {
                call.answer(stream);
                setupCall(call, call.peer);
            });
        } catch {
            alert('Дай браузеру доступ к микрофону!');
        }
    };

    const setupCall = (call, remotePeerId) => {
        callsRef.current[remotePeerId] = call;
        call.on('stream', (remoteStream) => {
            setRemoteStreams((prev) => {
                if (prev.some((s) => s.id === remotePeerId)) return prev;
                return [...prev, { id: remotePeerId, stream: remoteStream }];
            });
        });
        call.on('close', () => {
            setRemoteStreams((prev) => prev.filter((s) => s.id !== remotePeerId));
        });
    };

    const leaveVoice = async () => {
        if (localStreamRef.current) {
            localStreamRef.current.getTracks().forEach((t) => t.stop());
            localStreamRef.current = null;
        }
        Object.values(callsRef.current).forEach((c) => c.close());
        callsRef.current = {};
        if (peerRef.current) {
            peerRef.current.destroy();
            peerRef.current = null;
        }
        setRemoteStreams([]);
        setInVoice(false);
        setClutchMode(false);
        if (channel) await channel.untrack();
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
        <div className="bg-[#2b2d31] px-4 py-3 border-b border-[#1e1f22] flex items-center justify-between flex-wrap gap-3">
            {/* Скрытые аудиоплееры для голосов тиммейтов */}
            {remoteStreams.map((item) => (
                <RemoteAudio key={item.id} stream={item.stream} muted={clutchMode} />
            ))}

            {/* Кто сейчас в голосе */}
            <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold uppercase text-emerald-400 flex items-center gap-1 mr-1">
                    <Volume2 className="w-4 h-4" /> В войсе ({voiceUsers.length}):
                </span>
                {voiceUsers.length === 0 && <span className="text-xs text-gray-500">никого нет</span>}
                {voiceUsers.map((u) => (
                    <span
                        key={u.id}
                        className="text-xs font-semibold bg-[#1e1f22] text-white px-2.5 py-1 rounded-full border border-emerald-500/40"
                    >
                        {u.username}
                    </span>
                ))}
            </div>

            {/* Кнопки управления */}
            <div className="flex items-center gap-2">
                {inVoice && (
                    <>
                        <button
                            onClick={() => setClutchMode(!clutchMode)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold uppercase flex items-center gap-1.5 transition cursor-pointer ${clutchMode
                                    ? 'bg-amber-500 text-black animate-pulse'
                                    : 'bg-[#1e1f22] text-amber-400 border border-amber-500/30 hover:bg-amber-500/20'
                                }`}
                        >
                            {clutchMode ? <VolumeX className="w-4 h-4" /> : <ShieldAlert className="w-4 h-4" />}
                            {clutchMode ? 'КЛАТЧ ВКЛ' : 'Клатч-мут'}
                        </button>

                        <button
                            onClick={toggleMute}
                            title={isMuted ? 'Включить микро' : 'Замутить себя'}
                            className={`p-2 rounded-lg transition cursor-pointer ${isMuted ? 'bg-red-500/20 text-red-400' : 'bg-[#1e1f22] text-gray-200 hover:bg-[#35373c]'
                                }`}
                        >
                            {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                        </button>
                    </>
                )}

                {!inVoice ? (
                    <button
                        onClick={joinVoice}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-3.5 py-2 rounded-lg flex items-center gap-1.5 transition cursor-pointer"
                    >
                        <PhoneCall className="w-4 h-4" /> Залететь в войс
                    </button>
                ) : (
                    <button
                        onClick={leaveVoice}
                        className="bg-red-600 hover:bg-red-500 text-white text-xs font-bold px-3.5 py-2 rounded-lg flex items-center gap-1.5 transition cursor-pointer"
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
