import React, { useState, useEffect, useRef } from 'react';
import { supabase } from './supabaseClient';
import AuthScreen from './AuthScreen';
import VoicePanel from './VoicePanel';
import Sidebar from './Sidebar';
import CreateRoomModal from './CreateRoomModal';
import { Hash, Send, Menu, Lock } from 'lucide-react';

export default function App() {
    const [user, setUser] = useState(null);
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);

    const [rooms, setRooms] = useState([]);
    const [activeRoom, setActiveRoom] = useState(null);
    const [unlockedRooms, setUnlockedRooms] = useState({});
    const [messages, setMessages] = useState([]);
    const [msgText, setMsgText] = useState('');
    const [voiceUsers, setVoiceUsers] = useState([]);
    const [channel, setChannel] = useState(null);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [createModalOpen, setCreateModalOpen] = useState(false);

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

        return () => supabase.removeChannel(roomsSub);
    }, []);

    const loadData = async (userId) => {
        const { data: prof } = await supabase.from('profiles').select('*').eq('id', userId).single();
        if (prof) setProfile(prof);

        const { data: rms } = await supabase.from('rooms').select('*').order('created_at', { ascending: true });
        if (rms && rms.length > 0) {
            setRooms(rms);
            const firstOpen = rms.find((r) => !r.password) || rms;
            setActiveRoom((prev) => prev || firstOpen);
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
                    setMessages((prev) => (prev.some((m) => m.id === payload.new.id) ? prev : [...prev, payload.new]));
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

    const handleSelectRoom = (room) => {
        if (room.password && !unlockedRooms[room.id]) {
            const entered = prompt(`Комната "${room.name}" закрыта. Введи пароль:`);
            if (entered !== room.password) {
                if (entered !== null) alert('Неверный пароль!');
                return;
            }
            setUnlockedRooms((prev) => ({ ...prev, [room.id]: true }));
        }
        setActiveRoom(room);
    };

    const handleCreateRoom = async ({ name, password }) => {
        const { data, error } = await supabase
            .from('rooms')
            .insert([{ name, password }])
            .select()
            .single();

        if (error) {
            alert('Ошибка создания комнаты: ' + error.message);
            return;
        }
        if (data) {
            setRooms((prev) => (prev.some((r) => r.id === data.id) ? prev : [...prev, data]));
            if (data.password) {
                setUnlockedRooms((prev) => ({ ...prev, [data.id]: true }));
            }
            setActiveRoom(data);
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
            setMessages((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data]));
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
        return <div className="min-h-screen bg-[#111214] text-indigo-400 flex items-center justify-center font-bold">Загрузка...</div>;
    }

    if (!user || !profile) {
        return <AuthScreen onSuccess={(u) => { setUser(u); loadData(u.id); }} />;
    }

    return (
        <div className="h-[100dvh] bg-[#313338] text-gray-100 flex overflow-hidden select-none relative">
            <CreateRoomModal
                isOpen={createModalOpen}
                onClose={() => setCreateModalOpen(false)}
                onCreate={handleCreateRoom}
            />

            <Sidebar
                rooms={rooms}
                activeRoom={activeRoom}
                onSelectRoom={handleSelectRoom}
                onOpenCreateModal={() => setCreateModalOpen(true)}
                profile={profile}
                onLogout={handlePanicLogout}
                isOpen={mobileMenuOpen}
                onClose={() => setMobileMenuOpen(false)}
            />

            <div className="flex-1 flex flex-col min-w-0">
                <div className="h-12 px-3 md:px-5 border-b border-[#26272d] flex items-center font-bold text-white shrink-0">
                    <button onClick={() => setMobileMenuOpen(true)} className="md:hidden mr-2 p-1.5 rounded-md hover:bg-[#383a40]">
                        <Menu className="w-5 h-5" />
                    </button>
                    <Hash className="w-5 h-5 text-gray-400 mr-1 shrink-0" />
                    <span className="truncate">{activeRoom?.name}</span>
                    {activeRoom?.password && <Lock className="w-4 h-4 text-amber-400 ml-2 shrink-0" />}
                </div>

                <VoicePanel profile={profile} channel={channel} voiceUsers={voiceUsers} />

                <div className="flex-1 overflow-y-auto p-3 md:p-5 space-y-3 select-text">
                    {messages.map((m) => (
                        <div key={m.id} className="flex items-start gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center font-bold text-xs shrink-0">
                                {m.sender_name ? m.sender_name.charAt(0).toUpperCase() : '?'}
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="flex items-baseline gap-2">
                                    <span className="font-bold text-sm text-white truncate">{m.sender_name}</span>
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

                <form onSubmit={handleSendMessage} className="p-2.5 md:p-4 shrink-0">
                    <div className="flex items-center bg-[#383a40] rounded-xl px-3.5 py-2.5">
                        <input
                            type="text"
                            placeholder={`Написать в #${activeRoom?.name || 'чат'}...`}
                            value={msgText}
                            onChange={(e) => setMsgText(e.target.value)}
                            className="flex-1 bg-transparent text-base md:text-sm text-white focus:outline-none min-w-0"
                        />
                        <button type="submit" className="text-gray-400 hover:text-indigo-400 ml-2 p-1 cursor-pointer">
                            <Send className="w-5 h-5" />
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
