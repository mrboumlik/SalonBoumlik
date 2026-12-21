import React from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  Clock,
  Edit3,
  Lock,
  Trash2,
  X,
} from 'lucide-react';
import {
  CaisseEntry,
  CaisseEntryChangeRequest,
  CaisseEntryType,
  RosterMemberAccount,
} from '../types';
import { getCaisseBarberMeta } from '../utils/caisseStore';
import { formatDateDMY, formatTimeHM, useTimeFormatMode } from '../utils/dateFormat';
import { ModalPortal } from './ModalPortal';

interface CaissePendingRequestsModalProps {
  isOpen: boolean;
  onClose: () => void;
  pendingRequests: CaisseEntryChangeRequest[];
  entries: CaisseEntry[];
  roster: RosterMemberAccount[];
  busyRequestId: string | null;
  requiresHassanPin?: boolean;
  onApprove: (req: CaisseEntryChangeRequest) => void;
  onReject: (req: CaisseEntryChangeRequest) => void;
}

function getEntryTypeLabelAr(type: CaisseEntryType): string {
  switch (type) {
    case 'income':
      return 'مدخول';
    case 'expense':
      return 'سحب / مصروف';
    case 'client_deposit':
      return 'إيداع / تسبيق زبون';
    case 'credit_repayment':
      return 'خلاص كريدي';
    case 'float_adjustment':
      return 'إضافة صرف';
    case 'float_return':
      return 'إرجاع صرف';
    case 'barber_balance_return':
      return 'فلوسو في المجر';
    case 'barber_adjustment':
      return 'تسوية حساب';
    default:
      return 'عملية';
  }
}

