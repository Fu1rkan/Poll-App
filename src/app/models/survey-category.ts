export const surveyCategories = {
  team: 'Team Activities',
  health: 'Health & Wellness',
  gaming: 'Gaming & Entertainment',
  education: 'Education & Learning',
  lifestyle: 'Lifestyle & Preferences',
  technology: 'Technology & Innovation',
} as const;

export type SurveyCategory = (typeof surveyCategories)[keyof typeof surveyCategories];
