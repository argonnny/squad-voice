import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '../supabaseClient';

const OWNER_EMAIL = 'твой_email@example.com';

export default function SettingsModal({ isOpen, onClose, user, onProfileUpdate }) {
    const [activeTab, setActiveTab] = useState('audio');

    // Звук и микрофон
    const [audioInputs, setAudioInputs] = useState([]);
    const [audioOutputs, setAudioOutputs] = useState([]);
    const [selectedMic, setSelectedMic] = useState(() => localStorage.getItem('sv_mic_id') || 'default');
    const [selectedSpeaker, setSelectedSpeaker] = useState(() => localStorage.getItem('sv_speaker_id') || 'default');
    const [noiseSuppression, setNoiseSuppression] = useState(() => localStorage.getItem('sv_noise') !== 'false');
    const [echoCancellation, setEchoCancellation] = useState(() => localStorage.getItem('sv_echo') !== 'false');
    const [autoGain, setAutoGain] = useState(() => localStorage.getItem('sv_autogain') !== 'false');

    // Тест микрофона
    const [isTestingMic, setIsTestingMic] = useState(false);
    const [micLevel, setMicLevel] = useState(0);
    const testStreamRef = useRef(null);
    const animFrameRef = useRef(null);

    // Профиль и уведомления
    const [username, setUsername] = useState(user?.user_metadata?.username || '');
    const [avatarUrl, setAvatarUrl] = useState(user?.user_metadata?.avatar_url || '');
    const [notifyVolume, setNotifyVolume] = useState(() => Number(localStorage.getItem('sv_notify_vol') ?? 70));
    const [soundJoinLeave, setSoundJoinLeave] = useState(() => localStorage.getItem('sv_sound_join') !== 'false');
    const [profileStatus, setProfileStatus] = useState('');

    // Админ-панель
    const [usersList, setUsersList] = useState([]);
    const [roomsList, setRoomsList] = useState([]);
    const [adminLoading, setAdminLoading] = useState(false);

    const isOwner = user?.email === OWNER_EMAIL || user?.user_metadata?.role === 'admin';

    useEffect(() => {
        if (!isOpen) return;
        async function loadDevices() {
            try {
                await navigator.mediaDevices.getUserMedia({ audio: true });
                const devices = await navigator.mediaDevices.enumerateDevices();
                setAudioInputs(devices.filter((d) => d.kind === 'audioinput'));
                setAudioOutputs(devices.filter((d) => d.kind === 'audiooutput'));
            } catch (err) {
                console.error('Нет доступа к микрофону:', err);
            }
        }
        loadDevices();
        return () => stopMicTest();
    }, [isOpen]);

    useEffect(() => {
        if (isOpen && activeTab === 'admin' && isOwner) {
            fetchAdminData();
        }
    }, [isOpen, activeTab]);

    useEffect(() => {
        localStorage.setItem('sv_mic_id', selectedMic);
        localStorage.setItem('sv_speaker_id', selectedSpeaker);
        localStorage.setItem('sv_noise', String(noiseSuppression));
        localStorage.setItem('sv_echo', String(echoCancellation));
        localStorage.setItem('sv_autogain', String(autoGain));
        localStorage.setItem('sv_notify_vol', String(notifyVolume));
        localStorage.setItem('sv_sound_join', String(soundJoinLeave));
    }, [selectedMic, selectedSpeaker, noiseSuppression, echoCancellation, autoGain, notifyVolume, soundJoinLeave]);
    const toggleMicTest = async () => {
        if (isTestingMic) {
            stopMicTest();
            return;
        }

        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    deviceId: selectedMic !== 'default' ? { exact: selectedMic } : undefined,
                    noiseSuppression,
                    echoCancellation,
                    autoGainControl: autoGain,
                },
            });
            testStreamRef.current = stream;

            const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            const source = audioCtx.createMediaStreamSource(stream);
            const analyser = audioCtx.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);

            const dataArray = new Uint8Array(analyser.frequencyBinCount);
            setIsTestingMic(true);

            const updateLevel = () => {
                analyser.getByteFrequencyData(dataArray);
                const avg = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
                setMicLevel(Math.min(100, Math.round(avg * 1.8)));
                animFrameRef.current = requestAnimationFrame(updateLevel);
            };
            updateLevel();
        } catch (err) {
            alert('Не удалось запустить проверку микрофона: ' + err.message);
        }
    };

    const stopMicTest = () => {
        if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
        if (testStreamRef.current) {
            testStreamRef.current.getTracks().forEach((track) => track.stop());
            testStreamRef.current = null;
        }
        setIsTestingMic(false);
        setMicLevel(0);
    };

    const playTestSound = () => {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(780, ctx.currentTime + 0.15);
        gain.gain.setValueAtTime((notifyVolume / 100) * 0.3, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.25);
    };

    const handleSaveProfile = async (e) => {
        e.preventDefault();
        setProfileStatus('Сохранение...');

        const { error } = await supabase.auth.updateUser({
            data: { username, avatar_url: avatarUrl },
        });

        if (error) {
            setProfileStatus('Ошибка: ' + error.message);
        } else {
            await supabase.from('profiles').upsert({ id: user.id, username, avatar_url: avatarUrl });
            setProfileStatus('Профиль обновлен!');
            if (onProfileUpdate) onProfileUpdate({ username, avatar_url: avatarUrl });
            setTimeout(() => setProfileStatus(''), 2500);
        }
    };

    const fetchAdminData = async () => {
        setAdminLoading(true);
        const { data: profiles } = await supabase.from('profiles').select('*');
        const { data: rooms } = await supabase.from('rooms').select('*');
        if (profiles) setUsersList(profiles);
        if (rooms) setRoomsList(rooms);
        setAdminLoading(false);
    };

    const handleDeleteRoom = async (roomId) => {
        await supabase.from('rooms').delete().eq('id', roomId);
        setRoomsList((prev) => prev.filter((r) => r.id !== roomId));
    };

    const handleToggleBan = async (targetUser) => {
        const nextBan = !targetUser.is_banned;
        await supabase.from('profiles').update({ is_banned: nextBan }).eq('id', targetUser.id);
        setUsersList((prev) =>
            prev.map((u) => (u.id === targetUser.id ? { ...u, is_banned: nextBan } : u))
        );
    };
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 sm:p-4">
            <div className="flex h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-[#313338] text-gray-100 shadow-2xl sm:flex-row">

                {/* Боковая панель вкладок */}
                <div className="flex w-full flex-row gap-1 border-b border-gray-700 bg-[#2b2d31] p-3 sm:w-56 sm:flex-col sm:border-b-0 sm:border-r">
                    <div className="hidden px-2 pb-2 text-xs font-bold uppercase tracking-wider text-gray-400 sm:block">
                        Настройки
                    </div>
                    <button
                        onClick={() => setActiveTab('audio')}
                        className={`rounded-md px-3 py-2 text-left text-sm font-medium transition ${activeTab === 'audio' ? 'bg-[#404249] text-white' : 'text-gray-400 hover:bg-[#35373c] hover:text-gray-200'
                            }`}
                    >
                        Звук и голос
                    </button>
                    <button
                        onClick={() => setActiveTab('profile')}
                        className={`rounded-md px-3 py-2 text-left text-sm font-medium transition ${activeTab === 'profile' ? 'bg-[#404249] text-white' : 'text-gray-400 hover:bg-[#35373c] hover:text-gray-200'
                            }`}
                    >
                        Профиль и звуки
                    </button>
                    {isOwner && (
                        <button
                            onClick={() => setActiveTab('admin')}
                            className={`rounded-md px-3 py-2 text-left text-sm font-medium transition ${activeTab === 'admin'
                                    ? 'bg-red-500/20 text-red-400'
                                    : 'text-red-400/80 hover:bg-[#35373c] hover:text-red-300'
                                }`}
                        >
                            Админ-панель
                        </button>
                    )}
                </div>

                {/* Основная область */}
                <div className="relative flex-1 overflow-y-auto p-5 sm:p-7">
                    <button
                        onClick={() => {
                            stopMicTest();
                            onClose();
                        }}
                        className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full border border-gray-500 text-gray-400 hover:border-white hover:text-white"
                        title="Закрыть"
                    >
                        ✕
                    </button>

                    {/* ВКЛАДКА 1: ЗВУК И МИКРОФОН */}
                    {activeTab === 'audio' && (
                        <div className="space-y-5">
                            <h2 className="text-xl font-bold">Настройки голоса</h2>

                            <div>
                                <label className="mb-1.5 block text-xs font-bold uppercase text-gray-400">Устройство ввода (Микрофон)</label>
                                <select
                                    value={selectedMic}
                                    onChange={(e) => setSelectedMic(e.target.value)}
                                    className="w-full rounded-md bg-[#1e1f22] p-2.5 text-sm text-white outline-none focus:ring-2 focus:ring-indigo-500"
                                >
                                    <option value="default">По умолчанию</option>
                                    {audioInputs.map((d) => (
                                        <option key={d.deviceId} value={d.deviceId}>
                                            {d.label || `Микрофон ${d.deviceId.slice(0, 5)}`}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="mb-1.5 block text-xs font-bold uppercase text-gray-400">Устройство вывода (Динамики)</label>
                                <select
                                    value={selectedSpeaker}
                                    onChange={(e) => setSelectedSpeaker(e.target.value)}
                                    className="w-full rounded-md bg-[#1e1f22] p-2.5 text-sm text-white outline-none focus:ring-2 focus:ring-indigo-500"
                                >
                                    <option value="default">По умолчанию</option>
                                    {audioOutputs.map((d) => (
                                        <option key={d.deviceId} value={d.deviceId}>
                                            {d.label || `Динамики ${d.deviceId.slice(0, 5)}`}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="rounded-lg bg-[#2b2d31] p-4">
                                <div className="mb-2 flex items-center justify-between">
                                    <span className="text-sm font-medium">Проверка микрофона</span>
                                    <button
                                        onClick={toggleMicTest}
                                        className={`rounded px-3 py-1.5 text-xs font-semibold transition ${isTestingMic ? 'bg-red-600 hover:bg-red-500' : 'bg-indigo-600 hover:bg-indigo-500'
                                            }`}
                                    >
                                        {isTestingMic ? 'Остановить' : 'Проверить'}
                                    </button>
                                </div>
                                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#1e1f22]">
                                    <div
                                        className="h-full bg-green-500 transition-all duration-75"
                                        style={{ width: `${micLevel}%` }}
                                    />
                                </div>
                            </div>

                            <div className="space-y-3 border-t border-gray-700 pt-4">
                                <h3 className="text-xs font-bold uppercase text-gray-400">Обработка голоса</h3>

                                <label className="flex cursor-pointer items-center justify-between">
                                    <span className="text-sm">Шумоподавление</span>
                                    <input
                                        type="checkbox"
                                        checked={noiseSuppression}
                                        onChange={(e) => setNoiseSuppression(e.target.checked)}
                                        className="h-4 w-4 accent-indigo-500"
                                    />
                                </label>

                                <label className="flex cursor-pointer items-center justify-between">
                                    <span className="text-sm">Эхоподавление</span>
                                    <input
                                        type="checkbox"
                                        checked={echoCancellation}
                                        onChange={(e) => setEchoCancellation(e.target.checked)}
                                        className="h-4 w-4 accent-indigo-500"
                                    />
                                </label>

                                <label className="flex cursor-pointer items-center justify-between">
                                    <span className="text-sm">Автоматическая регулировка усиления</span>
                                    <input
                                        type="checkbox"
                                        checked={autoGain}
                                        onChange={(e) => setAutoGain(e.target.checked)}
                                        className="h-4 w-4 accent-indigo-500"
                                    />
                                </label>
                            </div>
                        </div>
                    )}
                    {/* ВКЛАДКА 2: ПРОФИЛЬ И УВЕДОМЛЕНИЯ */}
                    {activeTab === 'profile' && (
                        <div className="space-y-6">
                            <h2 className="text-xl font-bold">Профиль и уведомления</h2>

                            <form onSubmit={handleSaveProfile} className="space-y-4 rounded-lg bg-[#2b2d31] p-4">
                                <div className="flex items-center gap-4">
                                    <img
                                        src={avatarUrl || 'https://dicebear.com' + (username || 'user')}
                                        alt="Аватар"
                                        className="h-14 w-14 rounded-full bg-[#1e1f22] object-cover"
                                    />
                                    <div className="flex-1">
                                        <label className="mb-1 block text-xs font-bold uppercase text-gray-400">Никнейм</label>
                                        <input
                                            type="text"
                                            value={username}
                                            onChange={(e) => setUsername(e.target.value)}
                                            className="w-full rounded bg-[#1e1f22] px-3 py-1.5 text-sm text-white outline-none focus:ring-2 focus:ring-indigo-500"
                                            placeholder="Твой ник"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="mb-1 block text-xs font-bold uppercase text-gray-400">Ссылка на аватар</label>
                                    <input
                                        type="url"
                                        value={avatarUrl}
                                        onChange={(e) => setAvatarUrl(e.target.value)}
                                        className="w-full rounded bg-[#1e1f22] px-3 py-1.5 text-sm text-white outline-none focus:ring-2 focus:ring-indigo-500"
                                        placeholder="https://..."
                                    />
                                </div>

                                <div className="flex items-center justify-between">
                                    <span className="text-xs text-green-400">{profileStatus}</span>
                                    <button
                                        type="submit"
                                        className="rounded bg-indigo-600 px-4 py-1.5 text-sm font-medium hover:bg-indigo-500"
                                    >
                                        Сохранить профиль
                                    </button>
                                </div>
                            </form>

                            <div className="space-y-4 border-t border-gray-700 pt-4">
                                <h3 className="text-xs font-bold uppercase text-gray-400">Звуки уведомлений</h3>

                                <div>
                                    <div className="mb-1 flex justify-between text-sm">
                                        <span>Громкость звуков</span>
                                        <span>{notifyVolume}%</span>
                                    </div>
                                    <input
                                        type="range"
                                        min="0"
                                        max="100"
                                        value={notifyVolume}
                                        onChange={(e) => setNotifyVolume(Number(e.target.value))}
                                        className="w-full accent-indigo-500"
                                    />
                                </div>

                                <label className="flex cursor-pointer items-center justify-between">
                                    <span className="text-sm">Звук входа и выхода из комнаты</span>
                                    <input
                                        type="checkbox"
                                        checked={soundJoinLeave}
                                        onChange={(e) => setSoundJoinLeave(e.target.checked)}
                                        className="h-4 w-4 accent-indigo-500"
                                    />
                                </label>

                                <button
                                    type="button"
                                    onClick={playTestSound}
                                    className="rounded bg-[#404249] px-3 py-1.5 text-xs font-medium hover:bg-[#4e5058]"
                                >
                                    Проверить звук уведомления
                                </button>
                            </div>
                        </div>
                    )}

                    {/* ВКЛАДКА 3: АДМИН-ПАНЕЛЬ */}
                    {activeTab === 'admin' && isOwner && (
                        <div className="space-y-6">
                            <div className="flex items-center justify-between">
                                <h2 className="text-xl font-bold text-red-400">Панель хозяина</h2>
                                <button
                                    onClick={fetchAdminData}
                                    className="rounded bg-[#404249] px-2.5 py-1 text-xs hover:bg-[#4e5058]"
                                >
                                    Обновить
                                </button>
                            </div>

                            {adminLoading ? (
                                <p className="text-sm text-gray-400">Загрузка данных из базы...</p>
                            ) : (
                                <>
                                    <div>
                                        <h3 className="mb-2 text-xs font-bold uppercase text-gray-400">
                                            Активные комнаты ({roomsList.length})
                                        </h3>
                                        <div className="space-y-2">
                                            {roomsList.map((room) => (
                                                <div
                                                    key={room.id}
                                                    className="flex items-center justify-between rounded bg-[#2b2d31] px-3 py-2 text-sm"
                                                >
                                                    <span>{room.name || 'Без названия'}</span>
                                                    <button
                                                        onClick={() => handleDeleteRoom(room.id)}
                                                        className="rounded bg-red-600/80 px-2.5 py-1 text-xs hover:bg-red-600"
                                                    >
                                                        Удалить
                                                    </button>
                                                </div>
                                            ))}
                                            {roomsList.length === 0 && <p className="text-xs text-gray-500">Комнат нет</p>}
                                        </div>
                                    </div>

                                    <div>
                                        <h3 className="mb-2 text-xs font-bold uppercase text-gray-400">
                                            Пользователи ({usersList.length})
                                        </h3>
                                        <div className="space-y-2">
                                            {usersList.map((u) => (
                                                <div
                                                    key={u.id}
                                                    className="flex items-center justify-between rounded bg-[#2b2d31] px-3 py-2 text-sm"
                                                >
                                                    <div>
                                                        <span className="font-medium">{u.username || u.email || u.id.slice(0, 8)}</span>
                                                        {u.is_banned && (
                                                            <span className="ml-2 rounded bg-red-500/20 px-1.5 py-0.5 text-xs text-red-400">
                                                                Бан
                                                            </span>
                                                        )}
                                                    </div>
                                                    {u.id !== user.id && (
                                                        <button
                                                            onClick={() => handleToggleBan(u)}
                                                            className={`rounded px-2.5 py-1 text-xs ${u.is_banned
                                                                    ? 'bg-green-600/80 hover:bg-green-600'
                                                                    : 'bg-red-600/80 hover:bg-red-600'
                                                                }`}
                                                        >
                                                            {u.is_banned ? 'Разбанить' : 'Забанить'}
                                                        </button>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
