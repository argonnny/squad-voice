import React, { useState, useEffect, useRef } from 'react';
import { supabase } from './supabaseClient';
import AuthScreen from './AuthScreen';
import VoicePanel from './VoicePanel';
import Sidebar from './Sidebar';
import CreateRoomModal from './CreateRoomModal';
import AdminModal from './AdminModal';
import { Hash, Send, Menu, Lock, UserPlus, Ban } from 'lucide-react';

export default function App() {
    const [user, setUser] = useState(null);
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);

    const [allRooms, setAllRooms] = useState([]);
    const [activeRoom, setActiveRoom] = useState(null);
    const [unlockedRooms, setUnlockedRooms] = useState({});
    const [messages, setMessages] = useState([]);
    const [msgText, setMsgText] = useState('');
    const [voiceUsers, setVoiceUsers] = useState([]);
    const [channel, setChannel] = useState(null);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [createModalOpen, setCreateModalOpen] = useState(false);
    const [adminModalOpen, setAdminModalOpen] = useState(false);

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
            .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms' }, () => {
                fetchRooms();
            })
            .subscribe();

        return () => supabase.removeChannel(roomsSub);
    }, []);

    const fetchRooms = async () => {
        const { data: rms } = await supabase.from('rooms').select('*').order('created_at', { ascending: true });
        if (rms) setAllRooms(rms);
        return rms || [];
    };

    const loadData = async (userId) => {
        const { data: prof } = await supabase.from('profiles').select('*').eq('id', userId).single();
        if (prof) setProfile(prof);

        const rms = await fetchRooms();
        if (rms.length > 0 && prof) {
            const visible = getVisibleRooms(rms, prof);
            const firstOpen = visible.find((r) => !r.password) || visible;
            setActiveRoom((prev) => prev || firstOpen);
        }
        setLoading(false);
    };

    const getVisibleRooms = (roomsList, prof) => {
        if (!prof) return [];
        if (prof.is_admin) return roomsList;
        const myNick = prof.username.toLowerCase();
        return roomsList.filter((r) => {
            if (!r.created_by) return true;
            if (r.created_by === prof.id) return true;
            const invited = (r.invited_users || []).map((n) => n.toLowerCase());
            return invited.includes(myNick);
        });
    };

    const visibleRooms = getVisibleRooms(allRooms, profile);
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
        if (room.password && !unlockedRooms[room.id] && !profile.is_admin && room.created_by !== profile.id) {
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
            .insert([{ name, password, created_by: profile.id, invited_users: [] }])
            .select()
            .single();

        if (error) {
            alert('Ошибка создания: ' + error.message);
            return;
        }
        if (data) {
            setAllRooms((prev) => (prev.some((r) => r.id === data.id) ? prev : [...prev, data]));
            setActiveRoom(data);
        }
    };

    const handleDeleteRoom = async (roomId) => {
        if (!confirm('Точно удалить эту комнату?')) return;
        await supabase.from('rooms').delete().eq('id', roomId);
        const updated = allRooms.filter((r) => r.id !== roomId);
        setAllRooms(updated);
        if (activeRoom?.id === roomId) {
            const next = getVisibleRooms(updated, profile) || null;
            setActiveRoom(next);
        }
    };

    const handleInviteUser = async () => {
        if (!activeRoom) return;
        const nick = prompt('Введи игровой ник друга, чтобы открыть ему доступ в эту комнату:');
        if (!nick || !nick.trim()) return;
        const clean = nick.trim();
        const currentList = activeRoom.invited_users || [];
        if (currentList.some((n) => n.toLowerCase() === clean.toLowerCase())) {
            alert('Этот игрок уже приглашен!');
            return;
        }
        const updatedList = [...currentList, clean];
        const { error } = await supabase
            .from('rooms')
            .update({ invited_users: updatedList })
            .eq('id', activeRoom.id);

        if (!error) {
            setActiveRoom({ ...activeRoom, invited_users: updatedList });
            setAllRooms((prev) => prev.map((r) => (r.id === activeRoom.id ? { ...r, invited_users: updatedList } : r)));
            alert(`Игрок ${clean} добавлен в комнату!`);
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

    if (profile.is_banned && !profile.is_admin) {
        return (
            <div className="min-h-screen bg-[#111214] text-red-400 flex flex-col items-center justify-center p-4 text-center">
                <Ban className="w-12 h-12 mb-3" />
                <h1 className="text-xl font-bold text-white mb-1">Доступ заблокирован</h1>
                <p className="text-sm text-gray-400 mb-4">Администратор ограничил тебе вход на этот сервер.</p>
                <button onClick={handlePanicLogout} className="bg-[#2b2d31] text-white px-4 py-2 rounded-lg text-sm">Выйти</button>
            </div>
        );
    }

    const canManageRoom = activeRoom && (profile.is_admin || activeRoom.created_by === profile.id);

    return (
        <div className="h-[100dvh] bg-[#313338] text-gray-100 flex overflow-hidden select-none relative">
            <CreateRoomModal isOpen={createModalOpen} onClose={() => setCreateModalOpen(false)} onCreate={handleCreateRoom} />
            {profile.is_admin && (
                <AdminModal
                    isOpen={adminModalOpen}
                    onClose={() => setAdminModalOpen(false)}
                    rooms={allRooms}
                    onDeleteRoom={handleDeleteRoom}
                />
            )}

            <Sidebar
                rooms={visibleRooms}
                activeRoom={activeRoom}
                onSelectRoom={handleSelectRoom}
                onOpenCreateModal={() => setCreateModalOpen(true)}
                onOpenAdminModal={() => setAdminModalOpen(true)}
                onDeleteRoom={handleDeleteRoom}
                profile={profile}
                onLogout={handlePanicLogout}
                isOpen={mobileMenuOpen}
                onClose={() => setMobileMenuOpen(false)}
            />

            <div className="flex-1 flex flex-col min-w-0">
                <div className="h-12 px-3 md:px-5 border-b border-[#26272d] flex items-center justify-between font-bold text-white shrink-0">
                    <div className="flex items-center min-w-0">
                        <button onClick={() => setMobileMenuOpen(true)} className="md:hidden mr-2 p-1.5 rounded-md hover:bg-[#383a40]">
                            <Menu className="w-5 h-5" />
                        </button>
                        <Hash className="w-5 h-5 text-gray-400 mr-1 shrink-0" />
                        <span className="truncate">{activeRoom?.name || 'Нет доступных комнат'}</span>
                        {activeRoom?.password && <Lock className="w-4 h-4 text-amber-400 ml-2 shrink-0" />}
                    </div>

                    {canManageRoom && activeRoom?.created_by && (
                        <button
                            type="button"
                            onClick={handleInviteUser}
                            className="bg-[#383a40] hover:bg-indigo-600 text-xs font-semibold px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 transition cursor-pointer shrink-0"
                        >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Пригласить</span>
                        </button>
                    )}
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