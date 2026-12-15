import { ReactNode, useEffect } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Info,
  LucideIcon,
  X,
} from 'lucide-react';

/**
 * Système de design réutilisable ORVEX CRM.
 * Centralise les primitives UI (titres de page, cartes à élévation unique,
 * boutons, contrôles segmentés, champs de formulaire, modales, bandeaux et
 * états vides) afin d'assurer l'homogénéité visuelle et accessibilité WCAG AA
 * sur l'ensemble des modules actuels et futurs.
 */

export const ORVEX_TOKENS = {
  ink: '#101827',
  canvas: '#F4F3EF',
  surfaceSubtle: '#FAF9F6',
  teal: '#32CDBB',
  tealDeep: '#0E7C70',
  slateMuted: '#A9B1BE',
  textSecondary: '#525D70',
  border: '#E2E0D8',
} as const;

export const inputBaseClass =
  'w-full rounded-lg border border-[#E2E0D8] bg-white px-3 py-2 text-sm text-[#101827] placeholder:text-[#525D70]/75 outline-none transition-colors focus-visible:border-[#0E7C70] focus-visible:ring-1 focus-visible:ring-[#0E7C70] disabled:bg-[#FAF9F6] disabled:opacity-60';

export const selectBaseClass =
  'w-full rounded-lg border border-[#E2E0D8] bg-white px-3 py-2 text-sm text-[#101827] outline-none transition-colors focus-visible:border-[#0E7C70] focus-visible:ring-1 focus-visible:ring-[#0E7C70] disabled:bg-[#FAF9F6] disabled:opacity-60';

export const compactSelectClass =
  'rounded-md border border-[#E2E0D8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#101827] outline-none transition-colors focus-visible:border-[#0E7C70] focus-visible:ring-1 focus-visible:ring-[#0E7C70] disabled:opacity-60';

/* ============================================================================
 * 1. BOUTONS
 * ========================================================================== */

