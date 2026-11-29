'use client';

import { useState, useEffect } from 'react';
import { Settings as SettingsIcon, Shield, Globe, ChevronDown, Bell } from 'lucide-react';
import { messageSoundOn, playMessageSound, setMessageSoundOn, unlockMessageSound } from '@/lib/notifications/message-sound';
import Image from 'next/image';
import { useRouter, usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useAuth } from '@/contexts/AuthContext';
import Modal from '@/components/ui/Modal';
import { TwoStepPanel } from '@/components/security/TwoStep';
import { SignOutEverywhere } from '@/components/security/SignOutEverywhere';
import { UsFlagIcon, SpainFlagIcon, BrazilFlagIcon } from '@/components/pageslayout/LocaleFlagIcons';
import { locales, type Locale } from '@/i18n';
import ContractorPushButton from '@/components/probot/ContractorPushButton';
import { requestCurrentLocation } from '@/lib/media/capture-location';
import {
  jobCameraAllowed,
  jobLocationAllowed,
  setJobCameraAllowed,
  setJobLocationAllowed,
} from '@/lib/media/job-camera-prefs';

type AccordionSection = 'language' | 'notifications' | 'privacy';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function SettingsModal({
  isOpen,
  onClose,
}: SettingsModalProps) {
  const t = useTranslations('common');
  const { user, updateUser } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const currentLocale = useLocale() as Locale;
  const [selectedLocale, setSelectedLocale] = useState<Locale>(currentLocale);
  const [isUpdatingLocale, setIsUpdatingLocale] = useState(false);
  // Each section opens and closes on its own; both can be open at once.
  const [openSections, setOpenSections] = useState<AccordionSection[]>([]);
  const toggleSection = (section: AccordionSection) =>
    setOpenSections((prev) => (prev.includes(section) ? prev.filter((item) => item !== section) : [...prev, section]));
  const [cameraAllowed, setCameraAllowed] = useState(false);
  const [locationAllowed, setLocationAllowed] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const tNotify = useTranslations('common.notifications');
  const tJob = useTranslations('jobsite');

  // Reset selected locale and accordion when modal opens or current locale changes
  useEffect(() => {
    if (isOpen) {
      setSelectedLocale(currentLocale);
      setOpenSections([]);
      setCameraAllowed(jobCameraAllowed());
      setLocationAllowed(jobLocationAllowed());
      setSoundOn(messageSoundOn());
    }
  }, [isOpen, currentLocale]);

  const allowCamera = async (on: boolean) => {
    if (!on) {
      setJobCameraAllowed(false);
      setCameraAllowed(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      stream.getTracks().forEach((track) => track.stop());
      setJobCameraAllowed(true);
      setCameraAllowed(true);
    } catch {
      setJobCameraAllowed(false);
      setCameraAllowed(false);
    }
  };

  const allowLocation = async (on: boolean) => {
    if (!on) {
      setJobLocationAllowed(false);
      setLocationAllowed(false);
      return;
    }
    const fix = await requestCurrentLocation();
    const granted = fix !== null;
    setJobLocationAllowed(granted);
    setLocationAllowed(granted);
  };

  const hasChanges = selectedLocale !== currentLocale;

  const handleSaveChanges = async () => {
    if (!user || !hasChanges || isUpdatingLocale) return;

    setIsUpdatingLocale(true);
    try {
      // Update user's preferred locale in database
      await updateUser({ preferredLocale: selectedLocale });

      // Close modal first
      onClose();

      // Wait a brief moment to ensure the update is processed
      await new Promise(resolve => setTimeout(resolve, 100));

      // Navigate to the new locale using full page reload to maintain session (support en, es, pt)
      let pathWithoutLocale = pathname;
      if (pathname.startsWith(`/${currentLocale}`)) {
        pathWithoutLocale = pathname.replace(`/${currentLocale}`, '') || '/';
      } else if ((locales as readonly string[]).some((l) => pathname.startsWith(`/${l}/`) || pathname === `/${l}`)) {
        pathWithoutLocale = '/' + pathname.split('/').slice(2).join('/') || '/';
      }
      const newPath = `/${selectedLocale}${pathWithoutLocale}`;
      
      // Use window.location.href for full page reload to ensure session is maintained
      window.location.href = newPath;
    } catch (error) {
      console.error('Error updating language preference:', error);
      setIsUpdatingLocale(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2">
          <SettingsIcon className="w-6 h-6 text-black" />
          <span>Settings</span>
        </div>
      }
      showHeader={true}
      maxWidth="md"
    >
      <div className="flex flex-col h-full">
        {/* User Info */}
        {user && (
          <div className="p-4 border-b-2 border-black">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-lg border-2 border-black flex items-center justify-center shrink-0 overflow-hidden bg-black relative aspect-square">
                {user.userPicture ? (
                  user.userPicture.startsWith('data:') ? (
                    <Image
                      src={user.userPicture}
                      alt={`${user.firstName} ${user.lastName}`}
                      fill
                      className="object-cover"
                      sizes="48px"
                      unoptimized
                    />
                  ) : (
                    <Image
                      src={user.userPicture}
                      alt={`${user.firstName} ${user.lastName}`}
                      fill
                      className="object-cover"
                      sizes="48px"
                    />
                  )
                ) : (
                  <span className="text-lg font-bold text-white">
                    {user.firstName.charAt(0)}{user.lastName.charAt(0)}
                  </span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-lg font-bold text-black truncate">
                  {user.firstName} {user.lastName}
                </h3>
                <p className="text-sm text-gray-600 truncate">{user.email}</p>
              </div>
            </div>
          </div>
        )}

        <div className="flex-1 p-4 space-y-4 overflow-y-auto">
          {/* Language Preference */}
          <div className="border-2 border-black rounded-lg bg-white">
            <button
              type="button"
              onClick={() => toggleSection('language')}
              className="w-full p-4 flex items-center justify-between gap-2 hover:bg-gray-50/50 transition-colors text-left rounded-t-lg"
              aria-expanded={openSections.includes('language')}
            >
              <div className="flex items-center gap-2">
                <Globe className="w-5 h-5 text-black shrink-0" />
                <h3 className="text-base font-bold text-black">Language</h3>
              </div>
              <ChevronDown
                className={`w-5 h-5 text-black shrink-0 transition-transform ${openSections.includes('language') ? 'rotate-180' : ''}`}
                aria-hidden
              />
            </button>
            {openSections.includes('language') && (
            <>
              <p className="px-4 pt-1 text-xs text-gray-600 border-t-2 border-black">
                {t('settings.languagePreferenceSaved')}
              </p>
            <div className="p-2 space-y-1">
              <button
                onClick={() => setSelectedLocale('en')}
                disabled={isUpdatingLocale}
                className={`w-full text-left px-4 py-2.5 rounded-lg transition-colors font-medium cursor-pointer ${
                  selectedLocale === 'en'
                    ? 'bg-gray-100 border-2 border-black'
                    : 'hover:bg-gray-50 border-2 border-transparent'
                } ${isUpdatingLocale ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex-shrink-0 w-6 h-4 rounded-sm overflow-hidden border border-black/20 shadow-sm">
                    <UsFlagIcon />
                  </div>
                  <span>English</span>
                  {selectedLocale === 'en' && (
                    <span className="ml-auto text-xs text-gray-600">Selected</span>
                  )}
                </div>
              </button>
              <button
                onClick={() => setSelectedLocale('es')}
                disabled={isUpdatingLocale}
                className={`w-full text-left px-4 py-2.5 rounded-lg transition-colors font-medium cursor-pointer ${
                  selectedLocale === 'es'
                    ? 'bg-gray-100 border-2 border-black'
                    : 'hover:bg-gray-50 border-2 border-transparent'
                } ${isUpdatingLocale ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex-shrink-0 w-6 h-4 rounded-sm overflow-hidden border border-black/20 shadow-sm">
                    <SpainFlagIcon />
                  </div>
                  <span>Español</span>
                  {selectedLocale === 'es' && (
                    <span className="ml-auto text-xs text-gray-600">Seleccionado</span>
                  )}
                </div>
              </button>
              <button
                onClick={() => setSelectedLocale('pt')}
                disabled={isUpdatingLocale}
                className={`w-full text-left px-4 py-2.5 rounded-lg transition-colors font-medium cursor-pointer ${
                  selectedLocale === 'pt'
                    ? 'bg-gray-100 border-2 border-black'
                    : 'hover:bg-gray-50 border-2 border-transparent'
                } ${isUpdatingLocale ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex-shrink-0 w-6 h-4 rounded-sm overflow-hidden border border-black/20 shadow-sm">
                    <BrazilFlagIcon />
                  </div>
                  <span>Português</span>
                  {selectedLocale === 'pt' && (
                    <span className="ml-auto text-xs text-gray-600">Selecionado</span>
                  )}
                </div>
              </button>
            </div>
            </>
            )}
          </div>

          {/* Notifications */}
          <div className="border-2 border-black rounded-lg bg-white">
            <button
              type="button"
              onClick={() => toggleSection('notifications')}
              className="w-full p-4 flex items-center justify-between gap-2 hover:bg-gray-50/50 transition-colors text-left rounded-t-lg"
              aria-expanded={openSections.includes('notifications')}
            >
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-black shrink-0" />
                <h3 className="text-base font-bold text-black">{tNotify('title')}</h3>
              </div>
              <ChevronDown
                className={`w-5 h-5 text-black shrink-0 transition-transform ${openSections.includes('notifications') ? 'rotate-180' : ''}`}
                aria-hidden
              />
            </button>
            {openSections.includes('notifications') && (
              <div className="space-y-1 border-t-2 border-black p-2">
                <div className="flex items-center justify-between gap-3 rounded-lg px-4 py-2.5">
                  <div className="min-w-0">
                    <p className="font-medium text-black">{tNotify('messageSound')}</p>
                    <p className="text-xs text-gray-600">{tNotify('messageSoundHint')}</p>
                  </div>
                  {/* Phone-style switch */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={soundOn}
                    aria-label={tNotify('messageSound')}
                    onClick={() => {
                      const next = !soundOn;
                      setSoundOn(next);
                      setMessageSoundOn(next);
                      if (next) {
                        unlockMessageSound();
                        playMessageSound(true);
                      }
                    }}
                    className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${soundOn ? 'bg-green-500' : 'bg-gray-300'}`}
                  >
                    <span
                      className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${soundOn ? 'left-[22px]' : 'left-0.5'}`}
                      aria-hidden
                    />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    unlockMessageSound();
                    playMessageSound(true);
                  }}
                  className="ml-4 rounded-lg border-2 border-black px-3 py-1.5 text-sm font-medium text-black hover:bg-gray-50"
                >
                  {tNotify('testSound')}
                </button>
              </div>
            )}
          </div>

          {/* Privacy & Security */}
          <div className="border-2 border-black rounded-lg bg-white">
            <button
              type="button"
              onClick={() => toggleSection('privacy')}
              className="w-full p-4 flex items-center justify-between gap-2 hover:bg-gray-50/50 transition-colors text-left rounded-t-lg"
              aria-expanded={openSections.includes('privacy')}
            >
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-black shrink-0" />
                <h3 className="text-base font-bold text-black">Privacy & Security</h3>
              </div>
              <ChevronDown
                className={`w-5 h-5 text-black shrink-0 transition-transform ${openSections.includes('privacy') ? 'rotate-180' : ''}`}
                aria-hidden
              />
            </button>
            {openSections.includes('privacy') && (
            <div className="space-y-1 border-t-2 border-black p-2">
              <TwoStepPanel />
              <SignOutEverywhere />
              <p className="px-4 py-2 text-xs text-gray-600">{tJob('permissionHint')}</p>
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-4 py-2.5 hover:bg-gray-50">
                <span className="font-medium text-black">{tJob('cameraSetting')}</span>
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-black"
                  checked={cameraAllowed}
                  onChange={(event) => void allowCamera(event.target.checked)}
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-4 py-2.5 hover:bg-gray-50">
                <span className="font-medium text-black">{tJob('locationSetting')}</span>
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-black"
                  checked={locationAllowed}
                  onChange={(event) => void allowLocation(event.target.checked)}
                />
              </label>
              {user?.businessId ? (
                <div className="flex items-center justify-between gap-2 rounded-lg px-4 py-2.5">
                  <span className="text-sm font-medium text-black">ProBot visitor messages: push notifications</span>
                  <ContractorPushButton />
                </div>
              ) : null}
              <button
                onClick={() => {
                  onClose();
                  router.push('/help');
                }}
                className="w-full text-left px-4 py-2.5 rounded-lg hover:bg-gray-50 transition-colors font-medium text-black cursor-pointer"
              >
                Help & Support
              </button>
            </div>
            )}
          </div>
        </div>

        {/* Footer with Action Buttons */}
        <div className="p-4 border-t-2 border-black bg-white">
          <div className="flex gap-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-6 py-3 border-2 border-black bg-white text-black rounded-lg font-medium hover:bg-gray-50 transition-colors cursor-pointer"
            >
              Close
            </button>
            {hasChanges && (
              <button
                type="button"
                onClick={handleSaveChanges}
                disabled={isUpdatingLocale}
                className="flex-1 px-6 py-3 border-2 border-black bg-black text-white rounded-lg font-medium hover:bg-gray-800 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isUpdatingLocale ? 'Saving...' : 'Save Changes'}
              </button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}

