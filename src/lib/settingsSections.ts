import { Building2, Container, Mail, MessageSquare, Receipt, ShieldCheck, Store } from 'lucide-react';

/** The Settings page's sections (also listed under Settings in the sidebar). */
export const SETTINGS_SECTIONS = [
  { id: 'company', label: 'Company', description: 'Name, address and registration', icon: Building2 },
  { id: 'storefront', label: 'Storefront', description: 'Branding, links, language and domain', icon: Store },
  { id: 'billing', label: 'Billing & Tax', description: 'Tax mode, invoices, pricing, bank', icon: Receipt },
  { id: 'email', label: 'Email', description: 'SMTP server and sender', icon: Mail },
  { id: 'security', label: 'Security & Limits', description: 'Sessions, logins, stock alerts', icon: ShieldCheck },
  { id: 'ocd', label: 'OCD Platform', description: 'Pelican panel and Cloudflare DNS', icon: Container },
  { id: 'discord', label: 'Discord', description: 'Linked roles for customers and partners', icon: MessageSquare },
] as const;

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]['id'];
