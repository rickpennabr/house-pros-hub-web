'use client';

import type { ReactNode } from 'react';

interface SignupStepsIndicatorProps {
  currentStep: number;
  totalSteps: number;
  /** Usually text; the booking flow puts its Day / Month switch here. */
  stepLabel: ReactNode;
}

export function SignupStepsIndicator({ currentStep, totalSteps, stepLabel }: SignupStepsIndicatorProps) {
  return (
    <section className="flex flex-col">
      <div className="flex items-center justify-between pb-2">
        {/* Progress Bar Label */}
        <span className="text-[1.2rem] font-bold text-black md:text-base">
          {stepLabel}
        </span>
        {/* Progress Bar */}
        <div className="flex gap-1">
          {Array.from({ length: totalSteps }).map((_, index) => (
            <div
              key={index}
              className={`h-1 md:h-3 w-8 rounded-sm transition-colors ${
                index + 1 <= currentStep ? 'bg-black' : 'bg-gray-300'
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

