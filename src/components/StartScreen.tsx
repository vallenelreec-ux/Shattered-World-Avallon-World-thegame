import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, LogOut, Plus, Shield, UserRound, Users } from 'lucide-react';
import { addCharacterSlot, createLocalAccount, loginLocalAccount } from '../game/accounts';
import type { CharacterSlot, LocalAccount } from '../game/accounts';
import { tClass } from '../game/i18n';
import { CLASSES } from '../gameplay/classes';
import type { ClassId } from '../gameplay/classes';

interface StartScreenProps {
  onEnterCharacter: (character: CharacterSlot, language: 'ar' | 'en') => void;
  language?: 'ar' | 'en';
  onLanguageChange?: (language: 'ar' | 'en') => void;
  hidden?: boolean;
}

type Page = 'login' | 'register' | 'characters' | 'new-character';

const fieldClass =
  'w-full rounded-xl border border-white/15 bg-black/25 px-3.5 py-3 text-sm text-white outline-none placeholder:text-white/40 focus:border-[#e8b04a]';
const buttonClass =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-[#e8b04a] px-4 py-3 text-sm font-extrabold text-[#17130b] transition hover:bg-[#f3c360] disabled:cursor-not-allowed disabled:opacity-45';

function localizeError(message: string, isEn: boolean) {
  if (isEn) return message;
  if (message.includes('3 and 24')) return 'اسم الحساب خاصو يكون بين 3 و24 حرف.';
  if (message.includes('at least 6')) return 'كلمة السر خاصها تكون 6 حروف على الأقل.';
  if (message.includes('at most 128')) return 'كلمة السر طويلة بزاف (الحد 128 حرف).';
  if (message.includes('already exists')) return 'هاد اسم الحساب مسجل فهاد الجهاز.';
  if (message.includes('incorrect')) return 'اسم الحساب أو كلمة السر ما صحيحاش.';
  if (message.includes('maximum of 3')) return 'وصلتي للحد الأقصى: 3 شخصيات فالحساب.';
  if (message.includes('Character name')) return 'اسم الشخصية خاصو يكون بين حرف و24 حرف.';
  if (message.includes('sign in again')) return 'عاود دخل للحساب باش تكمل.';
  return 'ما قدرناش نحفظو المعلومات فهاد الجهاز.';
}

export const StartScreen: React.FC<StartScreenProps> = ({
  onEnterCharacter,
  language,
  onLanguageChange,
  hidden = false,
}) => {
  const [page, setPage] = useState<Page>('login');
  const [account, setAccount] = useState<LocalAccount | null>(null);
  const [localLanguage, setLocalLanguage] = useState<'ar' | 'en'>('ar');
  const activeLanguage = language ?? localLanguage;
  const isEn = activeLanguage === 'en';
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [characterName, setCharacterName] = useState('');
  const [classId, setClassId] = useState<ClassId>('knight');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const tr = (ar: string, en: string) => (isEn ? en : ar);
  const navigate = (next: Page) => {
    setError('');
    setPage(next);
  };

  const submitAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (page === 'register' && password !== confirmPassword) {
      setError(tr('كلمتا السر ما متطابقينش.', 'Passwords do not match.'));
      return;
    }
    setBusy(true);
    const result =
      page === 'register'
        ? await createLocalAccount(username, password)
        : await loginLocalAccount(username, password);
    setBusy(false);
    if ('error' in result) {
      setError(localizeError(result.error, isEn));
      return;
    }
    setAccount(result.account);
    setPassword('');
    setConfirmPassword('');
    navigate('characters');
  };

  const createCharacter = (event: React.FormEvent) => {
    event.preventDefault();
    if (!account) return;
    const result = addCharacterSlot(account.id, characterName, classId);
    if ('error' in result) {
      setError(localizeError(result.error, isEn));
      return;
    }
    const slot = result.account.characters[result.account.characters.length - 1];
    setAccount(result.account);
    onEnterCharacter(slot, activeLanguage);
  };

  const signOut = () => {
    setAccount(null);
    setUsername('');
    setPassword('');
    setCharacterName('');
    navigate('login');
  };

  const currentClassName = (id: ClassId | null) =>
    id ? tClass(isEn ? 'en' : 'ar', id).name : tr('مغامر', 'Adventurer');
  const savedClass = (character: CharacterSlot): ClassId | null => {
    if (character.classId) return character.classId;
    try {
      const saved = JSON.parse(localStorage.getItem(character.saveKey) || '{}') as {
        playerClass?: string;
      };
      return ['knight', 'assassin', 'mage'].includes(saved.playerClass || '')
        ? (saved.playerClass as ClassId)
        : null;
    } catch {
      return null;
    }
  };

  return (
    <section
      dir={isEn ? 'ltr' : 'rtl'}
      className={`fixed inset-0 z-50 flex min-h-screen items-center justify-center overflow-y-auto bg-[#0b141b] px-4 py-8 text-[#f2f6f4] ${hidden ? 'hidden' : ''}`}
      style={{
        display: hidden ? 'none' : undefined,
        backgroundImage:
          'radial-gradient(ellipse at 50% 0%, rgba(232,176,74,.16), transparent 50%), radial-gradient(ellipse at 100% 100%, rgba(49,139,119,.12), transparent 44%)',
      }}
    >
      <div className="w-full max-w-3xl">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-2xl border border-[#e8b04a]/45 bg-[#e8b04a]/10 text-[#ffd45e]">
              <Shield className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xl font-black tracking-wide text-white">Shattered World</p>
              <p className="text-xs text-white/55">{tr('اختار شخصيتك وابدأ المغامرة', 'Choose a character and begin')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const nextLanguage = isEn ? 'ar' : 'en';
              if (onLanguageChange) onLanguageChange(nextLanguage);
              else setLocalLanguage(nextLanguage);
            }}
            className="rounded-lg border border-white/15 px-3 py-2 text-xs font-bold text-white/75 hover:border-white/35"
          >
            {isEn ? 'العربية' : 'English'}
          </button>
        </div>

        <div className="rounded-2xl border border-white/12 bg-[#13202a]/95 p-5 shadow-2xl sm:p-7">
          {(page === 'login' || page === 'register') && (
            <form className="mx-auto max-w-md space-y-4" onSubmit={submitAccount}>
              <div className="mb-5 text-center">
                <UserRound className="mx-auto mb-2 h-8 w-8 text-[#e8b04a]" />
                <h1 className="text-xl font-extrabold text-white">
                  {page === 'register'
                    ? tr('إنشاء حساب محلي', 'Create a Local Account')
                    : tr('تسجيل الدخول', 'Log In')}
                </h1>
                <p className="mt-2 text-xs leading-relaxed text-white/55">
                  {tr(
                    'هاد حساب محلي لتنظيم الحفظ فهاد الجهاز والمتصفح فقط؛ ما كاينش سيرفر ولا مزامنة بين الأجهزة.',
                    'This is a local profile for organizing saves in this browser. There is no server account or cross-device sync.'
                  )}
                </p>
              </div>
              <label className="block space-y-1.5 text-xs font-semibold text-white/75">
                <span>{tr('اسم الحساب', 'Account Name')}</span>
                <input
                  className={fieldClass}
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  autoComplete="username"
                  minLength={3}
                  maxLength={24}
                  required
                />
              </label>
              <label className="block space-y-1.5 text-xs font-semibold text-white/75">
                <span>{tr('كلمة السر', 'Password')}</span>
                <input
                  className={fieldClass}
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete={page === 'register' ? 'new-password' : 'current-password'}
                  minLength={6}
                  maxLength={128}
                  required
                />
              </label>
              {page === 'register' && (
                <label className="block space-y-1.5 text-xs font-semibold text-white/75">
                  <span>{tr('أكد كلمة السر', 'Confirm Password')}</span>
                  <input
                    className={fieldClass}
                    type="password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    autoComplete="new-password"
                    maxLength={128}
                    required
                  />
                </label>
              )}
              {error && <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-200">{error}</p>}
              <button type="submit" disabled={busy} className={`${buttonClass} w-full`}>
                {busy
                  ? tr('لحظة...', 'Please wait...')
                  : page === 'register'
                    ? tr('إنشاء الحساب', 'Create Account')
                    : tr('دخول', 'Log In')}
              </button>
              <button
                type="button"
                onClick={() => navigate(page === 'register' ? 'login' : 'register')}
                className="w-full rounded-xl border border-white/12 px-4 py-3 text-sm font-bold text-white/75 hover:bg-white/5"
              >
                {page === 'register'
                  ? tr('عندي حساب — تسجيل الدخول', 'I have an account — Log In')
                  : tr('إنشاء حساب جديد', 'Create a new account')}
              </button>
            </form>
          )}

          {page === 'characters' && account && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#e8b04a]">{tr('الحساب', 'Account')}</p>
                  <h1 className="mt-1 text-xl font-extrabold text-white">{account.username}</h1>
                </div>
                <button
                  type="button"
                  onClick={signOut}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-bold text-white/70 hover:border-white/35"
                >
                  <LogOut className="h-4 w-4" /> {tr('تسجيل الخروج', 'Log Out')}
                </button>
              </div>
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h2 className="flex items-center gap-2 font-bold text-white">
                  <Users className="h-4 w-4 text-[#e8b04a]" />
                  {tr('اختار الشخصية', 'Choose a Character')}
                </h2>
                <span className="text-xs font-bold text-white/55">{account.characters.length}/3</span>
              </div>
              {account.characters.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/20 p-6 text-center text-sm text-white/60">
                  {tr('مازال ما عندك حتى شخصية. أنشئ أول شخصية ديالك.', 'No characters yet. Create your first character.')}
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {account.characters.map((character) => {
                    const selectedClass = savedClass(character);
                    const meta = selectedClass
                      ? CLASSES.find((entry) => entry.id === selectedClass)
                      : null;
                    return (
                      <article key={character.id} className="flex min-h-48 flex-col rounded-xl border border-white/12 bg-black/20 p-4">
                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-3xl">{meta?.icon || '🧭'}</span>
                          {character.legacy && (
                            <span className="rounded-full bg-[#e8b04a]/15 px-2 py-1 text-[10px] font-bold text-[#ffd45e]">
                              {tr('الحفظ السابق', 'Previous Save')}
                            </span>
                          )}
                        </div>
                        <h3 className="font-extrabold text-white">{character.legacy && !isEn ? 'الشخصية السابقة' : character.legacy ? 'Previous Character' : character.name}</h3>
                        <p className="mt-1 text-xs text-white/60">{currentClassName(selectedClass)}</p>
                        <button
                          type="button"
                          onClick={() => onEnterCharacter(character, activeLanguage)}
                          className={`${buttonClass} mt-auto w-full py-2.5`}
                        >
                          {tr('دخول للعالم', 'Enter World')}
                          {isEn ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
                        </button>
                      </article>
                    );
                  })}
                </div>
              )}
              {error && <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-200">{error}</p>}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                <p className="text-xs text-white/55">{tr('كل شخصية عندها تقدم وحفظ مستقل.', 'Every character has an independent save and progression.')}</p>
                <button
                  type="button"
                  disabled={account.characters.length >= 3}
                  onClick={() => { setCharacterName(''); setError(''); navigate('new-character'); }}
                  className={buttonClass}
                >
                  <Plus className="h-4 w-4" />
                  {tr('شخصية جديدة', 'New Character')}
                  <span className="text-xs opacity-75">({account.characters.length}/3)</span>
                </button>
              </div>
              {account.characters.length >= 3 && (
                <p className="text-end text-xs text-[#ffd45e]/80">{tr('وصلتي للحد الأقصى ديال 3 شخصيات.', 'This account has reached the 3-character limit.')}</p>
              )}
            </div>
          )}

          {page === 'new-character' && account && (
            <form className="space-y-5" onSubmit={createCharacter}>
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => navigate('characters')} className="rounded-lg border border-white/15 p-2 text-white/75 hover:bg-white/5" aria-label={tr('رجوع', 'Back')}>
                  {isEn ? <ArrowLeft className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
                </button>
                <div>
                  <h1 className="text-xl font-extrabold text-white">{tr('إنشاء شخصية جديدة', 'Create a New Character')}</h1>
                  <p className="mt-1 text-xs text-white/55">{tr(`الخانات المتوفرة: ${3 - account.characters.length}`, `Slots available: ${3 - account.characters.length}`)}</p>
                </div>
              </div>
              <label className="block max-w-md space-y-1.5 text-xs font-semibold text-white/75">
                <span>{tr('اسم الشخصية', 'Character Name')}</span>
                <input className={fieldClass} value={characterName} onChange={(event) => setCharacterName(event.target.value)} maxLength={24} required autoFocus />
              </label>
              <div>
                <p className="mb-3 text-xs font-bold text-white/75">{tr('اختار الفئة', 'Choose a Class')}</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  {CLASSES.map((meta) => {
                    const cls = tClass(isEn ? 'en' : 'ar', meta.id);
                    const selected = classId === meta.id;
                    return (
                      <button
                        key={meta.id}
                        type="button"
                        onClick={() => setClassId(meta.id)}
                        className={`flex flex-col rounded-xl border p-4 text-start transition ${selected ? 'border-[#e8b04a] bg-[#e8b04a]/10' : 'border-white/12 bg-black/20 hover:border-white/30'}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-3xl">{meta.icon}</span>
                          <span className="rounded-full border border-white/12 bg-white/5 px-2.5 py-0.5 text-[11px] font-bold text-white/75">
                            {cls.resourceLabel}
                          </span>
                        </div>
                        <span className="mt-2 block font-extrabold" style={{ color: meta.accent }}>{cls.name}</span>
                        <span className="mt-1 block text-xs text-white/60">{isEn ? cls.identity : meta.tagline}</span>
                        <div className="mt-3 grid grid-cols-3 gap-1.5 border-t border-white/10 pt-2.5 text-[11px]">
                          <div className="rounded-lg bg-black/25 px-2 py-1">
                            <span className="block text-[10px] text-white/45">HP</span>
                            <span className="font-bold text-white/90">{meta.stats.maxHp}</span>
                          </div>
                          <div className="rounded-lg bg-black/25 px-2 py-1">
                            <span className="block text-[10px] text-white/45">{tr('هجوم', 'ATK')}</span>
                            <span className="font-bold text-white/90">{meta.stats.attack}</span>
                          </div>
                          <div className="rounded-lg bg-black/25 px-2 py-1">
                            <span className="block text-[10px] text-white/45">{tr('دفاع', 'DEF')}</span>
                            <span className="font-bold text-white/90">{meta.stats.defense}</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
              {error && <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-200">{error}</p>}
              <button type="submit" disabled={account.characters.length >= 3} className={buttonClass}>
                <Plus className="h-4 w-4" /> {tr('إنشاء الشخصية وبدء اللعب', 'Create Character & Play')}
              </button>
            </form>
          )}
        </div>
        <p className="mt-4 text-center text-[11px] text-white/35">{tr('اللعبة من إنجاز يوسف كرمد', 'Game created by Youssef Karmad')}</p>
      </div>
    </section>
  );
};
