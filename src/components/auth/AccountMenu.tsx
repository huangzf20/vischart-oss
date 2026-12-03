import type { User } from '@supabase/supabase-js';
import { FileText, History, LogOut, MessageSquare, Pencil, ReceiptText, Shield, UserRound } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CreditHistoryModal } from '../credits/CreditHistoryModal';
import { TopupHistoryModal } from '../credits/TopupHistoryModal';
import { FeedbackModal } from '../feedback/FeedbackModal';
import { PRIVACY_ROUTE, TERMS_ROUTE } from '../../lib/appRoutes';
import {
  fallbackDisplayName,
  loadOwnDisplayName,
  updateOwnDisplayName,
} from '../../lib/profileClient';
import { supabase } from '../../lib/supabase';
import styles from './AccountMenu.module.css';

type AccountMenuProps = { user: User };

export function AccountMenu({ user }: AccountMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isTopupHistoryOpen, setIsTopupHistoryOpen] = useState(false);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [profileDisplayName, setProfileDisplayName] = useState<string | null>(null);
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [isSavingName, setIsSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const ignoreNameBlurRef = useRef(false);
  const avatar = user.user_metadata.avatar_url ?? user.user_metadata.picture ?? null;
  const currentName =
    profileDisplayName
    ?? fallbackDisplayName({
      email: user.email,
      fullName: typeof user.user_metadata.full_name === 'string' ? user.user_metadata.full_name : null,
      name: typeof user.user_metadata.name === 'string' ? user.user_metadata.name : null,
    });

  useEffect(() => {
    let cancelled = false;
    void loadOwnDisplayName(user.id)
      .then((name) => {
        if (!cancelled && name) {
          setProfileDisplayName(name);
        }
      })
      .catch((error) => {
        console.error('[AccountMenu] Could not load profile display name', error);
      });
    return () => {
      cancelled = true;
    };
  }, [user.id]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handlePointer = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (target && rootRef.current?.contains(target)) {
        return;
      }
      setIsOpen(false);
    };
    document.addEventListener('mousedown', handlePointer);
    return () => document.removeEventListener('mousedown', handlePointer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      setIsEditingName(false);
      setNameError(null);
      setIsSavingName(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isEditingName) {
      return;
    }
    nameInputRef.current?.focus();
    nameInputRef.current?.select();
  }, [isEditingName]);

  const startEditName = () => {
    setNameDraft(currentName);
    setNameError(null);
    setIsEditingName(true);
  };

  const cancelEditName = () => {
    ignoreNameBlurRef.current = true;
    setIsEditingName(false);
    setNameError(null);
    setIsSavingName(false);
  };

  const saveName = async () => {
    if (isSavingName) {
      return;
    }
    const nextName = nameDraft.trim();
    if (!nextName) {
      setNameError('名称不能为空');
      nameInputRef.current?.focus();
      return;
    }
    if (nextName === currentName) {
      setIsEditingName(false);
      setNameError(null);
      return;
    }
    setIsSavingName(true);
    setNameError(null);
    try {
      const saved = await updateOwnDisplayName(nextName);
      setProfileDisplayName(saved);
      setIsEditingName(false);
    } catch (error) {
      setNameError(error instanceof Error ? error.message : '更新名称失败');
      nameInputRef.current?.focus();
    } finally {
      setIsSavingName(false);
    }
  };

  return <div className={styles.root} ref={rootRef}>
    <button aria-expanded={isOpen} aria-haspopup="menu" aria-label="Open account menu" className={styles.trigger} onClick={() => setIsOpen((open) => !open)} type="button">
      {avatar ? <img alt="" src={avatar} /> : <UserRound size={16} />}
    </button>
    {isOpen ? <div className={styles.menu} role="menu">
      <div className={styles.identity}>
        {isEditingName ? (
          <div className={styles.nameEdit}>
            <input
              aria-label="编辑用户名称"
              className={styles.nameInput}
              disabled={isSavingName}
              maxLength={64}
              onBlur={() => {
                if (ignoreNameBlurRef.current) {
                  ignoreNameBlurRef.current = false;
                  return;
                }
                void saveName();
              }}
              onChange={(event) => setNameDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  event.currentTarget.blur();
                }
                if (event.key === 'Escape') {
                  event.preventDefault();
                  cancelEditName();
                }
              }}
              ref={nameInputRef}
              type="text"
              value={nameDraft}
            />
            {nameError ? <span className={styles.nameError}>{nameError}</span> : null}
          </div>
        ) : (
          <div className={styles.nameRow}>
            <strong>{currentName}</strong>
            <button
              aria-label="编辑用户名称"
              className={styles.editNameButton}
              onClick={startEditName}
              type="button"
            >
              <Pencil size={13} />
            </button>
          </div>
        )}
        <span>{user.email}</span>
      </div>
      <button onClick={() => { setIsHistoryOpen(true); setIsOpen(false); }} role="menuitem" type="button"><History size={16} />Credit history</button>
      <button onClick={() => { setIsTopupHistoryOpen(true); setIsOpen(false); }} role="menuitem" type="button"><ReceiptText size={16} />Top-up history</button>
      <button onClick={() => { setIsFeedbackOpen(true); setIsOpen(false); }} role="menuitem" type="button"><MessageSquare size={16} />Send feedback</button>
      <a href={TERMS_ROUTE} onClick={() => setIsOpen(false)} rel="noopener noreferrer" role="menuitem" target="_blank"><FileText aria-hidden="true" size={16} />Terms of Service</a>
      <a href={PRIVACY_ROUTE} onClick={() => setIsOpen(false)} rel="noopener noreferrer" role="menuitem" target="_blank"><Shield aria-hidden="true" size={16} />Privacy Policy</a>
      <button onClick={() => { void supabase?.auth.signOut(); setIsOpen(false); }} role="menuitem" type="button"><LogOut size={16} />Sign out</button>
    </div> : null}
    {isHistoryOpen ? <CreditHistoryModal onClose={() => setIsHistoryOpen(false)} /> : null}
    {isTopupHistoryOpen ? <TopupHistoryModal key={user.id} onClose={() => {
      setIsTopupHistoryOpen(false);
      rootRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    }} /> : null}
    {isFeedbackOpen ? (
      <FeedbackModal
        defaultEmail={user.email ?? ''}
        onClose={() => setIsFeedbackOpen(false)}
      />
    ) : null}
  </div>;
}
