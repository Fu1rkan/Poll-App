import type { Survey } from '../../models/survey';

export function createSampleSurveys(): Survey[] {
  const now = Date.now();
  const day = 86_400_000;
  const samples = [
    {
      id: 'gaming',
      title: 'Gaming habits and favorite games!',
      category: 'Gaming & Entertainment',
      days: 3,
    },
    {
      id: 'team-event',
      title: 'Let’s Plan the Next Team Event Together',
      category: 'Team activities',
      days: 1,
    },
    {
      id: 'wellness',
      title: 'Fit & wellness survey!',
      category: 'Health & Wellness',
      days: 2,
    },
    {
      id: 'learning',
      title: 'How do you like to learn?',
      category: 'Education & Learning',
      days: null,
    },
    {
      id: 'movie-night',
      title: 'Pick a film for our Friday movie night',
      category: 'Gaming & Entertainment',
      days: -2,
    },
    {
      id: 'workshop',
      title: 'Choose our next workshop',
      category: 'Technology & Innovation',
      days: 4,
    },
    {
      id: 'weekend',
      title: 'Your ideal weekend getaway',
      category: 'Lifestyle & Preferences',
      days: 7,
    },
    {
      id: 'workspace',
      title: 'What would make our shared workspace more comfortable and accessible for everyone?',
      category: 'Team activities',
      days: 10,
    },
    {
      id: 'exercise',
      title: 'How do you stay active?',
      category: 'Health & Wellness',
      days: 5,
    },
    {
      id: 'lunch',
      title: 'Where should we go for lunch?',
      category: 'Team activities',
      days: -1,
    },
    {
      id: 'books',
      title: 'What should our book club read next?',
      category: 'Education & Learning',
      days: 12,
    },
    {
      id: 'digital-tools',
      title: 'Which tools help you focus?',
      category: 'Technology & Innovation',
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
