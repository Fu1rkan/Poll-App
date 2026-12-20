export const SURVEY_CATEGORIES = {
  team: 'Team Activities',
  health: 'Health & Wellness',
  gaming: 'Gaming & Entertainment',
  education: 'Education & Learning',
  lifestyle: 'Lifestyle & Preferences',
  technology: 'Technology & Innovation',
} as const;

export type SurveyCategory = (typeof SURVEY_CATEGORIES)[keyof typeof SURVEY_CATEGORIES];
