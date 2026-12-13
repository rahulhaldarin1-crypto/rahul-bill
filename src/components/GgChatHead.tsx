import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { CustomerChatPeer } from '../types/business';
import { CustomerAvatar, GgVerifiedBlueTick } from './CustomerAvatar';

export interface GgFloatingChatHead {
  threadId: string;
  peer: CustomerChatPeer;
  senderName: string;
  senderAvatar?: string;
  previewText: string;
  unreadCount: number;
  updatedAtMs: number;
  kycVerified?: boolean;
}

interface GgChatHeadProps {
  heads: GgFloatingChatHead[];
  onOpenHead: (head: GgFloatingChatHead) => void;
  onDismissHead: (threadId: string) => void;
  onDismissAll: () => void;
}

const HEAD_SIZE = 56;
const EDGE_MARGIN = 12;
const DISMISS_RADIUS_PX = 68;

export const GgChatHead: React.FC<GgChatHeadProps> = ({
  heads,
  onOpenHead,
  onDismissHead,
  onDismissAll,
}) => {
  const [dockSide, setDockSide] = useState<'left' | 'right'>('right');
  const [posY, setPosY] = useState<number>(() =>
    typeof window !== 'undefined'
      ? Math.max(88, Math.min(window.innerHeight - 170, Math.round(window.innerHeight * 0.34)))
      : 220
  );
  const [dragCoords, setDragCoords] = useState<{ x: number; y: number } | null>(null);
  const [isOverDismissZone, setIsOverDismissZone] = useState(false);
  const [showPreviewPill, setShowPreviewPill] = useState(true);

  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
    head: GgFloatingChatHead;
  } | null>(null);

  const primaryHead = heads[0] || null;
  const primaryUpdatedMs = primaryHead?.updatedAtMs || 0;
  const primaryThreadId = primaryHead?.threadId || '';

  // Briefly reveal sender + message snippet whenever a new incoming message arrives
  useEffect(() => {
    if (!primaryThreadId) return undefined;
    setShowPreviewPill(true);
    const timer = window.setTimeout(() => {
      setShowPreviewPill(false);
    }, 4800);
    return () => window.clearTimeout(timer);
  }, [primaryThreadId, primaryUpdatedMs]);

  useEffect(() => {
    const clampY = () => {
      if (typeof window === 'undefined') return;
      setPosY((prev) =>
        Math.max(84, Math.min(window.innerHeight - 130, prev))
      );
    };
    window.addEventListener('resize', clampY);
    return () => window.removeEventListener('resize', clampY);
  }, []);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const ds = dragStateRef.current;
      if (!ds || e.pointerId !== ds.pointerId) return;
      const dx = e.clientX - ds.startX;
      const dy = e.clientY - ds.startY;
      if (!ds.moved && Math.hypot(dx, dy) > 6) {
        ds.moved = true;
        setShowPreviewPill(false);
      }
      if (!ds.moved) return;

      const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
      const nextX = Math.max(8, Math.min(vw - HEAD_SIZE - 8, ds.originX + dx));
      const nextY = Math.max(72, Math.min(vh - HEAD_SIZE - 72, ds.originY + dy));
      setDragCoords({ x: nextX, y: nextY });

      const centerX = nextX + HEAD_SIZE / 2;
      const centerY = nextY + HEAD_SIZE / 2;
      const targetX = vw / 2;
      const targetY = vh - 96;
      setIsOverDismissZone(
        Math.hypot(centerX - targetX, centerY - targetY) <= DISMISS_RADIUS_PX
      );
    };

    const handlePointerUp = (e: PointerEvent) => {
      const ds = dragStateRef.current;
      if (!ds || e.pointerId !== ds.pointerId) return;
      dragStateRef.current = null;

      if (!ds.moved) {
        setDragCoords(null);
        setIsOverDismissZone(false);
        onOpenHead(ds.head);
        return;
      }

      const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
      const dx = e.clientX - ds.startX;
      const dy = e.clientY - ds.startY;
      const finalX = Math.max(8, Math.min(vw - HEAD_SIZE - 8, ds.originX + dx));
      const finalY = Math.max(72, Math.min(vh - HEAD_SIZE - 80, ds.originY + dy));
      const centerX = finalX + HEAD_SIZE / 2;
      const centerY = finalY + HEAD_SIZE / 2;
      const overDismiss =
        Math.hypot(centerX - vw / 2, centerY - (vh - 96)) <= DISMISS_RADIUS_PX;

      setDragCoords(null);
      setIsOverDismissZone(false);

      if (overDismiss) {
        onDismissAll();
        return;
      }

      setDockSide(centerX < vw / 2 ? 'left' : 'right');
      setPosY(Math.max(84, Math.min(vh - 130, finalY)));
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [onDismissAll, onOpenHead]);

  if (heads.length === 0) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const dockedX = dockSide === 'left' ? EDGE_MARGIN : vw - HEAD_SIZE - EDGE_MARGIN;
  const activeX = dragCoords ? dragCoords.x : dockedX;
  const activeY = dragCoords ? dragCoords.y : posY;
  const isDragging = Boolean(dragCoords);

  return (
    <>
      {/* Floating Draggable Chat Heads Stack */}
      <div
        className={`fixed z-[95] select-none ${
          isDragging ? '' : 'transition-[left,top] duration-200 ease-out'
        }`}
        style={{ left: activeX, top: activeY }}
      >
        {/* Brief Message Preview Pill next to Primary Chat Head */}
        {!isDragging && showPreviewPill && primaryHead && (
          <div
            role="button"
            tabIndex={0}
            onClick={() => onOpenHead(primaryHead)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onOpenHead(primaryHead);
              }
            }}
            className={`absolute top-1/2 -translate-y-1/2 max-w-[210px] min-w-[140px] rounded-2xl border border-[#F3D1DF] bg-white/95 backdrop-blur-md px-3 py-2 shadow-lg cursor-pointer hover:bg-[#FFF7FA] transition-all ${
              dockSide === 'right' ? 'right-[64px]' : 'left-[64px]'
            }`}
          >
            <div className="flex items-center gap-1 text-xs font-bold text-[#111b21] truncate">
              <span className="truncate">{primaryHead.senderName}</span>
              {primaryHead.kycVerified && <GgVerifiedBlueTick size={12} />}
            </div>
            <p className="text-[11px] text-[#54656f] truncate mt-0.5">
              {primaryHead.previewText || 'New message'}
            </p>
          </div>
        )}

        <div className="flex flex-col items-center gap-2.5">
          {heads.slice(0, 3).map((head, index) => {
            const isPrimary = index === 0;
            return (
              <div key={head.threadId} className="relative group">
                <div
                  role="button"
                  tabIndex={0}
                  aria-label={`Open chat from ${head.senderName}`}
                  onPointerDown={(e) => {
                    if (!isPrimary) return;
                    dragStateRef.current = {
                      pointerId: e.pointerId,
                      startX: e.clientX,
                      startY: e.clientY,
                      originX: activeX,
                      originY: activeY,
                      moved: false,
                      head,
                    };
                  }}
                  onClick={() => {
                    if (!isPrimary) {
                      onOpenHead(head);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenHead(head);
                    }
                  }}
                  className={`relative w-14 h-14 rounded-full bg-white p-0.5 shadow-[0_10px_28px_rgba(236,90,135,0.34)] ring-2 ring-white cursor-grab active:cursor-grabbing touch-none transition-transform ${
                    isDragging && isPrimary ? 'scale-105' : 'hover:scale-105'
                  }`}
                >
                  <CustomerAvatar
                    photoDataUrl={head.senderAvatar}
                    name={head.senderName}
                    size={52}
                  />
                  {head.unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1 rounded-full bg-[#E11D48] border-2 border-white text-white text-[10px] font-mono-num font-extrabold flex items-center justify-center shadow-xs">
                      {head.unreadCount > 99 ? '99+' : head.unreadCount}
                    </span>
                  )}
                </div>

                {/* Small Dismiss Button */}
                {!isDragging && (
                  <button
                    type="button"
                    aria-label={`Dismiss ${head.senderName} chat head`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDismissHead(head.threadId);
                    }}
                    className="absolute -top-1 -left-1 w-5 h-5 rounded-full bg-[#111b21]/80 hover:bg-[#111b21] text-white border border-white flex items-center justify-center shadow-xs cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Center Drag-to-Dismiss Target */}
      {isDragging && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[94] pointer-events-none">
          <div
            className={`w-14 h-14 rounded-full border-2 flex items-center justify-center transition-all shadow-lg ${
              isOverDismissZone
                ? 'scale-115 bg-[#E11D48] border-white text-white'
                : 'bg-[#111b21]/75 border-white/80 text-white'
            }`}
          >
            <X className="w-6 h-6" />
          </div>
        </div>
      )}
    </>
  );
};