export const CaissePendingRequestsModal: React.FC<CaissePendingRequestsModalProps> = ({
  isOpen,
  onClose,
  pendingRequests,
  entries,
  roster,
  busyRequestId,
  requiresHassanPin = false,
  onApprove,
  onReject,
}) => {
  useTimeFormatMode();
  if (!isOpen) return null;

  return (
    <ModalPortal>
      <div
        dir="rtl"
        className="fixed inset-0 z-[115] flex items-center justify-center p-3 sm:p-4 sb-modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="caisse-pending-requests-title"
        onClick={() => {
          if (!busyRequestId) onClose();
        }}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-[#141720] border-2 border-amber-400 dark:border-amber-500/50 shadow-2xl text-xs overflow-hidden"
        >
          {/* Header */}
          <div className="p-3.5 sm:p-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 bg-amber-50/70 dark:bg-amber-950/25 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-500/40 flex items-center justify-center text-amber-700 dark:text-amber-300 shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3
                  id="caisse-pending-requests-title"
                  className="text-sm sm:text-base font-black text-zinc-900 dark:text-white flex items-center gap-2 flex-wrap"
                >
                  <span>طلبات التعديل والحذف والتحويل</span>
                  <span className="px-2 py-0.5 rounded-md bg-amber-600 text-white font-mono text-[11px] font-black tabular-nums">
                    {pendingRequests.length}
                  </span>
                </h3>
                <p className="text-[11px] text-zinc-600 dark:text-zinc-400 truncate">
                  مراجعة الطلبات المعلقة من الحلاقين أو لاكيس — موافقة أو رفض حسن
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={Boolean(busyRequestId)}
              onClick={onClose}
              aria-label="إغلاق"
              className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer shrink-0 disabled:opacity-50"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* PIN Notice inside Caisse when Hassan PIN is not yet unlocked */}
          {requiresHassanPin && pendingRequests.length > 0 && (
            <div className="px-4 py-2 bg-amber-50 dark:bg-amber-500/10 border-b border-amber-200 dark:border-amber-500/30 text-[11px] font-bold text-amber-900 dark:text-amber-200 flex items-center gap-2 shrink-0">
              <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                الموافقة أو الرفض من لاكيس يتطلب إدخال رمز حسن (PIN) لتأكيد العملية.
              </span>
            </div>
          )}

          {/* Body */}
          <div className="p-3.5 sm:p-4 overflow-y-auto space-y-2.5 flex-1">
            {pendingRequests.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-2">
                <div className="w-11 h-11 mx-auto rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                  <Check className="w-5 h-5" />
                </div>
                <div className="font-black text-sm text-zinc-900 dark:text-white">
                  لا توجد طلبات تعديل معلقة حالياً
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  جميع طلبات التعديل والحذف والتحويل تمت معالجتها.
                </p>
              </div>
            ) : (
              pendingRequests.map((req) => {
                const bMeta = getCaisseBarberMeta(req.barberId, roster);
                const isTransfer = Boolean(
                  req.requestKind === 'edit' &&
                    req.proposedBarberId &&
                    req.proposedBarberId !== req.barberId
                );
                const targetMeta = isTransfer && req.proposedBarberId
                  ? getCaisseBarberMeta(req.proposedBarberId, roster)
                  : null;
                const matchedEntry = entries.find((e) => e.id === req.entryId);
                const isBusy = busyRequestId === req.id;
                const reqTimeLabel = formatTimeHM(req.createdAt);
                const reqDateLabel = formatDateDMY(req.createdAt || req.entryDate);

                return (
                  <div
                    key={req.id}
                    className="p-3 sm:p-3.5 rounded-xl bg-stone-50 dark:bg-zinc-900/80 border border-amber-200 dark:border-amber-500/35 space-y-2.5"
                  >
                    {/* Top meta row: action kind + barber name + timestamp */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10.5px] font-black border inline-flex items-center gap-1 ${
                            req.requestKind === 'delete'
                              ? 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/35'
                              : isTransfer
                              ? 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/35'
                              : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/35'
                          }`}
                        >
                          {req.requestKind === 'delete' ? (
                            <Trash2 className="w-3 h-3" />
                          ) : isTransfer ? (
                            <ArrowRightLeft className="w-3 h-3" />
                          ) : (
                            <Edit3 className="w-3 h-3" />
                          )}
                          <span>
                            {req.requestKind === 'delete'
                              ? 'طلب حذف'
                              : isTransfer
                              ? 'طلب تحويل'
                              : 'طلب تعديل'}
                          </span>
                        </span>

                        <span className="font-black text-zinc-900 dark:text-white text-xs sm:text-[13px]">
                          {bMeta.arName}
                        </span>

                        <span className="text-[10.5px] text-zinc-500 dark:text-zinc-400">
                          · بواسطة: <strong className="text-zinc-700 dark:text-zinc-200">{req.requestedByName}</strong>
                        </span>
                      </div>

                      <div className="flex items-center gap-1 text-[10.5px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span>{reqDateLabel}</span>
                        {reqTimeLabel && <span>· {reqTimeLabel}</span>}
                      </div>
                    </div>

                    {/* Original Operation Box */}
                    <div className="p-2.5 rounded-lg bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 space-y-1 text-[11px]">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-zinc-500 dark:text-zinc-400 font-semibold">
                          العملية الأصلية ({getEntryTypeLabelAr(req.originalType)} · {formatDateDMY(req.entryDate)}):
                        </span>
                        <span dir="ltr" className="font-mono font-black text-zinc-900 dark:text-white">
                          {req.originalAmountMAD} MAD
                        </span>
                      </div>
                      {(matchedEntry?.clientName || req.originalNote || matchedEntry?.note) && (
                        <div className="text-zinc-600 dark:text-zinc-300">
                          {matchedEntry?.clientName ? `الزبون: ${matchedEntry.clientName} · ` : ''}
                          {req.originalNote || matchedEntry?.note}
                        </div>
                      )}
                    </div>

                    {/* Requested Changes / Transfer / Reason */}
                    <div className="space-y-1 text-[11px]">
                      {isTransfer && targetMeta && (
                        <div className="text-sky-800 dark:text-sky-300 font-black flex items-center gap-1.5 flex-wrap">
                          <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            تحويل من {bMeta.arName} ← {targetMeta.arName}
                          </span>
                        </div>
                      )}

                      {req.requestKind === 'edit' &&
                        req.proposedAmountMAD !== undefined &&
                        req.proposedAmountMAD !== req.originalAmountMAD && (
                          <div className="font-mono text-zinc-800 dark:text-zinc-200">
                            المبلغ المطلوب:{' '}
                            <span className="line-through text-zinc-400">
                              {req.originalAmountMAD} MAD
                            </span>{' '}
                            ←{' '}
                            <strong className="text-emerald-700 dark:text-emerald-300">
                              {req.proposedAmountMAD} MAD
                            </strong>
                          </div>
                        )}

                      {req.requestKind === 'edit' &&
                        req.proposedNote &&
                        req.proposedNote !== req.originalNote && (
                          <div className="text-zinc-700 dark:text-zinc-300">
                            الملاحظة الجديدة:{' '}
                            <strong className="text-zinc-900 dark:text-white">{req.proposedNote}</strong>
                          </div>
                        )}

                      {req.reason && (
                        <div className="text-amber-900 dark:text-amber-300 font-bold">
                          السبب: {req.reason}
                        </div>
                      )}
                    </div>

                    {/* Approve / Reject Actions */}
                    <div className="flex items-center justify-end gap-2 pt-1 border-t border-stone-200/80 dark:border-zinc-800">
                      <button
                        type="button"
                        disabled={Boolean(busyRequestId)}
                        onClick={() => onReject(req)}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 dark:bg-zinc-950 dark:hover:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/40 font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                      >
                        <X className="w-3.5 h-3.5 shrink-0" />
                        <span>{isBusy ? '...' : 'رفض'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={Boolean(busyRequestId)}
                        onClick={() => onApprove(req)}
                        className="min-h-[36px] px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-2xs transition-colors"
                      >
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        <span>{isBusy ? 'جاري التنفيذ...' : 'موافقة ✓'}</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="p-3 sm:px-4 border-t border-zinc-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-900/60 flex items-center justify-end shrink-0">
            <button
              type="button"
              disabled={Boolean(busyRequestId)}
              onClick={onClose}
              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-white hover:bg-stone-100 dark:bg-zinc-800 dark:hover:bg-zinc-700 border border-stone-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 font-bold text-xs cursor-pointer disabled:opacity-50"
            >
              إغلاق
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
