-- =============================================================================
-- Easy Zero-Verse-Number Bible Trivia Bonus Pools (Stations 1–6)
-- No Bible or chapter/verse memorization required during the race.
-- =============================================================================

UPDATE public.stations
SET config = config || '{
  "bonus": {
    "q": "What did God breathe into Adam to give him life?",
    "a": "The breath of life"
  },
  "bonus_pool": [
    {
      "id": "s1_breath",
      "q": "What did God breathe into Adam to give him life?",
      "a": "The breath of life"
    },
    {
      "id": "s1_wind",
      "q": "What sound filled the house on the day of Pentecost when the Holy Spirit came?",
      "a": "A mighty rushing wind"
    },
    {
      "id": "s1_jericho",
      "q": "What musical instruments did the priests blow before the walls of Jericho fell?",
      "a": "Trumpets (ram''s horns)"
    }
  ]
}'::jsonb
WHERE id = 1;

UPDATE public.stations
SET config = config || '{
  "bonus": {
    "q": "Who held up Moses'' tired arms during the battle so Israel would win?",
    "a": "Aaron and Hur"
  },
  "bonus_pool": [
    {
      "id": "s2_arms",
      "q": "Who held up Moses'' tired arms during the battle so Israel would win?",
      "a": "Aaron and Hur"
    },
    {
      "id": "s2_roof",
      "q": "How did four friends get their paralyzed friend into the crowded house to see Jesus?",
      "a": "They lowered him through the roof"
    },
    {
      "id": "s2_two",
      "q": "Finish the proverb: Two are better than ___?",
      "a": "One (if one falls, the other helps them up)"
    }
  ]
}'::jsonb
WHERE id = 2;

UPDATE public.stations
SET config = config || '{
  "bonus": {
    "q": "What did Jesus turn plain water into at the wedding in Cana?",
    "a": "Wine"
  },
  "bonus_pool": [
    {
      "id": "s3_cana",
      "q": "What did Jesus turn plain water into at the wedding in Cana?",
      "a": "Wine"
    },
    {
      "id": "s3_noah",
      "q": "How many days and nights did it rain during Noah''s flood?",
      "a": "40 days and 40 nights"
    },
    {
      "id": "s3_peter",
      "q": "Which disciple stepped out of the boat and walked on water toward Jesus?",
      "a": "Peter"
    }
  ]
}'::jsonb
WHERE id = 3;

UPDATE public.stations
SET config = config || '{
  "bonus": {
    "q": "Finish Jesus'' famous saying: I am the way, the truth, and the ___?",
    "a": "The life"
  },
  "bonus_pool": [
    {
      "id": "s4_way",
      "q": "Finish Jesus'' famous saying: I am the way, the truth, and the ___?",
      "a": "The life"
    },
    {
      "id": "s4_lamp",
      "q": "Finish the psalm: Your word is a lamp to my feet and a light to my ___?",
      "a": "My path"
    },
    {
      "id": "s4_last",
      "q": "In Jesus'' teaching on humility, the last shall be ___?",
      "a": "First"
    }
  ]
}'::jsonb
WHERE id = 4;

UPDATE public.stations
SET config = config || '{
  "bonus": {
    "q": "Which young shepherd defeated the giant Goliath with a sling and a stone?",
    "a": "David"
  },
  "bonus_pool": [
    {
      "id": "s5_david",
      "q": "Which young shepherd defeated the giant Goliath with a sling and a stone?",
      "a": "David"
    },
    {
      "id": "s5_jonah",
      "q": "Which prophet was swallowed by a great fish for three days?",
      "a": "Jonah"
    },
    {
      "id": "s5_daniel",
      "q": "Who was thrown into the lions'' den for praying and came out unharmed?",
      "a": "Daniel"
    }
  ]
}'::jsonb
WHERE id = 5;

UPDATE public.stations
SET config = config || '{
  "bonus": {
    "q": "What does our event name ''Metanoia'' mean?",
    "a": "Transformation / renewing of the mind"
  },
  "bonus_pool": [
    {
      "id": "s6_metanoia",
      "q": "What does our event name ''Metanoia'' mean?",
      "a": "Transformation / renewing of the mind"
    },
    {
      "id": "s6_loaves",
      "q": "How many loaves and fish did Jesus use to feed the 5,000?",
      "a": "5 loaves and 2 fish"
    },
    {
      "id": "s6_treasure",
      "q": "In Jesus'' parable of the hidden treasure in a field, what did the man do after finding it?",
      "a": "Sold everything he had to buy the field"
    }
  ]
}'::jsonb
WHERE id = 6;