type ButtonVariant = 'primary' | 'secondary' | 'outline-accent' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-[#101827] text-white hover:bg-[#1E293B] border border-transparent',
  secondary:
    'bg-white text-[#101827] border border-[#E2E0D8] hover:bg-[#FAF9F6]',
  'outline-accent':
    'bg-white text-[#0E7C70] border border-[#E2E0D8] hover:bg-[#32CDBB]/12',
  ghost: 'bg-transparent text-[#525D70] hover:bg-[#F4F3EF] hover:text-[#101827] border border-transparent',
  danger:
    'bg-white text-[#525D70] border border-[#E2E0D8] hover:border-red-300 hover:text-red-700',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs rounded-md',
  md: 'px-4 py-2 text-xs rounded-lg',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-1.5 font-medium transition-colors whitespace-nowrap shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-[#0E7C70] disabled:opacity-50 disabled:pointer-events-none ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

/* ============================================================================
 * 2. EN-TÊTE DE PAGE
 * ========================================================================== */

interface PageHeaderProps {
  title: string;
  description?: string;
  eyebrow?: string;
  actions?: ReactNode;
  rightMeta?: ReactNode;
  withDivider?: boolean;
}

export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  rightMeta,
  withDivider = false,
}: PageHeaderProps) {
  return (
    <div
      className={`flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between ${
        withDivider ? 'border-b border-[#E2E0D8] pb-5' : ''
      }`}
    >
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-xs font-medium text-[#0E7C70]">{eyebrow}</p>
        )}
        <h1
          className={`${
            eyebrow ? 'mt-1 text-2xl' : 'text-xl'
          } font-bold tracking-tight text-[#101827] text-balance`}
        >
          {title}
        </h1>
        {description && (
          <p className="mt-0.5 text-sm text-[#525D70]">{description}</p>
        )}
      </div>

      {(actions || rightMeta) && (
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          {rightMeta}
          {actions}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 3. SURFACES & CARTES (ÉLÉVATION UNIQUE)
 * ========================================================================== */

interface SurfaceCardProps {
  children: ReactNode;
  className?: string;
  padded?: boolean;
}

export function SurfaceCard({
  children,
  className = '',
  padded = false,
}: SurfaceCardProps) {
  return (
    <section
      className={`rounded-xl border border-[#E2E0D8] bg-white ${
        padded ? 'p-6' : 'overflow-hidden'
      } ${className}`}
    >
      {children}
    </section>
  );
}

interface CardSectionHeaderProps {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: LucideIcon;
}

export function CardSectionHeader({
  title,
  description,
  action,
  icon: Icon,
}: CardSectionHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-[#E2E0D8]">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          {Icon && <Icon className="h-4 w-4 shrink-0 text-[#0E7C70]" />}
          <h2 className="text-base font-semibold text-[#101827]">{title}</h2>
        </div>
        {description && (
          <p className="mt-0.5 text-xs text-[#525D70]">{description}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/* ============================================================================
 * 4. CONTRÔLE SEGMENTÉ (FILTRES & SOUS-VUES)
 * ========================================================================== */

interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  ariaLabel: string;
  value: T;
  options: ReadonlyArray<SegmentedOption<T>>;
  onChange: (value: T) => void;
  fullWidthOnGrid?: boolean;
}

export function SegmentedControl<T extends string>({
  ariaLabel,
  value,
  options,
  onChange,
  fullWidthOnGrid = false,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`${
        fullWidthOnGrid
          ? 'grid grid-cols-2 gap-1'
          : 'flex items-center gap-1 overflow-x-auto max-w-full orvex-scroll'
      } rounded-lg border border-[#E2E0D8] bg-[#FAF9F6] p-1 self-start`}
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              active
                ? 'bg-white text-[#101827] shadow-xs'
                : 'text-[#525D70] hover:text-[#101827]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/* ============================================================================
 * 5. CHAMPS DE FORMULAIRE & BANDEAUX D'ÉTAT
 * ========================================================================== */

interface FormFieldProps {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  children: ReactNode;
}

export function FormField({
  label,
  htmlFor,
  required,
  hint,
  children,
}: FormFieldProps) {
  return (
    <div>
      <label
        htmlFor={htmlFor}
        className="block text-xs font-medium text-[#101827] mb-1"
      >
        {label}
        {required ? ' *' : ''}
      </label>
      {children}
      {hint && <p className="mt-1 text-[11px] text-[#525D70]">{hint}</p>}
    </div>
  );
}

type AlertTone = 'error' | 'success' | 'info' | 'warning';

interface AlertBannerProps {
  tone: AlertTone;
  children: ReactNode;
  className?: string;
}

const ALERT_STYLES: Record<AlertTone, string> = {
  error: 'border-red-200 bg-red-50 text-red-800',
  success: 'border-[#32CDBB]/60 bg-[#32CDBB]/12 text-[#0E7C70]',
  info: 'border-[#E2E0D8] bg-[#FAF9F6] text-[#525D70]',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
};

export function AlertBanner({ tone, children, className = '' }: AlertBannerProps) {
  const Icon =
    tone === 'error'
      ? AlertCircle
      : tone === 'success'
        ? CheckCircle2
        : Info;

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${ALERT_STYLES[tone]} ${className}`}
    >
      <Icon className="h-3.5 w-3.5 mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/* ============================================================================
 * 6. ÉTAT VIDE & TUILE KPI
 * ========================================================================== */

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="px-6 py-12 text-center">
      <p className="text-sm font-medium text-[#101827]">{title}</p>
      {description && (
        <p className="mt-1 text-xs text-[#525D70]">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

interface StatTileProps {
  label: string;
  value: string | number;
  sublabel: string;
  icon: LucideIcon;
  onClick?: () => void;
}

export function StatTile({
  label,
  value,
  sublabel,
  icon: Icon,
  onClick,
}: StatTileProps) {
  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#525D70]">{label}</span>
        <Icon className="h-4 w-4 shrink-0 text-[#0E7C70]" />
      </div>
      <p className="mt-3 font-mono text-2xl font-semibold text-[#101827] tabular-nums">
        {value}
      </p>
      <p className="mt-2 text-xs text-[#525D70] tabular-nums">{sublabel}</p>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="rounded-xl border border-[#E2E0D8] bg-white p-5 text-left transition-colors hover:border-[#101827]/30 outline-none focus-visible:ring-2 focus-visible:ring-[#0E7C70]"
      >
        {content}
      </button>
    );
  }

  return (
    <div className="rounded-xl border border-[#E2E0D8] bg-white p-5">{content}</div>
  );
}

/* ============================================================================
 * 7. MODALE ACCESSIBLE (COMPATIBLE MOBILE & ORDINATEUR)
 * ========================================================================== */

interface ModalDialogProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}

export function ModalDialog({
  open,
  title,
  subtitle,
  onClose,
  children,
}: ModalDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[#101827]/55 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="orvex-modal-title"
        className="relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col rounded-xl border border-[#E2E0D8] bg-white shadow-xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#E2E0D8] px-5 py-4 sm:px-6 shrink-0">
          <div className="min-w-0">
            <h2
              id="orvex-modal-title"
              className="text-base font-semibold text-[#101827] truncate"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 font-mono text-[11px] text-[#525D70] truncate">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre"
            className="rounded-md p-1.5 text-[#525D70] hover:bg-[#F4F3EF] hover:text-[#101827] transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto orvex-scroll p-5 sm:p-6">{children}</div>
      </div>
    </div>
  );
}
