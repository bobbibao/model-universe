/** The colours of a state: the first shop writes them as classes, so they stand here whole for Tailwind to find. */
const tone = (bg: string, text: string, border: string, dot: string) => ({ bg, text, border, dot });

const AMBER = tone(
  'bg-amber-50 dark:bg-amber-950/40',
  'text-amber-800 dark:text-amber-300',
  'border-amber-200 dark:border-amber-800/60',
  'bg-amber-500',
);
const ORANGE = tone(
  'bg-orange-50 dark:bg-orange-950/40',
  'text-orange-800 dark:text-orange-300',
  'border-orange-300 dark:border-orange-800/60',
  'bg-orange-500',
);
const SKY = tone(
  'bg-sky-50 dark:bg-sky-950/40',
  'text-sky-800 dark:text-sky-300',
  'border-sky-200 dark:border-sky-800/60',
  'bg-sky-500',
);
const CYAN = tone(
  'bg-cyan-50 dark:bg-cyan-950/40',
  'text-cyan-800 dark:text-cyan-300',
  'border-cyan-200 dark:border-cyan-800/60',
  'bg-cyan-500',
);
const TEAL = tone(
  'bg-teal-50 dark:bg-teal-950/40',
  'text-teal-800 dark:text-teal-300',
  'border-teal-200 dark:border-teal-800/60',
  'bg-teal-500',
);
const ROSE = tone(
  'bg-rose-50 dark:bg-rose-950/40',
  'text-rose-800 dark:text-rose-300',
  'border-rose-300 dark:border-rose-800/60',
  'bg-rose-500',
);
const INDIGO = tone(
  'bg-indigo-50 dark:bg-indigo-950/40',
  'text-indigo-800 dark:text-indigo-300',
  'border-indigo-200 dark:border-indigo-800/60',
  'bg-indigo-500',
);
const EMERALD = tone(
  'bg-emerald-50 dark:bg-emerald-950/40',
  'text-emerald-800 dark:text-emerald-300',
  'border-emerald-200 dark:border-emerald-800/60',
  'bg-emerald-500',
);
const BLUE = tone(
  'bg-blue-50 dark:bg-blue-950/40',
  'text-blue-800 dark:text-blue-300',
  'border-blue-200 dark:border-blue-800/60',
  'bg-blue-500',
);
const RED = tone(
  'bg-red-50 dark:bg-red-950/40',
  'text-red-800 dark:text-red-300',
  'border-red-300 dark:border-red-800/60',
  'bg-red-500',
);
const SLATE = tone(
  'bg-slate-100 dark:bg-slate-800/60',
  'text-slate-600 dark:text-slate-400',
  'border-slate-200 dark:border-slate-700',
  'bg-slate-400',
);

/** By the state of a request to sell, trade or pawn. */
export const STATUS_TONES = {
  submitted: AMBER,
  need_more_evidence: ORANGE,
  quoted: SKY,
  awaiting_item: CYAN,
  inspecting: TEAL,
  reinspection_requested: ROSE,
  awaiting_acceptance: INDIGO,
  awaiting_payout: TEAL,
  completed: EMERALD,
  returning: ORANGE,
  cancelled: SLATE,
  accepted: BLUE,
  contract_confirmed: INDIGO,
  in_custody: AMBER,
  active: EMERALD,
  repaid: TEAL,
  returned: { ...SLATE, text: 'text-slate-700 dark:text-slate-300' },
  disposed: SLATE,
  DUE_GRACE: { ...ROSE, dot: 'bg-rose-500 animate-ping' },
  OVERDUE_REVIEW: RED,
} as const;

export type ServiceStatus = keyof typeof STATUS_TONES;
