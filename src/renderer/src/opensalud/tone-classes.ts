import type { Tone } from '../../../shared/opensalud/opensalud-tone'

type ToneClasses = {
  /** Left edge of a card. */
  rail: string
  /** Top edge of a table header. */
  top: string
  /** A tinted chip: border, background and text together. */
  pill: string
  text: string
  dot: string
}

// Whole class names on purpose: Tailwind only generates what it can read as literals.
export const TONE_CLASSES: Record<Tone, ToneClasses> = {
  attention: {
    rail: 'border-l-status-warning',
    top: 'border-t-status-warning',
    pill: 'border-status-warning-border bg-status-warning-background text-status-warning-text',
    text: 'text-status-warning-text',
    dot: 'bg-status-warning'
  },
  progress: {
    rail: 'border-l-callout-note',
    top: 'border-t-callout-note',
    pill: 'border-callout-note/25 bg-callout-note/10 text-callout-note',
    text: 'text-callout-note',
    dot: 'bg-callout-note'
  },
  danger: {
    rail: 'border-l-destructive',
    top: 'border-t-destructive',
    pill: 'border-destructive/25 bg-destructive/10 text-destructive',
    text: 'text-destructive',
    dot: 'bg-destructive'
  },
  success: {
    rail: 'border-l-status-success',
    top: 'border-t-status-success',
    pill: 'border-status-success-border bg-status-success-background text-status-success',
    text: 'text-status-success',
    dot: 'bg-status-success'
  },
  neutral: {
    rail: 'border-l-border',
    top: 'border-t-border',
    pill: 'border-border bg-muted/50 text-muted-foreground',
    text: 'text-muted-foreground',
    dot: 'bg-muted-foreground/40'
  }
}
