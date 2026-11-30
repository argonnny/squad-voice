import React, { useState, useEffect, useRef } from 'react';
import { PhoneCall, PhoneOff, Mic, MicOff, ShieldAlert, VolumeX, Volume2 } from 'lucide-react';

const ICE_CONFIG = {
    iceServers: [
        // ВАЖНО: было опечатка 'stun:://google.com' (двоеточие + нет порта) —
        // браузер игнорировал такой сервер, и пиры не могли найти друг друга через NAT.
        { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
    ],
};

export default function VoicePanel({ profile, channel, voiceUsers }) {
    const [inVoice, setInVoice] = useState(false);
    const [isMuted, setIsMuted] = useState(false);
    const [clutchMode, setClutchMode] = useState(false);
    const [remoteStreams, setRemoteStreams] = useState([]);
    const [connStatus, setConnStatus] = useState('');

    const localStreamRef = useRef(null);
    const peersRef = useRef({});
    const makingOfferRef = useRef({}); // remoteId -> true, пока мы сами создаём offer
    const pendingCandidatesRef = useRef({}); // remoteId -> [] кандидаты до готовности pc
    const inVoiceRef = useRef(false);

    const channelRef = useRef(null);

    // Добавляем накопленные ICE-кандидаты, когда у пира уже есть remote description
    const flushCandidates = async (remoteId) => {
        const pc = peersRef.current[remoteId];
        if (!pc || !pc.remoteDescription) return;
        const pending = pendingCandidatesRef.current[remoteId] || [];
        pendingCandidatesRef.current[remoteId] = [];
        for (const c of pending) {
            try {
                await pc.addIceCandidate(new RTCIceCandidate(c));
            } catch { }
        }
    };

    useEffect(() => {
        inVoiceRef.current = inVoice;
    }, [inVoice]);

    useEffect(() => {
        channelRef.current = channel;
        if (!channel || !profile?.id) return;

        const handleSignal = async ({ payload }) => {
            if (!inVoiceRef.current || payload.to !== profile.id) return;
            const fromId = payload.from;

            try {
                if (payload.type === 'offer') {
                    setConnStatus('Принимаем звонок...');
                    // Perfect negotiation: если мы одновременно с собеседником начали
                    // создавать offer («glare»), отвечаем только «polite» сторона —
                    // та, у кого id больше. Иначе пиры затирают друг друга и тишина.
                    const polite = profile.id > fromId;
                    const existing = peersRef.current[fromId];
                    const collision = makingOfferRef.current[fromId] || (existing && existing.signalingState !== 'stable');
                    if (collision && !polite) return; // мы dominant — игнорируем чужой offer
                    // Создаём пира ТОЛЬКО когда готовы принять offer — иначе он остаётся
                    // «полумёртвым» в have-remote-offer и соединение никогда не поднимается.
                    const pc = collision ? existing : createPeer(fromId);
                    if (collision) {
                        makingOfferRef.current[fromId] = false;
                    }
                    await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
                    flushCandidates(fromId);
                    const answer = await pc.createAnswer();
                    await pc.setLocalDescription(answer);
                    channel.send({
                        type: 'broadcast',
                        event: 'webrtc',
                        payload: { type: 'answer', from: profile.id, to: fromId, sdp: answer },
                    });
                } else if (payload.type === 'answer') {
                    const pc = peersRef.current[fromId];
                    if (pc && pc.signalingState === 'have-local-offer') {
                        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
                        makingOfferRef.current[fromId] = false;
                        flushCandidates(fromId);
                    }
                } else if (payload.type === 'ice') {
                    // Кандидаты могут прийти раньше remote description — буферизуем их
                    const pending = (pendingCandidatesRef.current[fromId] ||= []);
                    if (payload.candidate) pending.push(payload.candidate);
                    flushCandidates(fromId);
                }
            } catch (err) {
                setConnStatus('Ошибка: ' + err.message);
            }
        };

        channel.on('broadcast', { event: 'webrtc' }, handleSignal);

        return () => {
            channel.off('broadcast', { event: 'webrtc' }, handleSignal);
            leaveVoice();
        };
    }, [channel, profile?.id]);

    const createAndSendOffer = async (remoteId) => {
        const pc = createPeer(remoteId);
        makingOfferRef.current[remoteId] = true;
        try {
            const offer = await pc.createOffer();
            if (pc.signalingState !== 'have-local-offer') return; // состояние изменилось — отмена
            await pc.setLocalDescription(offer);
            (channelRef.current || channel)?.send({
                type: 'broadcast',
                event: 'webrtc',
                payload: { type: 'offer', from: profile.id, to: remoteId, sdp: pc.localDescription },
            });
        } catch (err) {
            makingOfferRef.current[remoteId] = false;
            console.error(err);
        }
    };

    // Страховка: если появился новый участник, а соединения с ним нет — звоним ему.
    // Повторяем попытку раз в 5 секунд, пока все в войсе не соединены (glare-resolve).
    useEffect(() => {
        if (!inVoice || !channel || !profile?.id) return;

        const tryConnectMissing = async () => {
            for (const u of voiceUsers) {
                if (u.id !== profile.id && !peersRef.current[u.id]) {
                    setConnStatus('Соединяем с ' + u.username + '...');
                    await createAndSendOffer(u.id);
                }
            }
        };

        const firstTimer = setTimeout(tryConnectMissing, 1200);
        const interval = setInterval(tryConnectMissing, 5000);
        return () => {
            clearTimeout(firstTimer);
            clearInterval(interval);
        };
    }, [inVoice, voiceUsers, channel, profile?.id]);

    const createPeer = (remoteId) => {
        if (peersRef.current[remoteId]) {
            peersRef.current[remoteId].close();
        }
        delete pendingCandidatesRef.current[remoteId];
        const pc = new RTCPeerConnection(ICE_CONFIG);
        peersRef.current[remoteId] = pc;

        if (localStreamRef.current) {
            localStreamRef.current.getTracks().forEach((track) => {
                pc.addTrack(track, localStreamRef.current);
            });
        }

        pc.onconnectionstatechange = () => {
            if (pc.connectionState === 'connected') setConnStatus('Звук подключен');
            if (pc.connectionState === 'failed') setConnStatus('Обрыв сети');
        };

        pc.onicecandidate = (e) => {
            if (e.candidate && channelRef.current) {
                channelRef.current.send({
                    type: 'broadcast',
                    event: 'webrtc',
                    payload: { type: 'ice', from: profile.id, to: remoteId, candidate: e.candidate },
                });
            }
        };

        pc.ontrack = (e) => {
            const stream = e.streams.at(0);
            if (stream) {
                setConnStatus('Звук подключен');
                setRemoteStreams((prev) => {
                    const filtered = prev.filter((s) => s.id !== remoteId);
                    return [...filtered, { id: remoteId, stream }];
                });
            }
        };

        return pc;
    };

    const joinVoice = async () => {
        if (!channel) {
            alert('Выбери комнату слева перед входом в войс!');
            return;
        }

        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) {
                const ctx = new AudioCtx();
                if (ctx.state === 'suspended') await ctx.resume();
            }
        } catch { }

        let stream = null;
        try {
            stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true,
                },
                video: false,
            });
        } catch (err) {
            alert('Нет доступа к микрофону: ' + err.message);
            return;
        }

        localStreamRef.current = stream;
        setInVoice(true);
        inVoiceRef.current = true;
        setIsMuted(false);
        setConnStatus('В эфире');

        await channel.track({
            id: profile.id,
            username: profile.username,
            inVoice: true,
        });

        for (const u of voiceUsers) {
            if (u.id !== profile.id) {
                setConnStatus('Звоним ' + u.username + '...');
                await createAndSendOffer(u.id);
            }
        }
    };

    const leaveVoice = async () => {
        if (localStreamRef.current) {
            localStreamRef.current.getTracks().forEach((t) => t.stop());
            localStreamRef.current = null;
        }
        Object.values(peersRef.current).forEach((pc) => pc.close());
        peersRef.current = {};
        makingOfferRef.current = {};
        pendingCandidatesRef.current = {};
        setRemoteStreams([]);
        setInVoice(false);
        inVoiceRef.current = false;
        setClutchMode(false);
        setConnStatus('');
        if (channel) await channel.untrack().catch(() => { });
    };

    const toggleMute = () => {
        if (!localStreamRef.current) return;
        const track = localStreamRef.current.getAudioTracks().at(0);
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
                {voiceUsers.length === 0 && <span className="text-xs text-gray-500">тихо</span>}
                {voiceUsers.map((u) => (
                    <span key={u.id} className="text-xs bg-[#1e1f22] text-white px-2 py-0.5 rounded-full border border-emerald-500/40">
                        {u.username}
                    </span>
                ))}
                {inVoice && connStatus && (
                    <span className="text-[11px] text-indigo-400 ml-1">• {connStatus}</span>
                )}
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
            ref.current.play().catch((e) => console.warn('Play blocked:', e));
        }
    }, [stream]);
    useEffect(() => {
        if (ref.current) ref.current.muted = muted;
    }, [muted]);
    return <audio ref={ref} autoPlay playsInline />;
}
