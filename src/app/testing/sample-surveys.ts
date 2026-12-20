import type { Survey } from '../models/survey';
import { SURVEY_CATEGORIES } from '../models/survey-category';

export function createSampleSurveys(): Survey[] {
  const now = Date.now();
  const day = 86_400_000;
  const samples = [
    {
      id: 'gaming',
      title: 'Gaming habits and favorite games!',
      category: SURVEY_CATEGORIES.gaming,
      days: 3,
    },
    {
      id: 'team-event',
      title: 'Let’s Plan the Next Team Event Together',
      category: SURVEY_CATEGORIES.team,
      days: 1,
    },
    {
      id: 'wellness',
      title: 'Fit & wellness survey!',
      category: SURVEY_CATEGORIES.health,
      days: 2,
    },
    {
      id: 'learning',
      title: 'How do you like to learn?',
      category: SURVEY_CATEGORIES.education,
      days: null,
    },
    {
      id: 'movie-night',
      title: 'Pick a film for our Friday movie night',
      category: SURVEY_CATEGORIES.gaming,
      days: -2,
    },
    {
      id: 'workshop',
      title: 'Choose our next workshop',
      category: SURVEY_CATEGORIES.technology,
      days: 4,
    },
    {
      id: 'weekend',
      title: 'Your ideal weekend getaway',
      category: SURVEY_CATEGORIES.lifestyle,
      days: 7,
    },
    {
      id: 'workspace',
      title: 'What would make our shared workspace more comfortable and accessible for everyone?',
      category: SURVEY_CATEGORIES.team,
      days: 10,
    },
    {
      id: 'exercise',
      title: 'How do you stay active?',
      category: SURVEY_CATEGORIES.health,
      days: 5,
    },
    {
      id: 'lunch',
      title: 'Where should we go for lunch?',
      category: SURVEY_CATEGORIES.team,
      days: -1,
    },
    {
      id: 'books',
      title: 'What should our book club read next?',
      category: SURVEY_CATEGORIES.education,
      days: 12,
    },
    {
      id: 'digital-tools',
      title: 'Which tools help you focus?',
      category: SURVEY_CATEGORIES.technology,
      days: null,
    },
  ];

  return samples.map(({ id, title, category, days }) => ({
    id,
    title,
    category,
    description: null,
    createdAt: new Date(now - 7 * day).toISOString(),
    endDate: days === null ? null : new Date(now + days * day).toISOString(),
    questions: [
      {
        id: `${id}-question`,
        surveyId: id,
        questionText: 'Are you interested in this topic?',
        allowMultiple: false,
        position: 1,
        submissionCount: 0,
        options: [
          { id: 'yes', text: 'Yes', votes: 0 },
          { id: 'no', text: 'No', votes: 0 },
        ],
      },
    ],
  }));
}
