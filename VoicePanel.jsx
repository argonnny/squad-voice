import React, { useState, useEffect, useRef } from 'react';
import Peer from 'peerjs';
import { PhoneCall, PhoneOff, Mic, MicOff, ShieldAlert, VolumeX, Volume2 } from 'lucide-react';

export default function VoicePanel({ profile, channel, voiceUsers }) {
    const [inVoice, setInVoice] = useState(false);
    const [status, setStatus] = useState('');
    const [isMuted, setIsMuted] = useState(false);
    const [clutchMode, setClutchMode] = useState(false);
    const [remoteStreams, setRemoteStreams] = useState([]);

    const peerRef = useRef(null);
    const localStreamRef = useRef(null);
    const callsRef = useRef({});

    useEffect(() => {
        return () => leaveVoice();
    }, [channel]);

    const joinVoice = async () => {
        try {
            setStatus('Подключение...');
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
                video: false,
            });
            localStreamRef.current = stream;

            const peer = new Peer({
                config: {
                    iceServers: [
                        { urls: 'stun:://google.com' },
                        { urls: 'stun:://google.com' },
                        { urls: 'stun:://twilio.com' },
                    ],
                },
            });
            peerRef.current = peer;

            peer.on('open', async (peerId) => {
                setInVoice(true);
                setIsMuted(false);
                setStatus('');

                if (channel) {
                    await channel.track({
                        id: profile.id,
                        username: profile.username,
                        peerId: peerId,
                        inVoice: true,
                    });
                }

                voiceUsers.forEach((u) => {
                    if (u.peerId && u.peerId !== peerId) {
                        const call = peer.call(u.peerId, stream);
                        if (call) setupCall(call, u.peerId);
                    }
                });
            });

            peer.on('call', (call) => {
                call.answer(stream);
                setupCall(call, call.peer);
            });

            peer.on('error', (err) => {
                setStatus('Ошибка: ' + err.type);
            });
        } catch {
            setStatus('');
            alert('Разреши доступ к микрофону в браузере!');
        }
    };

    const setupCall = (call, remotePeerId) => {
        callsRef.current[remotePeerId] = call;
        call.on('stream', (remoteStream) => {
            setRemoteStreams((prev) =>
                prev.some((s) => s.id === remotePeerId) ? prev : [...prev, { id: remotePeerId, stream: remoteStream }]
            );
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
        setStatus('');
        if (channel) await channel.untrack();
    };

    const toggleMute = () => {
        if (!localStreamRef.current) return;
        const track = localStreamRef.current.getAudioTracks();
        if (track) {
            track.enabled = !track.enabled;
            setIsMuted(!track.enabled);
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
                {voiceUsers.map((u) => (
                    <span key={u.id} className="text-xs bg-[#1e1f22] text-white px-2 py-0.5 rounded-full border border-emerald-500/40">
                        {u.username}
                    </span>
                ))}
                {status && <span className="text-xs text-amber-400">{status}</span>}
            </div>

            <div className="flex items-center gap-1.5">
                {inVoice && (
                    <>
                        <button
                            onClick={() => setClutchMode(!clutchMode)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer ${clutchMode ? 'bg-amber-500 text-black' : 'bg-[#1e1f22] text-amber-400 border border-amber-500/30'
                                }`}
                        >
                            {clutchMode ? <VolumeX className="w-4 h-4" /> : <ShieldAlert className="w-4 h-4" />}
                            <span className="hidden sm:inline">{clutchMode ? 'КЛАТЧ' : 'Клатч-мут'}</span>
                        </button>

                        <button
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
                        onClick={joinVoice}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1 cursor-pointer"
                    >
                        <PhoneCall className="w-4 h-4" /> Войс
                    </button>
                ) : (
                    <button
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
