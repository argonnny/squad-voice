import React from 'react';
import { X, Users, UserMinus, Crown } from 'lucide-react';

export default function MembersModal({ isOpen, onClose, room, creatorName, canManage, onRemoveMember }) {
    if (!isOpen || !room) return null;

    const invited = room.invited_users || [];

    return (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <div className="w-full max-w-sm bg-[#2b2d31] rounded-xl p-5 border border-[#1e1f22] shadow-2xl">
                <div className="flex items-center justify-between pb-3 border-b border-[#1e1f22]">
                    <div className="flex items-center gap-2 font-bold text-white text-sm">
                        <Users className="w-4 h-4 text-indigo-400" />
                        <span>Участники: {room.name}</span>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-white cursor-pointer">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="py-3 space-y-2 max-h-72 overflow-y-auto">
                    {!room.created_by ? (
                        <div className="text-xs text-gray-400 text-center py-4">
                            Это общая комната — она видна всем игрокам сквада.
                        </div>
                    ) : (
                        <>
                            <div className="bg-[#1e1f22] px-3 py-2 rounded-lg flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Crown className="w-4 h-4 text-amber-400" />
                                    <span className="text-sm font-bold text-white">{creatorName || 'Создатель'}</span>
                                </div>
                                <span className="text-[10px] text-amber-400 uppercase font-bold">Хост</span>
                            </div>

                            {invited.length === 0 ? (
                                <div className="text-xs text-gray-500 text-center py-2">
                                    Пока никого не пригласили
                                </div>
                            ) : (
                                invited.map((nick) => (
                                    <div key={nick} className="bg-[#1e1f22] px-3 py-2 rounded-lg flex items-center justify-between">
                                        <span className="text-sm text-gray-200">{nick}</span>
                                        {canManage && !room.is_dm && (
                                            <button
                                                type="button"
                                                onClick={() => onRemoveMember(nick)}
                                                title="Исключить из комнаты"
                                                className="text-gray-500 hover:text-red-400 p-1 cursor-pointer"
                                            >
                                                <UserMinus className="w-4 h-4" />
                                            </button>
                                        )}
                                    </div>
                                ))
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
