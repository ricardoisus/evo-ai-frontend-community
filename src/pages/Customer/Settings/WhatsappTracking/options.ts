export const TRIGGERS = ['message_received', 'message_sent', 'stage_entered'] as const;
export const FREQUENCIES = ['occurrence', 'contact', 'acquisition'] as const;
export const RULE_MODES = ['test', 'production'] as const;
export const OPERATORS = ['exact', 'contains', 'starts_with'] as const;
export const ORIGINS = ['website', 'ctwa', 'chat'] as const;
export const MESSAGE_TYPES = ['text', 'image', 'audio', 'video', 'file', 'template'] as const;
export const EVENTS = ['Lead', 'LeadSubmitted', 'QualifiedLead'] as const;
export const STATUSES = [
  'pending', 'sending', 'accepted', 'retryable', 'uncertain', 'rejected', 'expired', 'exhausted',
  'configuration_error', 'observed', 'cancelled',
] as const;
