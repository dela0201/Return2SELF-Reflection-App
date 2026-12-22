// Journey structure from the "Return2SELF Quarterly Reflection Journal Series Blueprint" (revised).
// Weekly themes and Scripture references only: the blueprint has no daily questions and no Bible
// quotations (the translation is still to be chosen). Daily questions are added in the admin page.
// "Why it fits" notes from the blueprint are kept as staff notes; they are not shown to users.

module.exports = [
  {
    slug: "rediscover",
    title: "Rediscover",
    description: "Who am I in God’s eyes, and what has He placed within me?",
    sort_order: 1,
    is_active: 1,
    weeks: [
      ["Created and known by God", "Psalm 139:13–16"],
      ["Made in God’s image", "Genesis 1:26–27"],
      ["Loved as God’s child", "1 John 3:1"],
      ["A new life in Christ", "2 Corinthians 5:17"],
      ["Known and called by name", "Isaiah 43:1"],
      ["Gifts given for the good of others", "1 Corinthians 12:4–7"],
      ["The invitation to return to God", "Isaiah 44:22"],
      ["Known beyond what I show", "Psalm 139:1–4"],
      ["Belonging before doing", "Ephesians 1:3–6"],
      ["No condemnation in Christ", "Romans 8:1–2"],
      ["Learning to recognise the Shepherd’s voice", "John 10:27–28"],
      ["Light that points to the Father", "Matthew 5:14–16"],
      ["God calls His people back to Himself", "Malachi 3:7"],
    ],
  },
  {
    slug: "realign",
    title: "Realign",
    description: "What beliefs and choices need to come into alignment with God’s truth and my relationship with Him?",
    sort_order: 2,
    is_active: 0,
    weeks: [
      ["Renewing the mind over time", "Romans 12:1–2"],
      ["Taking thoughts into faithful discernment", "2 Corinthians 10:3–5"],
      ["Remembering the character of God", "Exodus 34:6–7"],
      ["Receiving grace rather than earning belonging", "Ephesians 2:8–10"],
      ["Held in God’s love", "Romans 8:35–39"],
      ["Loving others while receiving care", "Matthew 22:37–40"],
      ["Guilt, conviction and freedom from condemnation", "Romans 8:1"],
      ["Forgiveness with compassion and wisdom", "Colossians 3:12–14"],
      ["Abiding in Christ", "John 15:4–5"],
      ["The Holy Spirit leads into truth", "John 16:12–15"],
      ["Receiving Christ’s invitation to rest", "Matthew 11:28–30"],
      ["Choosing the way of life", "Deuteronomy 30:19–20"],
      ["Rooted in God’s instruction", "Psalm 1:1–3"],
    ],
  },
  {
    slug: "restore",
    title: "Restore",
    description: "What is God inviting me to heal, release, strengthen or set boundaries around?",
    sort_order: 3,
    is_active: 0,
    weeks: [
      ["God’s nearness in pain", "Psalm 34:18"],
      ["Making room for honest lament", "Psalm 13:1–6"],
      ["Entrusting burdens to God", "1 Peter 5:6–7"],
      ["Peace-making with wise limits", "Romans 12:17–18"],
      ["Guarding the heart with wisdom", "Proverbs 4:20–27"],
      ["Jesus’ pattern of withdrawing to pray", "Luke 5:15–16"],
      ["Bearing with one another in love", "Ephesians 4:1–3"],
      ["Receiving and offering support", "Galatians 6:1–2"],
      ["Speaking truth in love", "Ephesians 4:15"],
      ["Honouring the body as God’s creation", "Psalm 139:13–14"],
      ["Discernment before rebuilding trust", "Proverbs 22:3"],
      ["Practising compassion without carrying everything", "Mark 6:30–32"],
      ["Comfort received and shared", "2 Corinthians 1:3–4"],
    ],
  },
  {
    slug: "return-to-purpose",
    title: "Return to Purpose",
    description: "How can I faithfully steward the gifts God has given me and take intentional steps into my purpose?",
    sort_order: 4,
    is_active: 0,
    weeks: [
      ["Stewarding gifts for one another", "1 Peter 4:10–11"],
      ["The way of Christlike service", "Mark 10:42–45"],
      ["Prepared for good works", "Ephesians 2:8–10"],
      ["Stewarding time with wisdom", "Ephesians 5:15–17"],
      ["Asking God for wisdom", "James 1:5"],
      ["Faithfulness in small responsibilities", "Luke 16:10–12"],
      ["Courage because God is with you", "Joshua 1:7–9"],
      ["Kindling the gift with love and sound judgement", "2 Timothy 1:6–7"],
      ["Working with integrity before the Lord", "Colossians 3:23–24"],
      ["Generosity with a willing heart", "2 Corinthians 9:6–8"],
      ["Different gifts, one body", "Romans 12:4–8"],
      ["Honouring seasons and timing", "Ecclesiastes 3:1–8"],
      ["Walking in a way that bears fruit", "Colossians 1:9–12"],
    ],
  },
];

// Week 1 of Rediscover: SAMPLE daily questions for testing, written to the blueprint's guardrails
// (invitational, identity received from God, no Bible quotations until a translation is chosen).
// Replace them with Glenda's final questions in the admin page.
module.exports.sampleWeek1 = [
  ["Psalm 139 speaks of being formed and known by God. What do you notice as you sit with the thought that He knew you before anyone else did?", "There is no right answer. Write a sentence or a page, or simply pause and pray."],
  ["As a child, what did you love doing before anyone told you who to be?", "Our earliest joys can be glimpses of how God made us."],
  ["Which words do other people most often use to describe you? Which of them feel true before God?", "Notice the difference between labels you were given and what God says about you."],
  ["Where in your life do you find it hardest to believe you are known and valued by God?", "You may skip this, write briefly, or bring it to God in silent prayer."],
  ["Recall a moment when you felt fully yourself. Where were you, and what were you doing?", ""],
  ["What would change in how you treat yourself today if you remembered that God made you with care?", "Name one small response you could make today."],
  ["Looking back over this week, what have you rediscovered about who God created you to be?", "Thank God for one thing you noticed."],
];
