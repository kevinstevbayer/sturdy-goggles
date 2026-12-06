-- =============================================================================
-- Printables Phase 3: Simple, Easy Actual-Bible-Reference Bonus Pools (S1–S6)
-- Each station gets 3 easy Scripture questions tied to its station theme.
-- HostApp rotates automatically so consecutive teams do not overhear answers.
-- =============================================================================

UPDATE public.stations
SET config = config || '{
  "bonus": {
    "q": "In Genesis 2:7, what did God breathe into Adam to give him life?",
    "a": "The breath of life (Genesis 2:7)"
  },
  "bonus_pool": [
    {
      "id": "s1_gen2_7",
      "q": "In Genesis 2:7, what did God breathe into Adam to give him life?",
      "a": "The breath of life (Genesis 2:7)"
    },
    {
      "id": "s1_acts2_2",
      "q": "In Acts 2:2, what sound came from heaven on the day of Pentecost?",
      "a": "A mighty rushing wind (Acts 2:2)"
    },
    {
      "id": "s1_ezek37_9",
      "q": "In Ezekiel 37:9, what did God tell Ezekiel to prophesy to so the dry bones would live?",
      "a": "The breath / wind (Ezekiel 37:9)"
    }
  ]
}'::jsonb
WHERE id = 1;

UPDATE public.stations
SET config = config || '{
  "bonus": {
    "q": "In Galatians 6:2, what are we told to carry for one another?",
    "a": "Each other''s burdens (Galatians 6:2)"
  },
  "bonus_pool": [
    {
      "id": "s2_gal6_2",
      "q": "In Galatians 6:2, what are we told to carry for one another?",
      "a": "Each other''s burdens (Galatians 6:2)"
    },
    {
      "id": "s2_eccl4_9",
      "q": "In Ecclesiastes 4:9-10, if one person falls, who can help them up?",
      "a": "Their friend / companion — two are better than one (Ecclesiastes 4:9-10)"
    },
    {
      "id": "s2_exod17_12",
      "q": "In Exodus 17:12, which two men held up Moses'' hands during the battle?",
      "a": "Aaron and Hur (Exodus 17:12)"
    }
  ]
}'::jsonb
WHERE id = 2;

UPDATE public.stations
SET config = config || '{
  "bonus": {
    "q": "In John 7:38, what does Jesus say will flow from whoever believes in Him?",
    "a": "Rivers of living water (John 7:38)"
  },
  "bonus_pool": [
    {
      "id": "s3_john7_38",
      "q": "In John 7:38, what does Jesus say will flow from whoever believes in Him?",
      "a": "Rivers of living water (John 7:38)"
    },
    {
      "id": "s3_john4_6",
      "q": "In John 4:6-7, where did Jesus meet the Samaritan woman and offer her living water?",
      "a": "At Jacob''s well (John 4:6-7)"
    },
    {
      "id": "s3_ps23_5",
      "q": "In Psalm 23:5, what does David say happens to his cup?",
      "a": "My cup overflows (Psalm 23:5)"
    }
  ]
}'::jsonb
WHERE id = 3;

UPDATE public.stations
SET config = config || '{
  "bonus": {
    "q": "In Matthew 20:16, Jesus says the last will be what?",
    "a": "First — and the first will be last (Matthew 20:16)"
  },
  "bonus_pool": [
    {
      "id": "s4_matt20_16",
      "q": "In Matthew 20:16, Jesus says the last will be what?",
      "a": "First — and the first will be last (Matthew 20:16)"
    },
    {
      "id": "s4_ps119_105",
      "q": "In Psalm 119:105, God''s word is a lamp to my feet and a light to my what?",
      "a": "My path (Psalm 119:105)"
    },
    {
      "id": "s4_john14_6",
      "q": "In John 14:6, Jesus says: ''I am the way and the truth and the ___''?",
      "a": "The life (John 14:6)"
    }
  ]
}'::jsonb
WHERE id = 4;

UPDATE public.stations
SET config = config || '{
  "bonus": {
    "q": "In Colossians 3:2, where are we told to set our minds?",
    "a": "On things above, not on earthly things (Colossians 3:2)"
  },
  "bonus_pool": [
    {
      "id": "s5_col3_2",
      "q": "In Colossians 3:2, where are we told to set our minds?",
      "a": "On things above, not on earthly things (Colossians 3:2)"
    },
    {
      "id": "s5_2cor5_17",
      "q": "In 2 Corinthians 5:17, anyone who is in Christ is a new what?",
      "a": "A new creation (2 Corinthians 5:17)"
    },
    {
      "id": "s5_phil4_8",
      "q": "In Philippians 4:8, name any two kinds of things we are told to think about.",
      "a": "True, noble, right, pure, lovely, or admirable (Philippians 4:8)"
    }
  ]
}'::jsonb
WHERE id = 5;

UPDATE public.stations
SET config = config || '{
  "bonus": {
    "q": "In Romans 12:2, how are we transformed?",
    "a": "By the renewing of your mind (Romans 12:2)"
  },
  "bonus_pool": [
    {
      "id": "s6_rom12_2",
      "q": "In Romans 12:2, how are we transformed?",
      "a": "By the renewing of your mind (Romans 12:2)"
    },
    {
      "id": "s6_heb12_1",
      "q": "In Hebrews 12:1, how are we told to run the race marked out for us?",
      "a": "With perseverance / endurance (Hebrews 12:1)"
    },
    {
      "id": "s6_matt13_44",
      "q": "In Matthew 13:44, what did the man do after finding the treasure hidden in a field?",
      "a": "Sold all he had and bought that field (Matthew 13:44)"
    }
  ]
}'::jsonb
WHERE id = 6;
