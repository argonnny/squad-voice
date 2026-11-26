import React, { useState, useEffect, useRef } from 'react';
import { supabase } from './supabaseClient';
import AuthScreen from './AuthScreen';
import VoicePanel from './VoicePanel';
import { Hash, Plus, Send, LogOut, Flame } from 'lucide-react';

export default function App() {
    const [user, setUser] = useState(null);
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);

    const [rooms, setRooms] = useState([]);
    const [activeRoom, setActiveRoom] = useState(null);
    const [newRoomName, setNewRoomName] = useState('');
    const [messages, setMessages] = useState([]);
    const [msgText, setMsgText] = useState('');
    const [voiceUsers, setVoiceUsers] = useState([]);
    const [channel, setChannel] = useState(null);

    const chatEndRef = useRef(null);

    useEffect(() => {
        supabase.auth.getSession().then(({ data: { session } }) => {
            if (session?.user) {
                setUser(session.user);
                loadData(session.user.id);
            } else {
                setLoading(false);
            }
        });
    }, []);

    useEffect(() => {
        const roomsSub = supabase
            .channel('public-rooms')
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'rooms' }, (payload) => {
                setRooms((prev) => (prev.some((r) => r.id === payload.new.id) ? prev : [...prev, payload.new]));
            })
            .subscribe();

        return () => {
            supabase.removeChannel(roomsSub);
        };
    }, []);

    const loadData = async (userId) => {
        const { data: prof } = await supabase.from('profiles').select('*').eq('id', userId).single();
        if (prof) setProfile(prof);

        const { data: rms } = await supabase.from('rooms').select('*').order('created_at', { ascending: true });
        if (rms && rms.length > 0) {
            setRooms(rms);
            setActiveRoom((prev) => prev || rms[0]);
        }
        setLoading(false);
    };

    useEffect(() => {
        if (!activeRoom || !profile) return;

        supabase
            .from('messages')
            .select('*')
            .eq('room_id', activeRoom.id)
            .order('created_at', { ascending: true })
            .then(({ data }) => {
                if (data) setMessages(data);
            });

        const roomChannel = supabase.channel(`room-${activeRoom.id}`, {
            config: { presence: { key: profile.id } },
        });

        roomChannel
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'messages', filter: `room_id=eq.${activeRoom.id}` },
                (payload) => {
                    setMessages((prev) => {
                        if (prev.some((m) => m.id === payload.new.id)) return prev;
                        return [...prev, payload.new];
                    });
                }
            )
            .on('presence', { event: 'sync' }, () => {
                const state = roomChannel.presenceState();
                const active = [];
                Object.values(state).forEach((list) => {
                    list.forEach((p) => { if (p.inVoice) active.push(p); });
                });
                setVoiceUsers(active);
            })
            .subscribe();

        setChannel(roomChannel);

        return () => {
            supabase.removeChannel(roomChannel);
            setChannel(null);
        };
    }, [activeRoom, profile]);

    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const handleCreateRoom = async () => {
        const title = newRoomName.trim();
        if (!title) {
            alert('Сначала введи название комнаты!');
            return;
        }

        const { data, error } = await supabase
            .from('rooms')
            .insert([{ name: title }])
            .select()
            .single();

        if (error) {
            alert('Ошибка базы: ' + error.message);
            return;
        }

        if (data) {
            setRooms((prev) => (prev.some((r) => r.id === data.id) ? prev : [...prev, data]));
            setActiveRoom(data);
            setNewRoomName('');
        }
    };

    const handleSendMessage = async (e) => {
        e.preventDefault();
        if (!msgText.trim() || !activeRoom || !profile) return;
        const text = msgText.trim();
        setMsgText('');

        const { data } = await supabase
            .from('messages')
            .insert([{ room_id: activeRoom.id, sender_id: profile.id, sender_name: profile.username, content: text }])
            .select()
            .single();

        if (data) {
            setMessages((prev) => {
                if (prev.some((m) => m.id === data.id)) return prev;
                return [...prev, data];
            });
        }
    };

    const handlePanicLogout = async () => {
        await supabase.auth.signOut();
        localStorage.clear();
        sessionStorage.clear();
        setUser(null);
        setProfile(null);
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-[#111214] text-indigo-400 flex items-center justify-center font-bold">
                Загрузка...
            </div>
        );
    }

    if (!user || !profile) {
        return (
            <AuthScreen
                onSuccess={(u) => {
                    setUser(u);
                    loadData(u.id);
                }}
            />
        );
    }

    return (
        <div className="h-screen bg-[#313338] text-gray-100 flex overflow-hidden select-none">
            <div className="w-60 bg-[#2b2d31] flex flex-col justify-between border-r border-[#1e1f22]">
                <div className="p-3">
                    <div className="flex items-center gap-2 font-extrabold text-white px-2 py-2 mb-3 border-b border-[#1e1f22]">
                        <Flame className="w-5 h-5 text-indigo-500" />
                        <span>SQUAD HUB</span>
                    </div>

                    <div className="text-xs font-bold uppercase text-gray-400 px-2 mb-2">Комнаты</div>
                    <div className="space-y-1">
                        {rooms.map((r) => (
                            <button
                                key={r.id}
                                onClick={() => setActiveRoom(r)}
                                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-md text-sm font-medium transition cursor-pointer ${activeRoom?.id === r.id ? 'bg-[#404249] text-white' : 'text-gray-400 hover:bg-[#35373c]'
                                    }`}
                            >
                                <Hash className="w-4 h-4 shrink-0" />
                                <span className="truncate">{r.name}</span>
                            </button>
                        ))}
                    </div>

                    <div className="mt-4 flex gap-1">
                        <input
                            type="text"
                            placeholder="Новая комната..."
                            value={newRoomName}
                            onChange={(e) => setNewRoomName(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleCreateRoom()}
                            className="w-full bg-[#1e1f22] text-xs text-white px-2.5 py-2 rounded-md focus:outline-none"
                        />
                        <button
                            type="button"
                            onClick={handleCreateRoom}
                            className="bg-[#1e1f22] hover:bg-indigo-600 p-2 rounded-md cursor-pointer"
                        >
                            <Plus className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                <div className="bg-[#232428] p-3 flex items-center justify-between border-t border-[#1e1f22]">
                    <div className="flex items-center gap-2 min-w-0">
                        <div
                            className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm text-white shrink-0"
                            style={{ backgroundColor: profile.avatar_color }}
                        >
                            {profile.username ? profile.username.charAt(0).toUpperCase() : '?'}
                        </div>
                        <span className="text-sm font-bold text-white truncate">{profile.username}</span>
                    </div>
                    <button
                        onClick={handlePanicLogout}
                        title="Экстренный выход"
                        className="p-2 rounded-md hover:bg-red-500/20 text-gray-400 hover:text-red-400 transition cursor-pointer"
                    >
                        <LogOut className="w-4 h-4" />
                    </button>
                </div>
            </div>

            <div className="flex-1 flex flex-col">
                <div className="h-12 px-5 border-b border-[#26272d] flex items-center font-bold text-white">
                    <Hash className="w-5 h-5 text-gray-400 mr-1.5" />
                    {activeRoom?.name}
                </div>

                <VoicePanel profile={profile} channel={channel} voiceUsers={voiceUsers} />

                <div className="flex-1 overflow-y-auto p-5 space-y-3 select-text">
                    {messages.map((m) => (
                        <div key={m.id} className="flex items-start gap-3">
                            <div className="w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center font-bold text-xs shrink-0">
                                {m.sender_name ? m.sender_name.charAt(0).toUpperCase() : '?'}
                            </div>
                            <div>
                                <div className="flex items-baseline gap-2">
                                    <span className="font-bold text-sm text-white">{m.sender_name}</span>
                                    <span className="text-[11px] text-gray-400">
                                        {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                </div>
                                <p className="text-gray-200 text-sm break-words">{m.content}</p>
                            </div>
                        </div>
                    ))}
                    <div ref={chatEndRef} />
                </div>

                <form onSubmit={handleSendMessage} className="p-4">
                    <div className="flex items-center bg-[#383a40] rounded-xl px-4 py-2.5">
                        <input
                            type="text"
                            placeholder={`Написать в #${activeRoom?.name || 'чат'}...`}
                            value={msgText}
                            onChange={(e) => setMsgText(e.target.value)}
                            className="flex-1 bg-transparent text-sm text-white focus:outline-none"
                        />
                        <button type="submit" className="text-gray-400 hover:text-indigo-400 ml-2 cursor-pointer">
                            <Send className="w-5 h-5" />
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
