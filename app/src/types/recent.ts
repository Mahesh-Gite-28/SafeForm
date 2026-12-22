/** An entry in the recent forms list (AGENTS.MD Section 13.9). */
export type RecentForm = {
  id: string;
  title: string;
  date: string;
  page_count: number;
  language?: string;
};
