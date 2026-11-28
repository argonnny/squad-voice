import React from 'react';
import { Hash, Plus, LogOut, Flame, X, Lock, Shield, Trash2, MessageSquare, Settings } from 'lucide-react';

export default function Sidebar({
    rooms,
    dmRooms,
    activeRoom,
    onOpenAdminModal,
    onOpenSettings,
    onDeleteRoom,
    onSelectRoom,
    onOpenCreateModal,
    onStartDm,
    onOpenAdminModal,
    onDeleteRoom,
    profile,
    onLogout,
    isOpen,
    onClose,
    getDmPartnerName,
}) {
    return (
        <>
            {isOpen && (
                <div onClick={onClose} className="fixed inset-0 bg-black/60 z-30 md:hidden" />
            )}

            <div
                className={`fixed md:static inset-y-0 left-0 z-40 w-64 md:w-60 bg-[#2b2d31] flex flex-col justify-between border-r border-[#1e1f22] transition-transform duration-200 ${isOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
                    }`}
            >
                <div className="p-3 overflow-y-auto space-y-5">
                    <div className="flex items-center justify-between font-extrabold text-white px-2 py-2 border-b border-[#1e1f22]">
                        <div className="flex items-center gap-2">
                            <Flame className="w-5 h-5 text-indigo-500" />
                            <span>SQUAD HUB</span>
                        </div>
                        <button onClick={onClose} className="md:hidden text-gray-400 p-1">
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    {profile.is_admin && (
                        <button
                            type="button"
                            onClick={() => {
                                onOpenAdminModal();
                                onClose();
                            }}
                            className="w-full bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-300 text-xs font-bold py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer"
                        >
                            <Shield className="w-4 h-4" /> Админ-панель
                        </button>
                    )}

                    {/* Блок Личных сообщений */}
                    <div>
                        <div className="flex items-center justify-between px-2 mb-1.5">
                            <span className="text-xs font-bold uppercase text-gray-400">Личные сообщения</span>
                            <button
                                type="button"
                                onClick={onStartDm}
                                title="Написать в ЛС"
                                className="text-gray-400 hover:text-white hover:bg-[#35373c] p-1 rounded transition cursor-pointer"
                            >
                                <Plus className="w-4 h-4" />
                            </button>
                        </div>
                        <div className="space-y-1">
                            {dmRooms.length === 0 && (
                                <div className="text-[11px] text-gray-500 px-2">Нажми +, чтобы написать другу</div>
                            )}
                            {dmRooms.map((dm) => {
                                const partner = getDmPartnerName(dm);
                                return (
                                    <div
                                        key={dm.id}
                                        onClick={() => {
                                            onSelectRoom(dm);
                                            onClose();
                                        }}
                                        className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-sm font-medium transition cursor-pointer ${activeRoom?.id === dm.id ? 'bg-[#404249] text-white' : 'text-gray-400 hover:bg-[#35373c]'
                                            }`}
                                    >
                                        <div className="flex items-center gap-2 min-w-0">
                                            <MessageSquare className="w-4 h-4 text-emerald-400 shrink-0" />
                                            <span className="truncate">{partner}</span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Блок Комнат */}
                    <div>
                        <div className="flex items-center justify-between px-2 mb-1.5">
                            <span className="text-xs font-bold uppercase text-gray-400">Мои комнаты</span>
                            <button
                                type="button"
                                onClick={onOpenCreateModal}
                                title="Создать комнату"
                                className="text-gray-400 hover:text-white hover:bg-[#35373c] p-1 rounded transition cursor-pointer"
                            >
                                <Plus className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="space-y-1">
                            {rooms.map((r) => {
                                const canDelete = profile.is_admin || r.created_by === profile.id;
                                return (
                                    <div
                                        key={r.id}
                                        onClick={() => {
                                            onSelectRoom(r);
                                            onClose();
                                        }}
                                        className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-sm font-medium transition cursor-pointer ${activeRoom?.id === r.id ? 'bg-[#404249] text-white' : 'text-gray-400 hover:bg-[#35373c]'
                                            }`}
                                    >
                                        <div className="flex items-center gap-2 min-w-0">
                                            <Hash className="w-4 h-4 shrink-0" />
                                            <span className="truncate">{r.name}</span>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0 ml-1">
                                            {r.password && <Lock className="w-3.5 h-3.5 text-amber-400" />}
                                            {canDelete && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        onDeleteRoom(r.id);
                                                    }}
                                                    title="Удалить комнату"
                                                    className="text-gray-500 hover:text-red-400 p-0.5 transition cursor-pointer"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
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
                    <div className="flex items-center gap-1">
                        <button
                            type="button"
                            onClick={() => {
                                onOpenSettings();
                                onClose();
                            }}
                            title="Настройки"
                            className="p-2 rounded-md hover:bg-[#35373c] text-gray-400 hover:text-white transition cursor-pointer"
                        >
                            <Settings className="w-4 h-4" />
                        </button>
                        <button
                            onClick={onLogout}
                            title="Экстренный выход"
                            className="p-2 rounded-md hover:bg-red-500/20 text-gray-400 hover:text-red-400 transition cursor-pointer"
                        >
                            <LogOut className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </div>
        </>
    );
}
