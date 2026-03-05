import { Check } from 'lucide-react';
import type { AppStep } from '../../types';

interface StepInfo {
  number: AppStep;
  label: string;
  description: string;
}

const STEPS: StepInfo[] = [
  { number: 1, label: 'Upload PDF', description: 'Select your template' },
  { number: 2, label: 'Map Fields', description: 'Define data columns' },
  { number: 3, label: 'Data Source', description: 'Import your data' },
  { number: 4, label: 'Generate', description: 'Create filled PDFs' },
];

interface StepperProps {
  currentStep: AppStep;
  onStepClick?: (step: AppStep) => void;
  completedSteps: AppStep[];
}

export default function Stepper({ currentStep, onStepClick, completedSteps }: StepperProps) {
  return (
    <div className="w-full">
      <div className="flex items-center justify-between relative">
        {/* Connector lines */}
        <div className="absolute top-5 left-0 right-0 h-0.5 bg-slate-200 z-0">
          <div
            className="h-full bg-brand-500 transition-all duration-500 ease-in-out"
            style={{ width: `${((currentStep - 1) / (STEPS.length - 1)) * 100}%` }}
          />
        </div>

        {STEPS.map((step) => {
          const isCompleted = completedSteps.includes(step.number);
          const isCurrent = currentStep === step.number;
          const isClickable = isCompleted && onStepClick;

          return (
            <div
              key={step.number}
              className="flex flex-col items-center z-10 flex-1"
              onClick={() => isClickable && onStepClick(step.number)}
            >
              <div
                className={`
                  w-10 h-10 rounded-full flex items-center justify-center text-sm font-semibold
                  transition-all duration-300 border-2
                  ${isCurrent
                    ? 'bg-brand-600 border-brand-600 text-white shadow-lg shadow-brand-200'
                    : isCompleted
                    ? 'bg-brand-500 border-brand-500 text-white cursor-pointer hover:bg-brand-600'
                    : 'bg-white border-slate-300 text-slate-400'
                  }
                `}
              >
                {isCompleted && !isCurrent ? (
                  <Check className="w-5 h-5" />
                ) : (
                  <span>{step.number}</span>
                )}
              </div>
              <div className="mt-2 text-center hidden sm:block">
                <div
                  className={`text-xs font-semibold ${
                    isCurrent ? 'text-brand-700' : isCompleted ? 'text-brand-600' : 'text-slate-400'
                  }`}
                >
                  {step.label}
                </div>
                <div className="text-xs text-slate-400">{step.description}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
