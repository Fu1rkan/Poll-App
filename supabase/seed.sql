begin;

-- Only newly inserted surveys receive questions. Repeated runs leave all existing votes and dates intact.
with new_surveys as (
  insert into public.surveys (id, title, description, category, created_at, end_date)
  values
    (
      'b12fb075-b56b-4c19-9304-000000000001', 'Let’s Plan the Next Team Event Together',
      'Help us pick a time and activities that work for the whole team.',
      'Team Activities', now() - interval '6 days', now() + interval '1 day'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000002', 'Fit & wellness survey!',
      'Help us choose sessions for our lunchtime wellness program.',
      'Health & Wellness', now() - interval '5 days', now() + interval '2 days'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000003', 'Gaming habits and favorite games!',
      'Tell us what you enjoy playing so we can plan our next games night.',
      'Gaming & Entertainment', now() - interval '4 days', now() + interval '3 days'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000004', 'How do you like to learn?',
      'We are updating our onboarding materials. Which formats should we keep?',
      'Education & Learning', now() - interval '15 days', null
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000005', 'Pick a film for our Friday movie night',
      'Choose the kind of film we should book for our next screening.',
      'Gaming & Entertainment', now() - interval '10 days', now() - interval '2 days'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000006', 'Choose our next workshop',
      'Our engineering team will host a hands-on session next month.',
      'Technology & Innovation', now() - interval '3 days', now() + interval '4 days'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000007', 'Your ideal weekend getaway',
      'Help our travel club shortlist destinations for a weekend trip.',
      'Lifestyle & Preferences', now() - interval '2 days', now() + interval '7 days'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000008', 'How can we improve our shared workspace?',
      'Pick the changes that would make office days better for your team.',
      'Team Activities', now() - interval '4 days', now() + interval '10 days'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000009', 'How do you stay active?',
      'We are planning a month of movement challenges for all fitness levels.',
      'Health & Wellness', now() - interval '3 days', now() + interval '5 days'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000010', 'Where should we go for lunch?',
      'Vote for a restaurant for our team lunch near the office.',
      'Team Activities', now() - interval '5 days', now() - interval '1 day'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000011', 'What should our book club read next?',
      'Choose a theme for our next reading group discussion.',
      'Education & Learning', now() - interval '2 days', now() + interval '12 days'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000012', 'Which tools help you focus?',
      'Share the tools you use to protect uninterrupted work time.',
      'Technology & Innovation', now() - interval '12 days', null
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000013', 'Help shape our community garden',
      'We have room for two new features in the shared garden. Tell us which one matters most to you.',
      'Lifestyle & Preferences', now() - interval '7 days', now() + interval '60 days'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000014', 'Plan our next charity fundraiser',
      'Our volunteer group is planning a weekend fundraiser. Choose all the ways you could help.',
      'Team Activities', now() - interval '4 days', now() + interval '75 days'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000015', 'Which language should we learn together?',
      'Our local library is starting a free conversation club for beginners.',
      'Education & Learning', now(), now() + interval '90 days'
    )
  on conflict (id) do nothing
  returning id
)
insert into public.questions (survey_id, position, question_text, allow_multiple, submission_count, options)
select s.id, q.position, q.question_text, q.allow_multiple, q.submission_count, q.options::jsonb
from new_surveys as s
join (
  values
    (
      'b12fb075-b56b-4c19-9304-000000000001', 0, 'Which day works best for you?', false, 24,
      '[
        {"id": "event-thu", "text": "Thursday", "votes": 6},
        {"id": "event-fri", "text": "Friday", "votes": 13},
        {"id": "event-sat", "text": "Saturday", "votes": 5}
      ]'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000001', 1, 'Which activities would you join?', true, 24,
      '[
        {"id": "event-bowling", "text": "Bowling", "votes": 14},
        {"id": "event-escape", "text": "Escape room", "votes": 17},
        {"id": "event-dinner", "text": "Dinner together", "votes": 19},
        {"id": "event-quiz", "text": "Team quiz", "votes": 8}
      ]'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000001', 2, 'How long should the event last?', false, 24,
      '[
        {"id": "event-short", "text": "Two hours", "votes": 4},
        {"id": "event-half", "text": "Half a day", "votes": 16},
        {"id": "event-full", "text": "A full day", "votes": 4}
      ]'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000002', 0, 'Which sessions would you attend?', true, 18,
      '[
        {"id": "wellness-yoga", "text": "Yoga", "votes": 9},
        {"id": "wellness-walk", "text": "Group walk", "votes": 11},
        {"id": "wellness-stretch", "text": "Desk stretches", "votes": 8}
      ]'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000002', 1, 'How often could you join?', false, 18,
      '[
        {"id": "wellness-weekly", "text": "Once a week", "votes": 10},
        {"id": "wellness-twice", "text": "Twice a week", "votes": 6},
        {"id": "wellness-monthly", "text": "Once a month", "votes": 2}
      ]'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000003', 0, 'Which genres do you enjoy?', true, 31,
      '[
        {"id": "games-strategy", "text": "Strategy", "votes": 14},
        {"id": "games-adventure", "text": "Adventure", "votes": 17},
        {"id": "games-sport", "text": "Sports", "votes": 8},
        {"id": "games-puzzle", "text": "Puzzle", "votes": 12},
        {"id": "games-racing", "text": "Racing", "votes": 6},
        {"id": "games-party", "text": "Party games", "votes": 20}
      ]'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000003', 1, 'How often do you play?', false, 31,
      '[
        {"id": "games-daily", "text": "Most days", "votes": 9},
        {"id": "games-weekly", "text": "A few times a week", "votes": 15},
        {"id": "games-rare", "text": "Occasionally", "votes": 7}
      ]'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000004', 0, 'Which learning formats help you most?', true, 27,
      '[
        {"id": "learn-video", "text": "Short videos", "votes": 18},
        {"id": "learn-text", "text": "Written guides", "votes": 11},
        {"id": "learn-live", "text": "Live demos", "votes": 15},
        {"id": "learn-practice", "text": "Practice projects", "votes": 22}
      ]'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000005', 0, 'What should we watch together?', false, 34,
      '[
        {"id": "film-comedy", "text": "A comedy", "votes": 16},
        {"id": "film-scifi", "text": "A science fiction film", "votes": 10},
        {"id": "film-thriller", "text": "A thriller", "votes": 6},
        {"id": "film-documentary", "text": "A documentary", "votes": 2}
      ]'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000006', 0, 'Which topic should we cover first?', false, 21,
      '[
        {"id": "workshop-a11y", "text": "Accessible web apps", "votes": 8},
        {"id": "workshop-db", "text": "Database design", "votes": 6},
        {"id": "workshop-tests", "text": "Browser testing", "votes": 7}
      ]'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000006', 1, 'What session length would suit you?', false, 21,
      '[
        {"id": "workshop-hour", "text": "One hour", "votes": 9},
        {"id": "workshop-two", "text": "Two hours", "votes": 12}
      ]'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000007', 0, 'Where would you spend a free weekend?', false, 14,
      '[
        {"id": "trip-sea", "text": "By the sea", "votes": 5},
        {"id": "trip-hills", "text": "In the mountains", "votes": 6},
        {"id": "trip-city", "text": "In a new city", "votes": 3}
      ]'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000008', 0, 'Which improvements would you use?', true, 16,
      '[
        {"id": "office-quiet", "text": "Quiet work areas", "votes": 12},
        {"id": "office-light", "text": "Adjustable lighting", "votes": 7},
        {"id": "office-meeting", "text": "Small meeting rooms", "votes": 11},
        {"id": "office-desks", "text": "Standing desks", "votes": 8}
      ]'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000009', 0, 'Which challenge would you sign up for?', false, 19,
      '[
        {"id": "active-steps", "text": "Daily step goal", "votes": 9},
        {"id": "active-bike", "text": "Cycling to work", "votes": 4},
        {"id": "active-mobility", "text": "Morning mobility routine", "votes": 6}
      ]'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000010', 0, 'Which lunch spot is your first choice?', false, 20,
      '[
        {"id": "lunch-pizza", "text": "The corner pizzeria", "votes": 8},
        {"id": "lunch-thai", "text": "The Thai bistro", "votes": 9},
        {"id": "lunch-cafe", "text": "The vegetarian cafe", "votes": 3}
      ]'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000011', 0, 'Which topic would you like to explore?', false, 9,
      '[
        {"id": "books-psych", "text": "Psychology", "votes": 3},
        {"id": "books-tech", "text": "History of technology", "votes": 2},
        {"id": "books-design", "text": "Everyday design", "votes": 4}
      ]'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000012', 0, 'Which tools do you use regularly?', true, 26,
      '[
        {"id": "tools-timer", "text": "Focus timer", "votes": 12},
        {"id": "tools-calendar", "text": "Calendar blocks", "votes": 19},
        {"id": "tools-blocker", "text": "Website blocker", "votes": 7},
        {"id": "tools-sound", "text": "Background sound app", "votes": 8}
      ]'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000013', 0, 'Which garden feature should we add first?', false, 32,
      '[
        {"id": "garden-herbs", "text": "A shared herb bed", "votes": 11},
        {"id": "garden-bench", "text": "A shaded seating area", "votes": 13},
        {"id": "garden-flowers", "text": "A wildflower patch for pollinators", "votes": 8}
      ]'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000014', 0, 'Which tasks could you take on?', true, 18,
      '[
        {"id": "fundraiser-posters", "text": "Design posters", "votes": 5},
        {"id": "fundraiser-setup", "text": "Set up tables and signs", "votes": 9},
        {"id": "fundraiser-food", "text": "Bake cakes or cookies", "votes": 8},
        {"id": "fundraiser-welcome", "text": "Welcome visitors", "votes": 6},
        {"id": "fundraiser-cleanup", "text": "Help clean up afterwards", "votes": 7}
      ]'
    ),
    (
      'b12fb075-b56b-4c19-9304-000000000015', 0, 'Which language would you like to practise?', false, 0,
      '[
        {"id": "club-spanish", "text": "Spanish", "votes": 0},
        {"id": "club-french", "text": "French", "votes": 0},
        {"id": "club-italian", "text": "Italian", "votes": 0},
        {"id": "club-japanese", "text": "Japanese", "votes": 0}
      ]'
    )
) as q (survey_id, position, question_text, allow_multiple, submission_count, options)
  on s.id = q.survey_id::uuid;

commit;
