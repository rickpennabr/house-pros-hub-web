'use client';
import { useEffect, useState } from 'react';

const TYPING_MS = 60;
const WHERE_START_TYPING_MS = 45;
/** Duration each welcome GIF shows before switching. Animation runs 2 full cycles then shows static image. */
const WELCOME_GIF_0_MS = 5000;
const WELCOME_GIF_1_MS = 5000;

/**
 * ProBot's welcome screen animation: "Hi {name}" types out, then "How do you want to start?", while the
 * avatar switches between two GIFs for two cycles and then rests on a still image. Restarts when the
 * open contact changes or the welcome screen shows again.
 */
export function useWelcomeAnimation(input: {
  showWelcome: boolean;
  contactId: string | undefined;
  hiLength: number;
  whereStartLength: number;
}) {
  const { showWelcome, contactId, hiLength, whereStartLength } = input;
  const [hiTypedLength, setHiTypedLength] = useState(0);
  const [whereStartTypedLength, setWhereStartTypedLength] = useState(0);
  /** 0–3: segment of welcome animation (0,2 = first GIF; 1,3 = second GIF). After 2 cycles show static. */
  const [welcomeGifStep, setWelcomeGifStep] = useState(0);
  const [welcomeShowStaticImage, setWelcomeShowStaticImage] = useState(false);

  useEffect(() => {
    setHiTypedLength(0);
    setWhereStartTypedLength(0);
  }, [contactId]);

  useEffect(() => {
    if (!showWelcome) {
      setWelcomeGifStep(0);
      setWelcomeShowStaticImage(false);
      return;
    }
    setWelcomeGifStep(0);
    setWelcomeShowStaticImage(false);
  }, [showWelcome]);

  useEffect(() => {
    if (!showWelcome || welcomeShowStaticImage) return;
    const duration = welcomeGifStep === 0 || welcomeGifStep === 2 ? WELCOME_GIF_0_MS : WELCOME_GIF_1_MS;
    const id = setTimeout(() => {
      if (welcomeGifStep < 3) {
        setWelcomeGifStep((s) => s + 1);
      } else {
        setWelcomeShowStaticImage(true);
      }
    }, duration);
    return () => clearTimeout(id);
  }, [showWelcome, welcomeGifStep, welcomeShowStaticImage]);

  useEffect(() => {
    if (!showWelcome) return;
    if (hiTypedLength >= hiLength) return;
    const id = setTimeout(() => setHiTypedLength((n) => n + 1), TYPING_MS);
    return () => clearTimeout(id);
  }, [showWelcome, hiTypedLength, hiLength]);

  useEffect(() => {
    if (!showWelcome || hiTypedLength < hiLength) return;
    if (whereStartTypedLength >= whereStartLength) return;
    const id = setTimeout(() => setWhereStartTypedLength((n) => n + 1), WHERE_START_TYPING_MS);
    return () => clearTimeout(id);
  }, [showWelcome, hiTypedLength, hiLength, whereStartTypedLength, whereStartLength]);

  return { hiTypedLength, whereStartTypedLength, welcomeGifStep, welcomeShowStaticImage };
}
