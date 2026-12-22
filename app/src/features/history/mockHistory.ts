/**
 * Fictional analyzed-form history until real persistence exists
 * (AGENTS.MD Section 13.9). Values are test data only.
 */

import type { RecentForm } from '@/types';

export const mockHistory: RecentForm[] = [
  {
    id: 'sbi-kyc-update',
    title: 'SBI KYC Update Form',
    date: 'Today, 10:42 AM',
    page_count: 3,
  },
  {
    id: 'mahadbt-scholarship',
    title: 'MahaDBT Scholarship Form',
    date: 'Yesterday, 6:15 PM',
    page_count: 4,
  },
  {
    id: 'ration-card-renewal',
    title: 'Ration Card Renewal Form',
    date: '12 Dec 2026, 9:05 AM',
    page_count: 2,
  },
];
